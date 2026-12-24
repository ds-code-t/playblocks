// The project library: one database file (.playblocks/library.db) that holds the project as
// each launch ran it and the history of its runs. On DoltLite (a SQLite fork with Git-style
// commits, branches, and merges) every launch is a commit, diffs and history come from the
// store, and editing from a run makes a branch. Without DoltLite the same code runs on
// node:sqlite, keeping one snapshot per launch but no branches. Only this module opens it.
// What is once written here stays in the file, whatever is written over it, so a launch's runs come
// in when it is over and every secret of theirs is masked (`addRuns`), never while it goes on.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { later, PbError } from '../registry/index.ts';
import { git as runGit } from './git.ts';
import { RESULTS_DIR } from './model.ts';
import { toPosix } from '../paths/index.ts';

function git(cwd: string, args: string[]): string {
  const r = runGit(cwd, args);
  if (!r.ok) throw new PbError('E_IO', `git ${args[0]}: ${r.err.trim()}`);
  return r.out;
}

/** Files larger than this stay beside the library, referenced by hash. */
const INLINE_LIMIT = 100 * 1024;
/** Project files larger than this are not snapshotted. */
const FILE_LIMIT = 2 * 1024 * 1024;

type Stmt = { run(...p: unknown[]): unknown; get(...p: unknown[]): unknown; all(...p: unknown[]): unknown[] };
type Db = { exec(sql: string): void; prepare(sql: string): Stmt; close(): void };

export interface Library {
  file: string;
  /** True on DoltLite: launches are commits, and branches work. */
  versioned: boolean;
  db: Db;
  close(): void;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, body BLOB, size INTEGER);
