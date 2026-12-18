// Query index built from run records. Always rebuildable: records are the source of truth.
// buildIndex writes it from scratch; updateIndex re-indexes only the launches that changed.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { type Description, formatDescription } from '../describe/index.ts';
import { scriptVersion } from '../records/index.ts';
import { listLaunches, listRecords } from '../record-tools/index.ts';

export const SCHEMA_VERSION = '8';

export const SCHEMA = `
CREATE TABLE launches (id TEXT PRIMARY KEY, started_at TEXT, ended_at TEXT, status TEXT, commit_sha TEXT, branch TEXT, dirty INTEGER,
  passed INTEGER, failed INTEGER, skipped INTEGER, flaky INTEGER, rerun_of TEXT, source TEXT,
  node_v TEXT, playwright_v TEXT, playblocks_v TEXT, name TEXT, initiator TEXT, user TEXT, interrupted INTEGER);
CREATE TABLE appversions (run TEXT, app TEXT, version TEXT, at INTEGER, step TEXT);
CREATE TABLE runs (id TEXT PRIMARY KEY, launch TEXT, test_id TEXT, title TEXT, title_path TEXT, file TEXT, line INTEGER, project TEXT,
  status TEXT, ok INTEGER, retry INTEGER, started_at TEXT, start_ms INTEGER, ms INTEGER, parent TEXT, rerun_of TEXT, trace TEXT,
  commit_sha TEXT, machine TEXT, script TEXT);
CREATE TABLE steps (run TEXT, idx INTEGER, path TEXT, title TEXT, cat TEXT, start_ms INTEGER, ms INTEGER, ok INTEGER, err TEXT,
  sid TEXT, file TEXT, line INTEGER, hash TEXT, def TEXT);
CREATE TABLE entities (run TEXT, kind TEXT, entity_id TEXT, step TEXT, at INTEGER, attrs TEXT, use TEXT);
CREATE TABLE errors (run TEXT, scope TEXT, msg TEXT, loc TEXT, step TEXT);
CREATE TABLE logs (run TEXT, at INTEGER, level TEXT, msg TEXT, step TEXT);
CREATE TABLE calls (run TEXT, at INTEGER, name TEXT, protocol TEXT, effect TEXT, status INTEGER, ms INTEGER, step TEXT);
CREATE TABLE attachments (run TEXT, idx INTEGER, name TEXT, file TEXT, type TEXT);
CREATE TABLE tags (run TEXT, tag TEXT);
CREATE TABLE targets (run TEXT, idx INTEGER, sid TEXT, verb TEXT, cat TEXT, name TEXT, target TEXT);
CREATE TABLE stepmeta (run TEXT, step TEXT, title TEXT, name TEXT, kind TEXT, tags TEXT);
CREATE TABLE signals (run TEXT, gid TEXT, sig TEXT, src TEXT, st TEXT, at TEXT, img TEXT, m TEXT);
CREATE TABLE sigs (run TEXT, sig TEXT, msg TEXT);
CREATE TABLE pictures (run TEXT, st INTEGER, at INTEGER, img TEXT, ph TEXT, pal TEXT);
CREATE INDEX pictures_ph ON pictures (ph);
CREATE TABLE styles (run TEXT, fp TEXT, parts TEXT);
CREATE TABLE counters (run TEXT, idx INTEGER, phrase TEXT, nodes INTEGER, listeners INTEGER, heap INTEGER, flag TEXT);
CREATE TABLE scores (run TEXT, part TEXT, category TEXT, score INTEGER);
CREATE TABLE states (run TEXT, phase TEXT, item TEXT);
CREATE TABLE indexed (launch TEXT PRIMARY KEY, sig TEXT);
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT);
CREATE INDEX runs_launch ON runs(launch);
CREATE INDEX runs_start ON runs(start_ms);
CREATE INDEX steps_run ON steps(run);
CREATE INDEX steps_sid ON steps(sid);
CREATE INDEX entities_id ON entities(kind, entity_id);
CREATE INDEX entities_run ON entities(run);
CREATE INDEX errors_scope ON errors(scope);
CREATE INDEX targets_name ON targets(name);
`;

