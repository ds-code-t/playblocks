// Questions agents ask of run history, answered from the index (kept up to date first):
// dashboard.query (lean run list), xref (everything that touched an element), and overlap
// (runs that ran at the same time and failed the same way).
import { join } from 'node:path';
import { thingReader } from '../element-types/index.ts';
import { defineOp, type OpContext, PbError } from '../registry/index.ts';

/** Make text literal inside a LIKE pattern (used with ESCAPE '\\'). */
const likeEsc = (s: string) => s.replace(/[\\%_]/g, '\\$&');
import { updateIndex } from './indexer.ts';
import { parseSearch, search, searchWhere } from './search.ts';
import { resultsDir } from '../records/index.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

type Row = Record<string, unknown>;
type Db = {
  prepare(sql: string): { all(...p: unknown[]): Row[]; get(...p: unknown[]): Row | undefined };
  close(): void;
};

/** The project's index, brought up to date with its records. */
export async function openIndex(ctx: OpContext): Promise<Db> {
  const file = join(ctx.cwd, '.playblocks', 'dashboard', 'index.db');
  await updateIndex(resultsDir(ctx.cwd), file);
  const { DatabaseSync } = await import('node:sqlite');
  return new DatabaseSync(file, { readOnly: true }) as unknown as Db;
}

const iso = (ms: unknown) =>
  typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;

export { parseSearch } from './search.ts';

export const queryOp = defineOp({
  name: 'dashboard.query',
  group: 'dashboard',
  summary:
    "Runs from the index, newest first, with the total count (filters: status, title, entity, tag, error, launch; or one line: --q 'status:failed tag:@smoke entity:account=ACC-1 since:2d -error:timeout checkout')",
  tags: READ,
  params: {
    q: {
      type: 'string',
      pos: 0,
      desc: 'one-line search: key:value (status, test, entity, tag, kind, steptag, error, scope, launch, commit, run, version, since, from, to), -key:value for not, other words in the title',
    },
    status: { type: 'string', desc: 'passed, failed, ...' },
    title: { type: 'string', desc: 'title contains' },
    entity: { type: 'string', desc: 'kind=id, or an id' },
    tag: { type: 'string' },
    kind: { type: 'string', desc: 'runs with a step of this kind (service, ...)' },
    stepTag: { type: 'string', desc: 'runs with a step carrying this tag' },
    error: { type: 'string', desc: 'error text contains' },
    launch: { type: 'string', desc: 'launch id (or its start)' },
    since: { type: 'string', desc: 'only runs this recent: 30m, 6h, 2d, 1w' },
    commit: { type: 'string', desc: 'commit (or its start)' },
    max: { type: 'number', default: 20, desc: 'runs to return' },
  },
  async run(
    i: {
      q?: string;
      since?: string;
      commit?: string;
      status?: string;
      title?: string;
      entity?: string;
      tag?: string;
      kind?: string;
      stepTag?: string;
      error?: string;
      launch?: string;
      max: number;
    },
    ctx,
  ) {
    // One search: the same module the dashboard page uses builds the SQL.
    const parts = parseSearch(i.q ?? '');
    const named: Record<string, string | undefined> = {
      status: i.status,
      text: i.title,
      entity: i.entity,
      tag: i.tag,
      kind: i.kind,
      steptag: i.stepTag,
      error: i.error,
      launch: i.launch,
      since: i.since,
      commit: i.commit,
    };
    for (const [k, v] of Object.entries(named)) if (v) parts.set[k] = v;
    if (parts.set.since && search.spanMs(parts.set.since) === undefined)
      throw new PbError('E_INPUT', `"${parts.set.since}" is not a time span`, {
        possibleCause: 'the span may be written in another form (30m, 6h, 2d or 1w)',
      });
    const { sql: w, args: p, problems } = searchWhere(parts);
    if (problems.length) throw new PbError('E_INPUT', `cannot search for ${problems.join(', ')}`);
    const db = await openIndex(ctx);
    try {
      const total = Number(db.prepare(`SELECT count(*) AS n FROM runs r ${w}`).get(...p)?.n ?? 0);
      const runs = db
        .prepare(
          `SELECT r.id, r.title, r.status, r.ms, r.start_ms, r.file, r.line FROM runs r ${w} ORDER BY r.start_ms DESC LIMIT ?`,
        )
        .all(...p, Math.max(0, i.max))
        .map((r) => ({
          id: r.id,
          title: r.title,
          status: r.status,
          ms: r.ms,
          at: iso(r.start_ms),
          at_file: `${r.file}:${r.line}`,
        }));
      return { total, runs };
    } finally {
      db.close();
    }
  },
});