CREATE TABLE IF NOT EXISTS launches (id TEXT PRIMARY KEY, git_commit TEXT, dirty INTEGER, commit_hash TEXT, base_hash TEXT, json TEXT);
CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, launch TEXT, json TEXT);
CREATE TABLE IF NOT EXISTS blobs (hash TEXT PRIMARY KEY, body BLOB, size INTEGER, type TEXT);
CREATE TABLE IF NOT EXISTS side (hash TEXT PRIMARY KEY, path TEXT, size INTEGER, type TEXT);
`;
// Without version control, each launch keeps its own copy of the files.
const PLAIN_SCHEMA = `CREATE TABLE IF NOT EXISTS launch_files (launch TEXT, path TEXT, body BLOB, PRIMARY KEY (launch, path));`;

/** Two launches of a project may write at the same moment: the second waits its turn, so long at most. */
const WAIT = 'PRAGMA busy_timeout = 10000';

export function libraryFile(cwd: string): string {
  return join(cwd, '.playblocks', 'library.db');
}

/** Open (or create) the library. `prefer: 'plain'` skips DoltLite. */
export async function openLibrary(cwd: string, prefer: 'doltlite' | 'plain' = 'doltlite'): Promise<Library> {
  const file = libraryFile(cwd);
  mkdirSync(dirname(file), { recursive: true });
  let db: Db | undefined;
  let versioned = false;
  if (prefer === 'doltlite') {
    try {
      const m = (await later(() => import('@dolthub/doltlite' as string))) as {
        DatabaseSync: new (f: string) => Db;
      };
      db = new m.DatabaseSync(file);
      versioned = true;
    } catch {
      // The native package is optional: fall back to plain SQLite.
    }
  }
  if (!db) {
    const { DatabaseSync } = await later(() => import('node:sqlite'));
    db = new DatabaseSync(file) as unknown as Db;
    db.exec(WAIT);
    if (isDoltFile(db)) {
      db.close();
      throw new PbError('E_STATE', 'the project library was made with DoltLite, which is not installed', {
        possibleCause:
          '@dolthub/doltlite may not be installed in this project (npm install @dolthub/doltlite)',
      });
    }
  }
  db.exec(SCHEMA);
  if (!versioned) db.exec(PLAIN_SCHEMA);
  const d = db;
  return { file, versioned, db: d, close: () => d.close() };
}

function isDoltFile(db: Db): boolean {
  try {
    db.prepare('SELECT 1 FROM sqlite_master').all();
    return false;
  } catch (e) {
    return /not a database/i.test((e as Error).message);
  }
}

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

/**
 * The project's files as Git sees them (tracked and untracked, ignored ones skipped), without those that runs
 * write: `written`, the folders of their records and their output, where another run may be writing now.
 */
function projectFiles(root: string, written: string[]): string[] {
  // One that holds the project, or stands outside it, begins none of its paths.
  const folders = [
    '.playblocks',
    RESULTS_DIR,
    ...written.map((d) => toPosix(relative(root, resolve(root, d)))),
  ];
  try {
    return git(root, ['ls-files', '-co', '--exclude-standard', '-z'])
      .split('\0')
      .filter(Boolean)
      .filter((p) => !folders.some((d) => p.startsWith(`${d}/`)))
      .filter((p) => {
        try {
          return statSync(join(root, p)).size <= FILE_LIMIT;
        } catch {
          return false;
        }
      });
  } catch {
    return [];
  }
}

function commit(lib: Library, message: string): string {
  try {
    const r = lib.db.prepare("SELECT dolt_commit('-Am', ?) AS h").get(message) as { h: string };
    return r.h;
  } catch (e) {
    // Nothing changed since the last commit (two runs in a row on the same files, or a nested run
    // right after its caller recorded the launch): the head already is this state.
    if (/nothing to commit/i.test((e as Error).message)) {
      const h = head(lib);
      if (h) return h;
    }
    throw e;
  }
}

function head(lib: Library): string | undefined {
  try {
    return (lib.db.prepare('SELECT commit_hash FROM dolt_log LIMIT 1').get() as { commit_hash: string })
      .commit_hash;
  } catch {
    return undefined;
  }
}

/**
 * Record the project as a launch ran it. On DoltLite this makes two commits: the files at the
 * Git commit (the base), then the working tree, so the diff between them is the uncommitted
 * changes. Returns the launch commit.
 */
export function snapshotLaunch(
  lib: Library,
  o: {
    id: string;
    root: string;
    launch?: Record<string, unknown>;
    files?: string[];
    /** The folders that runs write their records and their output to: no part of the project. */
    written?: string[];
  },
): { commit?: string; base?: string; files: number } {
  const root = resolve(o.root);
  const files = o.files ?? projectFiles(root, o.written ?? []);
  let gitCommit: string | undefined;
  let changed = new Set<string>();
  try {
    gitCommit = git(root, ['rev-parse', 'HEAD']).trim();
    changed = new Set(
      git(root, ['status', '--porcelain', '-z', '--untracked-files=all'])
        .split('\0')
        .filter(Boolean)
        .map((l) => l.slice(3)),
    );
  } catch {}
  const put = lib.db.prepare('INSERT OR REPLACE INTO files VALUES (?, ?, ?)');
  const read = (p: string) => readFileSync(join(root, p));
  let base: string | undefined;
  let hash: string | undefined;
  if (lib.versioned) {
    lib.db.exec('DELETE FROM files');
    if (gitCommit) {
      // The base: files as committed in Git (changed files at their committed version, new ones absent).
      for (const p of files) {
        if (!changed.has(p)) put.run(p, read(p), statSync(join(root, p)).size);
        else {
          try {
            const body = Buffer.from(git(root, ['show', `HEAD:${toPosix(p)}`]), 'utf8');
            put.run(p, body, body.length);
          } catch {}
        }
      }
      base = commit(lib, `git ${gitCommit}`);
    }
    for (const p of files) put.run(p, read(p), statSync(join(root, p)).size);
  } else {
    const putL = lib.db.prepare('INSERT OR REPLACE INTO launch_files VALUES (?, ?, ?)');
    for (const p of files) putL.run(o.id, p, read(p));
  }
  lib.db
    .prepare('INSERT OR REPLACE INTO launches VALUES (?, ?, ?, ?, ?, ?)')
    .run(o.id, gitCommit ?? null, changed.size ? 1 : 0, null, base ?? null, JSON.stringify(o.launch ?? {}));
  if (lib.versioned) {
    hash = commit(lib, `launch ${o.id}${gitCommit ? ` @ ${gitCommit.slice(0, 10)}` : ''}`);
    lib.db.prepare('UPDATE launches SET commit_hash = ? WHERE id = ?').run(hash, o.id);
    // Keep the commit hash itself in the latest state.
    commit(lib, `launch ${o.id} recorded`);
  }
  return { commit: hash, base, files: files.length };
}

/** A run as the library takes it: its record, and the files the record names. */
export interface FinishedRun {
  record: { id: string; launch: string };
  attachments?: { file: string; type: string }[];
}

/**
 * Add the runs of a launch that is over, all at once: one commit. Images up to INLINE_LIMIT go inside; larger
 * files stay beside, by hash.
 */
export function addRuns(
  lib: Library,
  launch: string,
  runs: Iterable<FinishedRun>,
): { runs: number; inline: number; side: number } {
  const n = { runs: 0, inline: 0, side: 0 };
  const inside = lib.db.prepare('INSERT OR IGNORE INTO blobs VALUES (?, ?, ?, ?)');
  const beside = lib.db.prepare('INSERT OR IGNORE INTO side VALUES (?, ?, ?, ?)');
  const row = lib.db.prepare('INSERT OR REPLACE INTO runs VALUES (?, ?, ?)');
  lib.db.exec('BEGIN IMMEDIATE');
  try {
    for (const { record, attachments = [] } of runs) {
      for (const a of attachments) {
        if (!existsSync(a.file)) continue;
        const body = readFileSync(a.file);
        const h = sha(body);
        if (body.length <= INLINE_LIMIT) {
          inside.run(h, body, body.length, a.type);
          n.inline++;
        } else {
          beside.run(h, a.file, body.length, a.type);
          n.side++;
        }
      }
      row.run(record.id, record.launch, JSON.stringify(record));
      n.runs++;
    }
    lib.db.exec('COMMIT');
  } catch (e) {
    lib.db.exec('ROLLBACK');
    throw e;
  }
  if (n.runs && lib.versioned) commit(lib, `runs of ${launch}`);
  return n;
}

/** A stored file (screenshot) by hash. */
export function blob(lib: Library, hash: string): Buffer | undefined {
  const r = lib.db.prepare('SELECT body FROM blobs WHERE hash = ?').get(hash) as
    | { body: Uint8Array }
    | undefined;
  if (r) return Buffer.from(r.body);
  const s = lib.db.prepare('SELECT path FROM side WHERE hash = ?').get(hash) as { path: string } | undefined;
  return s && existsSync(s.path) ? readFileSync(s.path) : undefined;
}

function launchRow(lib: Library, id: string) {
  const r = lib.db.prepare('SELECT * FROM launches WHERE id = ?').get(id) as
    | { id: string; git_commit: string | null; commit_hash: string | null; base_hash: string | null }
    | undefined;
  if (!r) throw new PbError('E_NOT_FOUND', `no launch ${id} in the library`);
  return r;
}

/** The project files as a launch ran them. */
export function filesAt(lib: Library, launch: string): { path: string; body: Buffer }[] {
  const l = launchRow(lib, launch);
  if (!lib.versioned)
    return (
      lib.db.prepare('SELECT path, body FROM launch_files WHERE launch = ?').all(launch) as {
        path: string;
        body: Uint8Array;
      }[]
    ).map((r) => ({ path: r.path, body: Buffer.from(r.body) }));
  return (
    lib.db.prepare('SELECT path, body FROM dolt_history_files WHERE commit_hash = ?').all(l.commit_hash) as {
      path: string;
      body: Uint8Array;
    }[]
  ).map((r) => ({ path: r.path, body: Buffer.from(r.body) }));
}

/** What the launch changed against its Git commit (the uncommitted changes). */
export function launchDiff(
  lib: Library,
  launch: string,
): { path: string; change: 'added' | 'modified' | 'removed'; before?: string; after?: string }[] {
  const l = launchRow(lib, launch);
  if (!lib.versioned || !l.base_hash)
    throw new PbError('E_UNSUPPORTED', 'diffs need DoltLite and a Git commit');
  const rows = lib.db
    .prepare(
      'SELECT from_path, to_path, from_body, to_body, diff_type FROM dolt_diff_files WHERE to_commit = ? AND from_commit = ?',
    )
    .all(l.commit_hash, l.base_hash) as {
    from_path: string | null;
    to_path: string | null;
    from_body: Uint8Array | null;
    to_body: Uint8Array | null;
    diff_type: string;
  }[];
  const txt = (b: Uint8Array | null) => (b ? Buffer.from(b).toString('utf8') : undefined);
  return rows.map((r) => ({
    path: (r.to_path ?? r.from_path)!,
    change: r.diff_type as 'added' | 'modified' | 'removed',
    before: txt(r.from_body),
    after: txt(r.to_body),
  }));
}

/** Start a branch at a launch, so edits from a run have their own history. */
export function branchFrom(lib: Library, launch: string, name: string): string {
  if (!lib.versioned)
    throw new PbError('E_UNSUPPORTED', 'branches need DoltLite', {
      possibleCause: '@dolthub/doltlite may not be installed in this project (npm install @dolthub/doltlite)',
    });
  const l = launchRow(lib, launch);
  lib.db.prepare('SELECT dolt_branch(?, ?) AS b').get(name, l.commit_hash);
  return name;
}

/** Commit edited files on a branch (the Workbench saving a spec opened from a run). */
export function commitOnBranch(
  lib: Library,
  branch: string,
  files: { path: string; body: string | Buffer }[],
  message: string,
): string {
  if (!lib.versioned) throw new PbError('E_UNSUPPORTED', 'branches need DoltLite');
  lib.db.prepare('SELECT dolt_checkout(?) AS c').get(branch);
  try {
    const put = lib.db.prepare('INSERT OR REPLACE INTO files VALUES (?, ?, ?)');
    for (const f of files) put.run(f.path, Buffer.from(f.body), Buffer.byteLength(f.body));
    return commit(lib, message);
  } finally {
    lib.db.prepare("SELECT dolt_checkout('main') AS c").get();
  }
}

/** The files on a branch (its head). */
export function branchFiles(lib: Library, branch: string): { path: string; body: Buffer }[] {
  if (!lib.versioned) throw new PbError('E_UNSUPPORTED', 'branches need DoltLite');
  if (!lib.db.prepare('SELECT 1 FROM dolt_branches WHERE name = ?').get(branch))
    throw new PbError('E_NOT_FOUND', `no branch ${branch}`);
  lib.db.prepare('SELECT dolt_checkout(?) AS c').get(branch);
  try {
    return (lib.db.prepare('SELECT path, body FROM files').all() as { path: string; body: Uint8Array }[]).map(
      (r) => ({
        path: r.path,
        body: Buffer.from(r.body),
      }),
    );
  } finally {
    lib.db.prepare("SELECT dolt_checkout('main') AS c").get();
  }
}

/** Write a launch's (or a branch's) files into a folder, for a rerun or to extract a project. */
export function restore(lib: Library, ref: { launch?: string; branch?: string }, out: string): number {
  const files = ref.branch ? branchFiles(lib, ref.branch) : filesAt(lib, ref.launch!);
  for (const f of files) {
    const p = join(out, f.path);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, f.body);
  }
  return files.length;
}

/** The library's commit log (newest first). */
export function history(lib: Library): { commit: string; message: string; date: string }[] {
  if (!lib.versioned) return [];
  return (
    lib.db.prepare('SELECT commit_hash, message, date FROM dolt_log').all() as {
      commit_hash: string;
      message: string;
      date: string;
    }[]
  ).map((r) => ({ commit: r.commit_hash, message: r.message, date: r.date }));
}