const CHILD_TABLES = [
  'counters',
  'scores',
  'states',
  'pictures',
  'styles',
  'steps',
  'appversions',
  'entities',
  'errors',
  'logs',
  'calls',
  'attachments',
  'tags',
  'targets',
  'stepmeta',
  'signals',
  'sigs',
];

type Db = {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...p: unknown[]): unknown;
    all(...p: unknown[]): unknown[];
    get(...p: unknown[]): unknown;
  };
  close(): void;
};

export interface IndexStats {
  launches: number;
  runs: number;
  entities: number;
  errors: number;
  file: string;
  /** Launches (re)indexed by this call; all of them for a full build. */
  changed?: number;
}

/** A launch folder's signature: changes when its launch.json or any record in it changes. */
function launchSig(resultsDir: string, id: string): string {
  const dir = join(resultsDir, id);
  const parts: string[] = [];
  try {
    parts.push(String(statSync(join(dir, 'launch.json')).mtimeMs));
    for (const d of readdirSync(dir).sort()) {
      try {
        parts.push(`${d}:${statSync(join(dir, d, 'record.json')).mtimeMs}`);
      } catch {}
    }
  } catch {}
  return parts.join('|');
}

async function open(file: string): Promise<Db> {
  const { DatabaseSync } = await import('node:sqlite');
  return new DatabaseSync(file) as unknown as Db;
}

