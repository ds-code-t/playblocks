// Questions agents ask of run history, answered from the index (kept up to date first):
// dashboard.query (lean run list), xref (everything that touched an element), and overlap
// (runs that ran at the same time and failed the same way).
import { join } from 'node:path';
import { parseDescription } from '../describe/index.ts';
import { resultsDir } from '../record-tools/index.ts';
import { defineOp, type OpContext, PbError } from '../registry/index.ts';

/** Make text literal inside a LIKE pattern (used with ESCAPE '\\'). */
const likeEsc = (s: string) => s.replace(/[\\%_]/g, '\\$&');
import { updateIndex } from './indexer.ts';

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

/** Keys of the one-line search (`status:failed tag:@smoke entity:account=ACC-1 since:2d "free text"`). */
export const SEARCH_KEYS = [
  'status',
  'title',
  'test',
  'entity',
  'tag',
  'kind',
  'steptag',
  'error',
  'launch',
  'since',
  'commit',
] as const;

/**
 * Read a one-line search into filters (Phase 64 polish): `key:value` pairs (quotes allowed:
 * `error:"card declined"`), `-key:value` is not, and any other words search the title. The same
 * syntax in the dashboard's search box and in `dashboard query --q`.
 */
export function parseSearch(q: string): {
  filters: Record<string, string>;
  not: Record<string, string>;
  text: string;
} {
  const filters: Record<string, string> = {};
  const not: Record<string, string> = {};
  const words: string[] = [];
  for (const m of q.matchAll(/(-?)([a-z]+):("([^"]*)"|\S+)|"([^"]*)"|(\S+)/gi)) {
    if (m[2] && (SEARCH_KEYS as readonly string[]).includes(m[2].toLowerCase())) {
      const k = m[2].toLowerCase() === 'test' ? 'title' : m[2].toLowerCase();
      (m[1] ? not : filters)[k] = m[4] ?? m[3];
    } else words.push(m[5] ?? m[0]);
  }
  if (words.length) filters.title = [filters.title, words.join(' ')].filter(Boolean).join(' ');
  return { filters, not, text: words.join(' ') };
}

/** A time span ("2d", "6h", "30m", "1w") as ms. */
function spanMs(s: string): number {
  const m = /^(\d+(?:\.\d+)?)\s*([mhdw])$/i.exec(s.trim());
  if (!m) throw new PbError('E_INPUT', `"${s}" is not a time span`, { fix: 'use 30m, 6h, 2d or 1w' });
  return Number(m[1]) * { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[m[2].toLowerCase() as 'm'];
}

export const queryOp = defineOp({
  name: 'dashboard.query',
  summary:
    "Runs from the index, newest first, with the total count (filters: status, title, entity, tag, error, launch; or one line: --q 'status:failed tag:@smoke entity:account=ACC-1 since:2d -error:timeout checkout')",
  tags: READ,
  params: {
    q: {
      type: 'string',
      pos: 0,
      desc: 'one-line search: key:value (status, test, entity, tag, kind, steptag, error, launch, since, commit), -key:value for not, other words in the title',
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
    const db = await openIndex(ctx);
    try {
      const where: string[] = [];
      const p: unknown[] = [];
      const neg: string[] = [];
      if (i.q) {
        const s = parseSearch(i.q);
        const f = s.filters as Record<string, string>;
        i = {
          ...i,
          ...(f.status ? { status: f.status } : {}),
          ...(f.title ? { title: f.title } : {}),
          ...(f.entity ? { entity: f.entity } : {}),
          ...(f.tag ? { tag: f.tag } : {}),
          ...(f.kind ? { kind: f.kind } : {}),
          ...(f.steptag ? { stepTag: f.steptag } : {}),
          ...(f.error ? { error: f.error } : {}),
          ...(f.launch ? { launch: f.launch } : {}),
          ...(f.since ? { since: f.since } : {}),
          ...(f.commit ? { commit: f.commit } : {}),
        };
        for (const [k, v] of Object.entries(s.not)) {
          if (k === 'status') neg.push('r.status != ?') && p.push(v);
          else if (k === 'title') neg.push("r.title NOT LIKE ? ESCAPE '\\'") && p.push(`%${likeEsc(v)}%`);
          else if (k === 'tag') neg.push('r.id NOT IN (SELECT run FROM tags WHERE tag = ?)') && p.push(v);
          else if (k === 'error')
            neg.push("r.id NOT IN (SELECT run FROM errors WHERE msg LIKE ? ESCAPE '\\')") &&
              p.push(`%${likeEsc(v)}%`);
          else if (k === 'entity')
            neg.push('r.id NOT IN (SELECT run FROM entities WHERE entity_id = ?)') &&
              p.push(v.split('=').at(-1));
          else
            throw new PbError('E_INPUT', `-${k}: is not supported`, {
              fix: 'use -status, -test, -tag, -error or -entity',
            });
        }
      }
      if (i.since) where.push('r.start_ms >= ?') && p.push(Date.now() - spanMs(i.since));
      if (i.commit)
        where.push("r.launch IN (SELECT id FROM launches WHERE commit_sha LIKE ? ESCAPE '\\')") &&
          p.push(`${likeEsc(i.commit)}%`);
      if (i.status) where.push('r.status = ?') && p.push(i.status);
      if (i.title) where.push("r.title LIKE ? ESCAPE '\\'") && p.push(`%${likeEsc(i.title)}%`);
      if (i.launch) where.push("r.launch LIKE ? ESCAPE '\\'") && p.push(`${likeEsc(i.launch)}%`);
      if (i.tag) where.push('r.id IN (SELECT run FROM tags WHERE tag = ?)') && p.push(i.tag);
      if (i.kind) where.push('r.id IN (SELECT run FROM stepmeta WHERE kind = ?)') && p.push(i.kind);
      if (i.stepTag)
        where.push("r.id IN (SELECT run FROM stepmeta WHERE tags LIKE ? ESCAPE '\\')") &&
          p.push(`%"${likeEsc(i.stepTag)}"%`);
      if (i.error)
        where.push("r.id IN (SELECT run FROM errors WHERE msg LIKE ? ESCAPE '\\')") &&
          p.push(`%${likeEsc(i.error)}%`);
      if (i.entity) {
        const [kind, id] = i.entity.includes('=') ? i.entity.split('=', 2) : [undefined, i.entity];
        where.push(`r.id IN (SELECT run FROM entities WHERE entity_id = ?${kind ? ' AND kind = ?' : ''})`);
        p.push(id, ...(kind ? [kind] : []));
      }
      // The negated parts' values were pushed first: keep the order the SQL reads them in.
      const all = [...neg, ...where];
      const w = all.length ? `WHERE ${all.join(' AND ')}` : '';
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
    const d = parseDescription(q);
    if (d.text !== undefined || d.category)
      return { cat: d.category?.toLowerCase(), name: d.text?.toLowerCase() };
  } catch {}
  return { name: q.replace(/^#/, '').toLowerCase() };
}

export const xrefOp = defineOp({
  name: 'xref',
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
          `SELECT t.run, t.sid, t.verb, t.target, s.title, s.ok, r.start_ms FROM targets t JOIN runs r ON r.id = t.run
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
          .map((s) => ({ run: s.run, step: s.sid ?? s.title, verb: s.verb, ok: s.ok === 1 })),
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
        .prepare(`SELECT m.run, m.step, m.title, m.name, m.kind, m.tags FROM stepmeta m ${w} LIMIT ?`)
        .all(...p, Math.max(0, i.max)) as {
        run: string;
        step: string;
        title: string;
        name: string;
        kind: string;
        tags: string;
      }[];
      if (!i.inside) return marks.map((m) => ({ ...m, tags: JSON.parse(m.tags || '[]') as string[] }));
      // Steps nested inside a matching step: their path starts with its path.
      const out: unknown[] = [];
      for (const m of marks) {
        const rows = db
          .prepare(
            "SELECT run, path, title, ok, err FROM steps WHERE run = ? AND path LIKE ? ESCAPE '\\' ORDER BY idx",
          )
          .all(m.run, `${likeEsc(m.step)} > %`);
        out.push(...rows);
      }
      return out.slice(0, i.max);
    } finally {
      db.close();
    }
  },
});
