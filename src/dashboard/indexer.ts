// Query index built from run records. Always rebuildable: records are the source of truth.
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { listLaunches, listRecords } from '../record-tools/index.ts';

export const SCHEMA = `
CREATE TABLE launches (id TEXT PRIMARY KEY, started_at TEXT, ended_at TEXT, status TEXT, commit_sha TEXT, branch TEXT, dirty INTEGER,
  passed INTEGER, failed INTEGER, skipped INTEGER, flaky INTEGER, rerun_of TEXT, source TEXT);
CREATE TABLE runs (id TEXT PRIMARY KEY, launch TEXT, test_id TEXT, title TEXT, title_path TEXT, file TEXT, line INTEGER, project TEXT,
  status TEXT, ok INTEGER, retry INTEGER, started_at TEXT, start_ms INTEGER, ms INTEGER, parent TEXT, rerun_of TEXT, trace TEXT);
CREATE TABLE steps (run TEXT, idx INTEGER, path TEXT, title TEXT, cat TEXT, start_ms INTEGER, ms INTEGER, ok INTEGER, err TEXT);
CREATE TABLE entities (run TEXT, kind TEXT, entity_id TEXT, step TEXT, at INTEGER, attrs TEXT);
CREATE TABLE errors (run TEXT, scope TEXT, msg TEXT, loc TEXT, step TEXT);
CREATE TABLE logs (run TEXT, at INTEGER, level TEXT, msg TEXT, step TEXT);
CREATE TABLE calls (run TEXT, at INTEGER, name TEXT, protocol TEXT, effect TEXT, status INTEGER, ms INTEGER, step TEXT);
CREATE TABLE tags (run TEXT, tag TEXT);
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT);
CREATE INDEX runs_launch ON runs(launch);
CREATE INDEX entities_id ON entities(kind, entity_id);
CREATE INDEX errors_scope ON errors(scope);
`;

type Db = {
  exec(sql: string): void;
  prepare(sql: string): { run(...p: unknown[]): unknown };
  close(): void;
};

export interface IndexStats {
  launches: number;
  runs: number;
  entities: number;
  errors: number;
  file: string;
}

/** Build index.db from the records folder. The old file is replaced. */
export async function buildIndex(resultsDir: string, file: string, source = 'local'): Promise<IndexStats> {
  const { DatabaseSync } = await import('node:sqlite');
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  if (existsSync(tmp)) rmSync(tmp);
  const db = new DatabaseSync(tmp) as unknown as Db;
  db.exec(SCHEMA);
  const launches = listLaunches(resultsDir);
  const runs = listRecords(resultsDir);
  const ins = (table: string, n: number) =>
    db.prepare(`INSERT INTO ${table} VALUES (${Array(n).fill('?').join(',')})`);
  const L = ins('launches', 13);
  const R = ins('runs', 17);
  const S = ins('steps', 9);
  const E = ins('entities', 6);
  const X = ins('errors', 5);
  const G = ins('logs', 5);
  const C = ins('calls', 8);
  const T = ins('tags', 2);
  const nul = (v: unknown) => (v === undefined ? null : v);
  let entities = 0;
  let errors = 0;
  db.exec('BEGIN');
  for (const l of launches) {
    L.run(
      l.id,
      l.startedAt,
      nul(l.endedAt),
      nul(l.status),
      nul(l.git?.commit),
      nul(l.git?.branch),
      l.git?.dirty ? 1 : 0,
      l.counts?.passed ?? 0,
      l.counts?.failed ?? 0,
      l.counts?.skipped ?? 0,
      l.counts?.flaky ?? 0,
      nul(l.rerunOf),
      source,
    );
  }
  for (const r of runs) {
    const start = Date.parse(r.startedAt);
    R.run(
      r.id,
      r.launch,
      r.test.id,
      r.test.title,
      r.test.titlePath.join(' › '),
      r.test.file,
      r.test.line,
      r.test.project,
      r.status,
      r.ok ? 1 : 0,
      r.retry,
      r.startedAt,
      start,
      r.ms,
      nul(r.parent),
      nul(r.rerunOf),
      nul(r.trace),
    );
    r.steps.forEach((s, i) => {
      S.run(r.id, i, s.path, s.title, s.cat, s.start, s.ms, s.ok ? 1 : 0, nul(s.err));
    });
    for (const e of r.entities) {
      E.run(r.id, e.kind, e.id, e.step, e.at, e.attrs ? JSON.stringify(e.attrs) : null);
      entities++;
    }
    for (const e of r.errors) {
      X.run(r.id, e.scope, e.msg, nul(e.loc), nul(e.step));
      errors++;
    }
    for (const g of r.logs) G.run(r.id, g.at, nul(g.level), g.msg, g.step);
    for (const ev of r.events) {
      if (ev.type !== 'call') continue;
      const res = ev.response as { status?: number } | undefined;
      C.run(
        r.id,
        nul(ev.at),
        String(ev.name),
        nul(ev.protocol),
        nul(ev.effect),
        nul(res?.status),
        nul(ev.ms),
        nul(ev.step),
      );
    }
    for (const t of r.tags ?? []) T.run(r.id, t);
  }
  db.prepare('INSERT INTO meta VALUES (?, ?)').run('builtAt', new Date().toISOString());
  db.prepare('INSERT INTO meta VALUES (?, ?)').run('source', source);
  db.exec('COMMIT');
  db.close();
  rmSync(file, { force: true });
  const { renameSync } = await import('node:fs');
  renameSync(tmp, file);
  return { launches: launches.length, runs: runs.length, entities, errors, file };
}