/** Insert one launch and its runs. Returns entity and error counts. */
function insertLaunch(
  db: Db,
  resultsDir: string,
  l: ReturnType<typeof listLaunches>[number],
  source: string,
): { runs: number; entities: number; errors: number } {
  const ins = (table: string, n: number) =>
    db.prepare(`INSERT INTO ${table} VALUES (${Array(n).fill('?').join(',')})`);
  const nul = (v: unknown) => (v === undefined ? null : v);
  ins('launches', 20).run(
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
    // Versions: so the dashboard can show when an error started.
    nul(l.versions?.node),
    nul(l.versions?.playwright),
    nul(l.versions?.playblocks),
    // The launch name and who started it: filters for the dashboard and the admin page.
    nul((l as { name?: string }).name),
    nul((l as { initiator?: { host?: string } }).initiator?.host),
    nul((l as { initiator?: { user?: string } }).initiator?.user),
    (l as { interrupted?: boolean }).interrupted ? 1 : 0,
  );
  const R = ins('runs', 20);
  const S = ins('steps', 14);
  const E = ins('entities', 7);
  const X = ins('errors', 5);
  const G = ins('logs', 5);
  const C = ins('calls', 8);
  const A = ins('attachments', 5);
  const T = ins('tags', 2);
  const P = ins('targets', 7);
  const M2 = ins('stepmeta', 6);
  const V = ins('appversions', 5);
  let entities = 0;
  let errors = 0;
  const runs = listRecords(resultsDir, l.id).filter((r) => r.launch === l.id);
  const SG = db.prepare('INSERT INTO signals VALUES (?,?,?,?,?,?,?,?)');
  const SI = db.prepare('INSERT INTO sigs VALUES (?,?,?)');
  const PI = db.prepare('INSERT INTO pictures VALUES (?,?,?,?,?,?)');
  const ST = db.prepare('INSERT INTO styles VALUES (?,?,?)');
  const CO = db.prepare('INSERT INTO counters VALUES (?,?,?,?,?,?,?)');
  const SC = db.prepare('INSERT INTO scores VALUES (?,?,?,?)');
  const SS = db.prepare('INSERT INTO states VALUES (?,?,?)');
  for (const r of runs) {
    // Signal hits and the failure signature, from the files beside the record.
    const rd = join(resultsDir, r.id);
    for (const line of readText(join(rd, 'signals.jsonl')).split('\n')) {
      if (!line.trim()) continue;
      try {
        const h = JSON.parse(line);
        SG.run(
          r.id,
          h.id ?? null,
          h.sig,
          h.src,
          h.st === undefined ? null : JSON.stringify(h.st),
          h.at ?? null,
          h.img ?? null,
          String(h.m ?? '').slice(0, 200),
        );
      } catch {}
    }
    // The picture library across the history: each step picture's perceptual
    // hash and colour fingerprint, worked out where it was taken; the page's style fingerprint.
    for (const line of readText(join(rd, 'log.jsonl')).split('\n')) {
      if (!line.includes('"ph"')) continue;
      try {
        const e = JSON.parse(line);
        if (e.k === 'shot' && e.d?.ph)
          PI.run(
            r.id,
            e.st ?? null,
            e.t ?? null,
            String(e.ref?.[0] ?? '').replace(/^img:/, '') || null,
            e.d.ph,
            e.d.pal ?? null,
          );
      } catch {}
    }
    if (r.files && (r.files as { style?: { fp: string; parts: unknown } }).style) {
      const st = (r.files as { style: { fp: string; parts: unknown } }).style;
      ST.run(r.id, st.fp, JSON.stringify(st.parts ?? {}));
    }
    for (const line of readText(join(rd, 'log.jsonl')).split('\n')) {
      if (!line.includes('"sig"')) continue;
      try {
        const e = JSON.parse(line);
        if (e.k === 'error' && e.sig) {
          SI.run(r.id, e.sig, String(e.msg).slice(0, 200));
          break;
        }
      } catch {}
    }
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
      Date.parse(r.startedAt),
      r.ms,
      nul(r.parent),
      nul(r.rerunOf),
      nul(r.trace),
      nul(l.git?.commit),
      nul((r as { machine?: { name?: string } }).machine?.name),
      scriptVersion(
        r.steps.map((s) => ({
          key: s.id ?? `${s.file ?? ''}:${s.line ?? 0}:${s.hash ?? ''}`,
          ...(s.hash ? { hash: s.hash } : {}),
          ...(s.def ? { def: s.def } : {}),
        })),
      ),
    );
    r.steps.forEach((s, i) => {
      S.run(
        r.id,
        i,
        s.path,
        s.title,
        s.cat,
        s.start,
        s.ms,
        s.ok ? 1 : 0,
        nul(s.err),
        nul(s.id),
        nul(s.file),
        nul(s.line),
        nul(s.hash),
        nul(s.def),
      );
    });
    for (const e of r.entities) {
      E.run(r.id, e.kind, e.id, e.step, e.at, e.attrs ? JSON.stringify(e.attrs) : null, e.use ?? 'mention');
      entities++;
    }
    for (const e of r.errors) {
      X.run(r.id, e.scope, e.msg, nul(e.loc), nul(e.step));
      errors++;
    }
    for (const g of r.logs) G.run(r.id, g.at, nul(g.level), g.msg, g.step);
    for (const ev of r.events) {
      if (ev.type === 'step') {
        // Step kind, tags and name (data-model decision 20): on the declaring step only.
        M2.run(
          r.id,
          nul(ev.step),
          nul(ev.title),
          nul(ev.name ?? ev.id),
          nul(ev.kind),
          JSON.stringify(ev.tags ?? []),
        );
        continue;
      }
      if (ev.type === 'appVersion') {
        V.run(r.id, String(ev.app), String(ev.version), nul(ev.at), nul(ev.step));
        continue;
      }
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
    (r.attachments ?? []).forEach((a, i) => {
      A.run(r.id, i, a.name, nul(a.file), a.type);
    });
    for (const t of r.tags ?? []) T.run(r.id, t);
    // Columns derived from the record's own events: each phrase's counter change, each
    // audit's category scores, and the state digest at the test's start and end (principle 15).
    let phraseIdx = 0;
    for (const ev of r.events) {
      if (ev.type === 'phrase') {
        const c = ev.counters as
          | { nodes?: number; listeners?: number; heapBytes?: number; flag?: string }
          | undefined;
        if (c)
          CO.run(
            r.id,
            phraseIdx,
            String(ev.phrase ?? ''),
            nul(c.nodes),
            nul(c.listeners),
            nul(c.heapBytes),
            nul(c.flag),
          );
        phraseIdx++;
      } else if (ev.type === 'audit' && ev.status === 'done') {
        for (const [cat, score] of Object.entries((ev.scores as Record<string, number | null>) ?? {}))
          SC.run(r.id, String(ev.part ?? ''), cat, score);
      } else if (ev.type === 'state') {
        const at = String(ev.phase);
        const items =
          at === 'start'
            ? ((ev.items as string[]) ?? [])
            : [
                ...((ev.added as string[]) ?? []).map((x) => `+${x}`),
                ...((ev.removed as string[]) ?? []).map((x) => `-${x}`),
                ...((ev.changed as string[]) ?? []).map((x) => `~${x}`),
              ];
        for (const item of items) SS.run(r.id, at, item);
      }
    }
    // The elements pb() steps acted on, so xref can find every step that touched one.
    for (const ev of r.events) {
      if (ev.type !== 'plan') continue;
      const i = r.steps.findIndex((s) => s.title === ev.sentence);
      for (const a of (ev.plan as { verb: string; target?: Description | { it: true } }[]) ?? []) {
        if (!a.target || 'it' in a.target) continue;
        const d = a.target as Description;
        P.run(
          r.id,
          i < 0 ? null : i,
          i < 0 ? null : nul(r.steps[i].id),
          a.verb,
          nul(d.category?.toLowerCase()),
          nul(d.text?.toLowerCase()),
          formatDescription(d),
        );
      }
    }
  }
  db.prepare('INSERT OR REPLACE INTO indexed VALUES (?, ?)').run(l.id, launchSig(resultsDir, l.id));
  return { runs: runs.length, entities, errors };
}

