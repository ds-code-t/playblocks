// History across launches (`.playblocks/history.db`, node:sqlite): each test attempt's steps,
// log templates, picture changes and failure signature, for baselines (the last passes of the same
// test), run diffs and "the same failure elsewhere". Derived: it can be deleted and rebuilt from
// the records (`playblocks index rebuild`). Searching the logs themselves is a scan of the plain
// files, with no full-text index: a byte scan answers in under a millisecond, and FTS5's word
// tokens miss "error" inside "TimeoutError".
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Entry } from './entries.ts';
import { entriesOf } from './moments.ts';

// biome-ignore lint/suspicious/noExplicitAny: node:sqlite's DatabaseSync, loaded lazily.
type Db = any;

let sqlite: { DatabaseSync: new (f: string) => Db } | undefined;
/** node:sqlite, loaded on first use (synchronously: the reporter's callbacks are synchronous). */
function load(): typeof sqlite {
  if (!sqlite) {
    const quiet = process.emitWarning;
    // node:sqlite says it is experimental once per process; PlayBlocks has said so in its docs.
    process.emitWarning = ((w: string | Error, ...a: unknown[]) =>
      String(w).includes('SQLite')
        ? undefined
        : (quiet as (...x: unknown[]) => void).call(process, w, ...a)) as typeof process.emitWarning;
    try {
      sqlite = createRequire(import.meta.url)('node:sqlite') as typeof sqlite;
    } finally {
      process.emitWarning = quiet;
    }
  }
  return sqlite;
}

/** The project's history across launches, for baselines (the last passes of the same test). */
export class History {
  readonly db: Db;
  constructor(db: Db) {
    this.db = db;
  }
  static open(root: string): History {
    const m = load();
    const f = join(root, '.playblocks', 'history.db');
    mkdirSync(dirname(f), { recursive: true });
    const db = new m!.DatabaseSync(f);
    // What is written over is wiped: it may have held a secret.
    db.exec(`PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS runs (run TEXT PRIMARY KEY, launch TEXT, test_id TEXT, title TEXT, status TEXT, at TEXT, ms INTEGER,
      steps TEXT, tpls TEXT, shots TEXT, sig TEXT, machine TEXT, branch TEXT);
      CREATE INDEX IF NOT EXISTS runs_test ON runs (test_id, at);`);
    return new History(db);
  }
  add(r: {
    run: string;
    launch: string;
    testId: string;
    title: string;
    status: string;
    at: string;
    ms: number;
    steps: { key: string; title: string; ms: number; tpls: string[] }[];
    tpls: Record<string, number>;
    /** Template patterns that followed each other ("a -> b"). */
    pairs?: string[];
    shots: { st?: number; chg: number; dhash?: string }[];
    sig?: string;
    machine?: string;
    branch?: string;
  }): void {
    this.db
      .prepare('INSERT OR REPLACE INTO runs VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(
        r.run,
        r.launch,
        r.testId,
        r.title,
        r.status,
        r.at,
        r.ms,
        JSON.stringify(r.steps),
        JSON.stringify({ c: r.tpls, p: r.pairs ?? [] }),
        JSON.stringify(r.shots),
        r.sig ?? null,
        r.machine ?? null,
        r.branch ?? null,
      );
  }
  /** Write a run's row again, each of its texts as `as` gives it: a value may be known for a secret only later. */
  again(run: string, as: (json: string) => string): void {
    const row = this.db.prepare('SELECT title, steps, tpls FROM runs WHERE run = ?').get(run) as
      | { title: string; steps: string; tpls: string }
      | undefined;
    if (row)
      this.db
        .prepare('UPDATE runs SET title = ?, steps = ?, tpls = ? WHERE run = ?')
        .run(JSON.parse(as(JSON.stringify(row.title))), as(row.steps), as(row.tpls), run);
  }
  /** The last passes of a test (the baseline), newest first. */
  baseline(testId: string, before: string, n = 10): HistoryRun[] {
    return (
      this.db
        .prepare(
          "SELECT * FROM runs WHERE test_id = ? AND status = 'passed' AND at < ? ORDER BY at DESC LIMIT ?",
        )
        .all(testId, before, n) as Record<string, string>[]
    ).map(parseRun);
  }
  get(run: string): HistoryRun | undefined {
    const r = this.db.prepare('SELECT * FROM runs WHERE run = ?').get(run) as
      | Record<string, string>
      | undefined;
    return r ? parseRun(r) : undefined;
  }
  /** Runs with the same failure signature (across launches). */
  bySig(sig: string, limit = 50): HistoryRun[] {
    return (
      this.db.prepare('SELECT * FROM runs WHERE sig = ? ORDER BY at DESC LIMIT ?').all(sig, limit) as Record<
        string,
        string
      >[]
    ).map(parseRun);
  }
  close(): void {
    try {
      this.db.close();
    } catch {}
  }
}

export interface HistoryRun {
  run: string;
  launch: string;
  testId: string;
  title: string;
  status: string;
  at: string;
  ms: number;
  steps: { key: string; title: string; ms: number; tpls: string[] }[];
  tpls: Record<string, number>;
  pairs: string[];
  shots: { st?: number; chg: number; dhash?: string }[];
  sig?: string;
  machine?: string;
}

function parseRun(r: Record<string, string>): HistoryRun {
  return {
    run: r.run,
    launch: r.launch,
    testId: r.test_id,
    title: r.title,
    status: r.status,
    at: r.at,
    ms: Number(r.ms),
    steps: JSON.parse(r.steps || '[]'),
    ...(() => {
      const t = JSON.parse(r.tpls || '{}');
      return t.c ? { tpls: t.c, pairs: t.p ?? [] } : { tpls: t, pairs: [] };
    })(),
    shots: JSON.parse(r.shots || '[]'),
    ...(r.sig ? { sig: r.sig } : {}),
    ...(r.machine ? { machine: r.machine } : {}),
  };
}

/** Read one attempt's log.jsonl (merging nothing: entries are written whole). */
export function readLog(runDir: string): Entry[] {
  const f = join(runDir, 'log.jsonl');
  if (!existsSync(f)) return [];
  return entriesOf(readFileSync(f, 'utf8'));
}

export function openHistory(root: string): History {
  return History.open(root);
}
