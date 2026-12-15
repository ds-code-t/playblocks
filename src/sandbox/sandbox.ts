// Sandboxes (Phase 51): a named, throw-away branch of the project's files, kept inside the
// project (.playblocks/sandboxes/<name>/) so it is easy to find and to clean. A sandbox holds only
// what changed (files/; a deleted file is a tombstone), the hashes of the project files it started
// from, an owner and a time to live. A run materialises the project with the changes applied in
// the sandbox's own tree/ and runs the tests there; promote copies the changes into the project,
// refusing a file the project changed since the sandbox started (unless forced).
import { toPosix } from '../paths/index.ts';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { runTests, type TestOptions, type TestSummary } from '../config/index.ts';
import { PbError } from '../registry/index.ts';

export interface SandboxMeta {
  name: string;
  owner?: string;
  createdAt: string;
  /** Hours until the sandbox may be cleaned away. */
  ttlHours: number;
  /** Project files the sandbox changed, with the project's hash when the change was made. */
  base: Record<string, string | null>;
  deleted: string[];
}

const SKIP = new Set([
  'node_modules',
  '.git',
  '.playblocks',
  'playblocks-results',
  'test-results',
  'playwright-report',
]);
const NAME = /^[a-z0-9][a-z0-9-]{0,47}$/;

const root = (cwd: string) => join(cwd, '.playblocks', 'sandboxes');
const dirOf = (cwd: string, name: string) => join(root(cwd), name);
const hash = (file: string) =>
  existsSync(file) ? createHash('sha1').update(readFileSync(file)).digest('hex') : null;

function checkName(name: string): void {
  if (!NAME.test(name))
    throw new PbError('E_INPUT', `bad sandbox name "${name}"`, {
      possibleCause: /\s/.test(name)
        ? 'spec files may have been given as part of the name (a sandbox name is one word; spec files go after it, sandbox run NAME FILE..., or in --files)'
        : 'the name may hold other characters (lowercase letters, digits and dashes, up to 48)',
    });
}

/** A project-relative path, refusing anything outside the project or inside PlayBlocks' own folders. */
function rel(cwd: string, path: string): string {
  const r = toPosix(normalize(isAbsolute(path) ? relative(cwd, path) : path));
  if (!r || r.startsWith('..') || isAbsolute(r) || SKIP.has(r.split('/')[0]))
    throw new PbError('E_INPUT', `"${path}" is not a project file a sandbox can change`);
  return r;
}

export function readMeta(cwd: string, name: string): SandboxMeta {
  checkName(name);
  const f = join(dirOf(cwd, name), 'meta.json');
  if (!existsSync(f))
    throw new PbError('E_NOT_FOUND', `no sandbox "${name}"`, {
      possibleCause: `the sandbox may not have been made yet, or it has another name (playblocks sandbox.create ${name})`,
      candidates: listSandboxes(cwd).map((s) => s.name),
    });
  return JSON.parse(readFileSync(f, 'utf8'));
}

function writeMeta(cwd: string, m: SandboxMeta): void {
  writeFileSync(join(dirOf(cwd, m.name), 'meta.json'), JSON.stringify(m, null, 1));
}

export function createSandbox(
  cwd: string,
  name: string,
  o: { owner?: string; ttlHours?: number } = {},
): SandboxMeta {
  checkName(name);
  if (existsSync(join(dirOf(cwd, name), 'meta.json')))
    throw new PbError('E_STATE', `the sandbox "${name}" already exists`, {
      possibleCause: `a sandbox of that name may be left from earlier (drop it, or pick another name)`,
    });
  mkdirSync(join(dirOf(cwd, name), 'files'), { recursive: true });
  const m: SandboxMeta = {
    name,
    ...(o.owner ? { owner: o.owner } : {}),
    createdAt: new Date().toISOString(),
    ttlHours: o.ttlHours ?? 24,
    base: {},
    deleted: [],
  };
  writeMeta(cwd, m);
  return m;
}

export function listSandboxes(cwd: string): (SandboxMeta & { expired: boolean; changes: number })[] {
  if (!existsSync(root(cwd))) return [];
  return readdirSync(root(cwd))
    .filter((n) => existsSync(join(root(cwd), n, 'meta.json')))
    .map((n) => {
      const m = JSON.parse(readFileSync(join(root(cwd), n, 'meta.json'), 'utf8')) as SandboxMeta;
      return {
        ...m,
        changes: Object.keys(m.base).length,
        expired: Date.now() >= Date.parse(m.createdAt) + m.ttlHours * 3_600_000,
      };
    });
}

/** Put a file's new text into the sandbox (the project's file is untouched). */
export function writeSandboxFile(cwd: string, name: string, path: string, text: string): string {
  const m = readMeta(cwd, name);
  const r = rel(cwd, path);
  if (!(r in m.base)) m.base[r] = hash(join(cwd, r));
  m.deleted = m.deleted.filter((d) => d !== r);
  const f = join(dirOf(cwd, name), 'files', r);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, text);
  writeMeta(cwd, m);
  return r;
}