function readText(f: string): string {
  try {
    return readFileSync(f, 'utf8');
  } catch {
    return '';
  }
}

function deleteLaunch(db: Db, id: string): void {
  for (const t of CHILD_TABLES)
    db.prepare(`DELETE FROM ${t} WHERE run IN (SELECT id FROM runs WHERE launch = ?)`).run(id);
  db.prepare('DELETE FROM runs WHERE launch = ?').run(id);
  db.prepare('DELETE FROM launches WHERE id = ?').run(id);
  db.prepare('DELETE FROM indexed WHERE launch = ?').run(id);
}

function totals(db: Db): Pick<IndexStats, 'launches' | 'runs' | 'entities' | 'errors'> {
  const n = (t: string) => (db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
  return { launches: n('launches'), runs: n('runs'), entities: n('entities'), errors: n('errors') };
}

function setMeta(db: Db, source: string): void {
  const M = db.prepare('INSERT OR REPLACE INTO meta VALUES (?, ?)');
  M.run('builtAt', new Date().toISOString());
  M.run('source', source);
  M.run('schema', SCHEMA_VERSION);
}

/** Build index.db from the records folder. The old file is replaced. */
export async function buildIndex(resultsDir: string, file: string, source = 'local'): Promise<IndexStats> {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  rmSync(tmp, { force: true });
  const db = await open(tmp);
  db.exec(SCHEMA);
  const launches = listLaunches(resultsDir);
  db.exec('BEGIN');
  for (const l of launches) insertLaunch(db, resultsDir, l, source);
  setMeta(db, source);
  db.exec('COMMIT');
  const t = totals(db);
  db.close();
  rmSync(file, { force: true });
  renameSync(tmp, file);
  return { ...t, file, changed: launches.length };
}

/**
 * Bring index.db up to date with the records folder, re-indexing only launches that were
 * added, changed, or removed. Falls back to a full build when there is no index of this schema.
 * Readers never see a half-written file: the update is written to a copy that replaces it.
 */
export async function updateIndex(resultsDir: string, file: string, source = 'local'): Promise<IndexStats> {
  if (!existsSync(file)) return buildIndex(resultsDir, file, source);
  const tmp = `${file}.tmp`;
  rmSync(tmp, { force: true });
  copyFileSync(file, tmp);
  const db = await open(tmp);
  let schema: string | undefined;
  try {
    schema = (db.prepare("SELECT v FROM meta WHERE k = 'schema'").get() as { v: string } | undefined)?.v;
  } catch {}
  if (schema !== SCHEMA_VERSION) {
    db.close();
    rmSync(tmp, { force: true });
    return buildIndex(resultsDir, file, source);
  }
  const known = new Map(
    (db.prepare('SELECT launch, sig FROM indexed').all() as { launch: string; sig: string }[]).map((r) => [
      r.launch,
      r.sig,
    ]),
  );
  const launches = listLaunches(resultsDir);
  let changed = 0;
  db.exec('BEGIN');
  for (const l of launches) {
    const sig = launchSig(resultsDir, l.id);
    if (known.get(l.id) === sig) continue;
    deleteLaunch(db, l.id);
    insertLaunch(db, resultsDir, l, source);
    changed++;
  }
  const present = new Set(launches.map((l) => l.id));
  for (const id of known.keys()) {
    if (present.has(id)) continue;
    deleteLaunch(db, id);
    changed++;
  }
  if (changed) setMeta(db, source);
  db.exec('COMMIT');
  const t = totals(db);
  db.close();
  if (changed) renameSync(tmp, file);
  else rmSync(tmp, { force: true });
  return { ...t, file, changed };
}

/**
 * The tables kept per run in a light index (`lightenIndex`): one row per step, log line, target,
 * picture, style, counter or attachment. The rest stays in the index, so every filter but log text
 * works from it alone.
 */
export const RUN_TABLES = ['steps', 'logs', 'targets', 'pictures', 'styles', 'counters', 'attachments'];
/** How many lines of an error the light index keeps; the whole error is in the run's own file. */
export const LIGHT_ERROR_LINES = 3;

/** The folder of the runs' own files beside a light index. */
export const RUN_FILES_DIR = 'details';
/** Where a run's own file sits beside a light index: `details/<run id>.db`. */
export function runFile(indexFile: string, run: string): string {
  const parts = run.split('/');
  return join(dirname(indexFile), RUN_FILES_DIR, ...parts.slice(0, -1), `${parts.at(-1)}.db`);
}

/**
 * Make an index light (Dan, 2026-12-17): each run's steps, log lines and the like move to a file
 * of the run's own (`runFile`, in `details/`), with its whole errors, fetched when the run is opened; the index
 * keeps one light row per run (launch, test, times, result, tags, entities, versions, machine, the
 * first lines of its errors), so a hosted dashboard loads little. Agents on the machine keep the
 * full index (`.playblocks/dashboard/index.db`); the published site is light.
 */
export async function lightenIndex(file: string): Promise<{ runs: number }> {
  const db = await open(file);
  const runs = (db.prepare('SELECT id FROM runs').all() as { id: string }[]).map((r) => r.id);
  rmSync(join(dirname(file), RUN_FILES_DIR), { recursive: true, force: true });
  for (const id of runs) {
    const to = runFile(file, id);
    mkdirSync(dirname(to), { recursive: true });
    rmSync(to, { force: true });
    const one = await open(to);
    one.exec(SCHEMA);
    one.close();
    db.prepare('ATTACH DATABASE ? AS one').run(to);
    db.exec('BEGIN');
    for (const t of [...RUN_TABLES, 'errors'])
      db.prepare(`INSERT INTO one.${t} SELECT * FROM main.${t} WHERE run = ?`).run(id);
    db.prepare("INSERT INTO one.meta (k, v) VALUES ('run', ?)").run(id);
    db.exec('COMMIT');
    db.exec('DETACH DATABASE one');
  }
  db.exec('BEGIN');
  for (const t of RUN_TABLES) db.exec(`DELETE FROM ${t}`);
  const errs = db.prepare('SELECT rowid, msg FROM errors').all() as { rowid: number; msg: string | null }[];
  const cut = db.prepare('UPDATE errors SET msg = ? WHERE rowid = ?');
  for (const e of errs) {
    const lines = String(e.msg ?? '').split('\n');
    if (lines.length > LIGHT_ERROR_LINES) cut.run(lines.slice(0, LIGHT_ERROR_LINES).join('\n'), e.rowid);
  }
  db.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('light', '1')").run();
  db.exec('COMMIT');
  db.exec('VACUUM');
  db.close();
  return { runs: runs.length };
}