/** A query for an element: a description (the "Pay" Button), or role=name, or plain text. */
function elementQuery(q: string): { cat?: string; name?: string } {
  const role = /^([a-z ]+)=(.+)$/i.exec(q);
  if (role) return { cat: role[1].trim().toLowerCase(), name: role[2].trim().toLowerCase() };
  try {
    const d = thingReader()(q);
    if (d.text !== undefined || d.category)
      return { cat: d.category?.toLowerCase(), name: d.text?.toLowerCase() };
  } catch {}
  return { name: q.replace(/^#/, '').toLowerCase() };
}

export const xrefOp = defineOp({
  name: 'xref',
  group: 'records',
  summary:
    'Everything in the records that touched an element: runs, steps, log lines, errors, and screenshots (newest first)',
  tags: READ,
  params: {
    element: { type: 'string', required: true, pos: 0, desc: 'the "Pay" Button, button=Pay, or text' },
    max: { type: 'number', default: 20, desc: 'runs to return' },
  },
  async run(i: { element: string; max: number }, ctx) {
    const { cat, name } = elementQuery(i.element);
    if (!name && !cat) throw new PbError('E_INPUT', 'describe the element, for example: the "Pay" Button');
    const db = await openIndex(ctx);
    try {
      const cond: string[] = [];
      const p: unknown[] = [];
      if (name) cond.push('t.name = ?') && p.push(name);
      if (cat) cond.push('t.cat = ?') && p.push(cat);
      const steps = db
        .prepare(
          `SELECT t.run, t.sid, t.word, s.title, s.ok, r.start_ms FROM targets t JOIN runs r ON r.id = t.run
           LEFT JOIN steps s ON s.run = t.run AND s.idx = t.idx WHERE ${cond.join(' AND ')} ORDER BY r.start_ms DESC`,
        )
        .all(...p);
      const runIds = [...new Set(steps.map((s) => String(s.run)))].slice(0, Math.max(0, i.max));
      const like = name ? `%${likeEsc(name)}%` : undefined;
      const inRuns = `(${runIds.map(() => '?').join(',') || 'NULL'})`;
      const runs = db
        .prepare(`SELECT id, title, status, start_ms FROM runs WHERE id IN ${inRuns} ORDER BY start_ms DESC`)
        .all(...runIds)
        .map((r) => ({ id: r.id, title: r.title, status: r.status, at: iso(r.start_ms) }));
      const logs = like
        ? db
            .prepare(`SELECT run, msg FROM logs WHERE run IN ${inRuns} AND lower(msg) LIKE ? ESCAPE '\\'`)
            .all(...runIds, like)
        : [];
      const errors = like
        ? db
            .prepare(`SELECT run, msg FROM errors WHERE run IN ${inRuns} AND lower(msg) LIKE ? ESCAPE '\\'`)
            .all(...runIds, like)
        : [];
      const shots = db
        .prepare(
          `SELECT run, file FROM attachments WHERE run IN ${inRuns} AND type LIKE 'image/%' AND file IS NOT NULL`,
        )
        .all(...runIds);
      return {
        runs,
        steps: steps
          .filter((s) => runIds.includes(String(s.run)))
          .map((s) => ({ run: s.run, step: s.sid ?? s.title, word: s.word, ok: s.ok === 1 })),
        logs,
        errors: errors.map((e) => ({ run: e.run, msg: String(e.msg).split('\n')[0] })),
        screenshots: shots,
      };
    } finally {
      db.close();
    }
  },
});

/** Failure text with numbers and ids blurred, so the same failure matches across runs. */
export function failureKey(msg: string): string {
  return msg
    .split('\n')[0]
    .toLowerCase()
    .replace(/\b[0-9a-f]{8,}\b/g, '#')
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

/** Group runs whose time ranges overlap (a sweep over start times). */
export function overlapGroups<T extends { start: number; end: number }>(runs: T[]): T[][] {
  const sorted = [...runs].sort((a, b) => a.start - b.start);
  const groups: T[][] = [];
  let cur: T[] = [];
  let end = Number.NEGATIVE_INFINITY;
  for (const r of sorted) {
    if (cur.length && r.start >= end) {
      groups.push(cur);
      cur = [];
      end = Number.NEGATIVE_INFINITY;
    }
    cur.push(r);
    end = Math.max(end, r.end);
  }
  if (cur.length) groups.push(cur);
  return groups;
}

export const overlapOp = defineOp({
  name: 'overlap',
  group: 'page',
  summary:
    'Runs that overlapped in time and share failure text (2 or more runs): the quickest way to spot environment-caused failures',
  tags: READ,
  params: {
    launch: { type: 'string', desc: 'only this launch (id or its start)' },
    max: { type: 'number', default: 10, desc: 'groups to return' },
  },
  async run(i: { launch?: string; max: number }, ctx) {
    const db = await openIndex(ctx);
    try {
      const runs = db
        .prepare(
          `SELECT id, start_ms, ms, status FROM runs ${i.launch ? "WHERE launch LIKE ? ESCAPE '\\'" : ''} ORDER BY start_ms`,
        )
        .all(...(i.launch ? [`${likeEsc(i.launch)}%`] : []))
        .map((r) => ({
          id: String(r.id),
          start: Number(r.start_ms),
          end: Number(r.start_ms) + Number(r.ms),
          failed: r.status !== 'passed' && r.status !== 'skipped',
        }));
      const errs = db.prepare('SELECT run, msg FROM errors').all();
      const byRun = new Map<string, Set<string>>();
      for (const e of errs) {
        const k = failureKey(String(e.msg));
        if (!byRun.has(String(e.run))) byRun.set(String(e.run), new Set());
        byRun.get(String(e.run))!.add(k);
      }
      const out = [];
      for (const g of overlapGroups(runs).reverse()) {
        if (g.length < 2) continue;
        const counts = new Map<string, string[]>();
        for (const r of g)
          for (const k of byRun.get(r.id) ?? []) counts.set(k, [...(counts.get(k) ?? []), r.id]);
        const shared = [...counts]
          .filter(([, ids]) => ids.length >= 2)
          .map(([text, ids]) => ({ text, runs: ids }));
        if (!shared.length) continue;
        out.push({
          from: iso(g[0].start),
          to: iso(Math.max(...g.map((r) => r.end))),
          runs: g.length,
          failed: g.filter((r) => r.failed).length,
          shared,
        });
        if (out.length >= i.max) break;
      }
      return out;
    } finally {
      db.close();
    }
  },
});

export const stepsOp = defineOp({
  name: 'dashboard.steps',
  group: 'dashboard',
  summary:
    'Steps by kind, tag or name (the declaring steps themselves; --inside lists the steps nested in them)',
  tags: READ,
  params: {
    kind: { type: 'string' },
    tag: { type: 'string' },
    name: { type: 'string' },
    inside: { type: 'boolean', desc: 'list the steps inside the matching steps instead' },
    max: { type: 'number', default: 50 },
  },
  async run(i: { kind?: string; tag?: string; name?: string; inside?: boolean; max: number }, ctx) {
    const db = await openIndex(ctx);
    try {
      const where: string[] = [];
      const p: unknown[] = [];
      if (i.kind) where.push('m.kind = ?') && p.push(i.kind);
      if (i.tag) where.push("m.tags LIKE ? ESCAPE '\\'") && p.push(`%"${likeEsc(i.tag)}"%`);
      if (i.name) where.push('m.name = ?') && p.push(i.name);
      const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const marks = db
        .prepare(`SELECT m.run, m.idx, m.step, m.title, m.name, m.kind, m.tags FROM stepmeta m ${w} LIMIT ?`)
        .all(...p, Math.max(0, i.max)) as {
        run: string;
        idx: number | null;
        step: string;
        title: string;
        name: string;
        kind: string;
        tags: string;
      }[];
      if (!i.inside)
        return marks.map(({ idx, ...m }) => ({ ...m, tags: JSON.parse(m.tags || '[]') as string[] }));
      const out: unknown[] = [];
      for (const m of marks) {
        const rows = db
          .prepare(
            `WITH RECURSIVE inside(i) AS (SELECT ?2 UNION SELECT s.idx FROM steps s JOIN inside ON s.run = ?1 AND s.up = i)
             SELECT run, path, title, ok, err FROM steps WHERE run = ?1 AND idx IN inside AND idx <> ?2 ORDER BY idx`,
          )
          .all(m.run, m.idx);
        out.push(...rows);
      }
      return out.slice(0, i.max);
    } finally {
      db.close();
    }
  },
});