/** Delete a file in the sandbox (a tombstone; the project's file is untouched). */
export function deleteSandboxFile(cwd: string, name: string, path: string): string {
  const m = readMeta(cwd, name);
  const r = rel(cwd, path);
  rmSync(join(dirOf(cwd, name), 'files', r), { force: true });
  // A file the sandbox added and the project never had is simply gone: nothing to delete there.
  if (!existsSync(join(cwd, r))) {
    delete m.base[r];
    writeMeta(cwd, m);
    return r;
  }
  if (!(r in m.base)) m.base[r] = hash(join(cwd, r));
  if (!m.deleted.includes(r)) m.deleted.push(r);
  writeMeta(cwd, m);
  return r;
}

/** A file as the sandbox sees it: its own copy, gone, or the project's. */
export function readSandboxFile(cwd: string, name: string, path: string): string | undefined {
  const m = readMeta(cwd, name);
  const r = rel(cwd, path);
  if (m.deleted.includes(r)) return undefined;
  const own = join(dirOf(cwd, name), 'files', r);
  if (existsSync(own)) return readFileSync(own, 'utf8');
  const p = join(cwd, r);
  return existsSync(p) ? readFileSync(p, 'utf8') : undefined;
}

export interface SandboxChange {
  path: string;
  change: 'add' | 'update' | 'delete';
  /** The project changed this file since the sandbox did (a conflict on promote). */
  projectMoved: boolean;
}

export function diffSandbox(cwd: string, name: string): SandboxChange[] {
  const m = readMeta(cwd, name);
  return Object.entries(m.base)
    .map(([path, was]) => ({
      path,
      change: (m.deleted.includes(path)
        ? 'delete'
        : was === null
          ? 'add'
          : 'update') as SandboxChange['change'],
      projectMoved: hash(join(cwd, path)) !== was,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** The project with the sandbox's changes applied, in the sandbox's own tree/ folder. */
export function materialise(cwd: string, name: string): string {
  const m = readMeta(cwd, name);
  const tree = join(dirOf(cwd, name), 'tree');
  rmSync(tree, { recursive: true, force: true });
  mkdirSync(tree, { recursive: true });
  for (const n of readdirSync(cwd)) {
    if (SKIP.has(n)) continue;
    cpSync(join(cwd, n), join(tree, n), {
      recursive: true,
      filter: (src) => !SKIP.has(src.split(sep).at(-1)!),
    });
  }
  if (existsSync(join(cwd, 'node_modules')))
    symlinkSync(
      join(cwd, 'node_modules'),
      join(tree, 'node_modules'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
  cpSync(join(dirOf(cwd, name), 'files'), tree, { recursive: true });
  for (const d of m.deleted) rmSync(join(tree, d), { force: true });
  return tree;
}

/**
 * Run tests with the sandbox's changes: the tree is rebuilt, the tests run there, and the run's
 * records are copied into the project's results under a launch that names the sandbox.
 */
export async function runSandbox(
  cwd: string,
  name: string,
  o: TestOptions = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<TestSummary & { tree: string }> {
  const tree = materialise(cwd, name);
  const results = join(tree, 'playblocks-results');
  let summary: TestSummary;
  try {
    summary = await runTests(tree, o, { ...env, PLAYBLOCKS_SANDBOX: name, PLAYBLOCKS_RUN_KIND: 'workbench' });
  } finally {
    if (existsSync(results))
      for (const launch of readdirSync(results).filter((x) => !x.startsWith('.')))
        cpSync(join(results, launch), join(cwd, 'playblocks-results', launch), { recursive: true });
  }
  return { ...summary, tree };
}

/** Copy the sandbox's changes into the project. A file the project changed since is a conflict. */
export function promoteSandbox(cwd: string, name: string, o: { force?: boolean } = {}): SandboxChange[] {
  const changes = diffSandbox(cwd, name);
  const moved = changes.filter((c) => c.projectMoved);
  if (moved.length && !o.force)
    throw new PbError(
      'E_STATE',
      `the project changed ${moved.map((c) => c.path).join(', ')} since the sandbox did`,
      {
        possibleCause:
          'the same files may have been changed in the project and in the sandbox (sandbox.diff shows them; promote --force overwrites, or the sandbox is dropped)',
      },
    );
  const m = readMeta(cwd, name);
  for (const c of changes) {
    const to = join(cwd, c.path);
    if (c.change === 'delete') rmSync(to, { force: true });
    else {
      mkdirSync(dirname(to), { recursive: true });
      cpSync(join(dirOf(cwd, name), 'files', c.path), to);
    }
  }
  // Promoted: the sandbox now starts from the project as it is.
  m.base = Object.fromEntries(Object.keys(m.base).map((p) => [p, hash(join(cwd, p))]));
  writeMeta(cwd, m);
  return changes;
}

export function dropSandbox(cwd: string, name: string): void {
  readMeta(cwd, name);
  rmSync(dirOf(cwd, name), { recursive: true, force: true });
}

/** Drop every expired sandbox; gives back their names. */
export function cleanSandboxes(cwd: string): string[] {
  const gone = listSandboxes(cwd).filter((s) => s.expired);
  for (const s of gone) rmSync(dirOf(cwd, s.name), { recursive: true, force: true });
  return gone.map((s) => s.name);
}
