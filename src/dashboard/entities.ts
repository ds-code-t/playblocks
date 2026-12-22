// The questions about business entities, and their answers: the one place they are asked of an index.
// An entity is what a test worked with (account=ACC-1, order=77), recorded by its steps: which runs
// used it and how they ended, where in them, which entities appeared with it, the service calls around
// it and the errors of those runs. The operation `entities` asks them in Node and the dashboard's page
// in the browser (`src/views/lib.ts` serves this file), so it uses nothing of Node and imports nothing.
//
// Whoever asks gives `ask`, one question of the index. A page may have several indexes loaded, whose
// rows come one index after the other, each row with its index (`_src`): what is counted here is
// counted by the run, so a run that is in two of them counts once.

type Cell = string | number | null;
type Row = Record<string, any>;

/** One question of the index: SQL and its values, and the rows it gives. */
export type Ask = (sql: string, args?: Cell[]) => Row[];

/** An entity as it is written: `kind=id`, or an id alone, of any kind. */
interface EntityName {
  kind?: string;
  id: string;
}

export function entityOf(text: string): EntityName {
  const at = text.indexOf('=');
  return at < 0 ? { id: text } : { kind: text.slice(0, at), id: text.slice(at + 1) };
}

/** One use of an entity: where in a run, what for, and how the run ended. */
interface EntityUse {
  run: string;
  kind: string;
  id: string;
  /** read, write, mention, created, reused, modified or closed. */
  use: string;
  /** The step it was recorded in, by its path; empty outside every step. */
  step: string;
  /** When, and how long after its run started (ms). */
  at: number;
  t: number;
  title: string;
  status: string;
  ok: boolean;
  /** The index it is from, where a page has several. */
  src?: string;
}

/** The condition that a row of `entities` is of one entity, and its values. */
const isOne = ({ kind, id }: EntityName): { sql: string; args: Cell[] } =>
  kind === undefined
    ? { sql: 'entity_id = ?', args: [id] }
    : { sql: 'kind = ? AND entity_id = ?', args: [kind, id] };

const marks = (list: readonly unknown[]) => list.map(() => '?').join(', ');

/** Rows of runs, each run's from the first index that has it. */
function once(rows: Row[]): Row[] {
  const from = new Map<string, unknown>();
  for (const r of rows) if (!from.has(r.run)) from.set(r.run, r._src);
  return rows.filter((r) => from.get(r.run) === r._src);
}

/** A list's groups by a key, in the order they are first met. */
function groups<T>(list: readonly T[], key: (x: T) => string): T[][] {
  const by = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    const g = by.get(k);
    if (g) g.push(x);
    else by.set(k, [x]);
  }
  return [...by.values()];
}

/** How many different runs the rows are of, of those that failed when asked. */
const runsIn = (rows: readonly Row[], failed = false): number =>
  new Set(rows.filter((r) => !failed || !r.ok).map((r) => r.run)).size;
const latest = (rows: readonly Row[]): string =>
  rows.reduce((last, r) => (r.startedAt > last ? r.startedAt : last), '');

/** Every use of an entity, in the order it happened: a run's, or one entity's in every run. */
export function entityUses(ask: Ask, of: { run: string } | EntityName): EntityUse[] {
  const which = 'run' in of ? { sql: 'run = ?', args: [of.run] } : isOne(of);
  const rows = ask(
    `SELECT e.run, e.kind, e.entity_id AS id, e.use, e.step, e.at, e.at - r.start_ms AS t, r.title, r.status, r.ok
       FROM (SELECT * FROM entities WHERE ${which.sql}) e JOIN runs r ON r.id = e.run`,
    which.args,
  );
  return once(rows)
    .map((r) => ({
      run: r.run,
      kind: r.kind,
      id: r.id,
      use: r.use,
      step: r.step ?? '',
      at: r.at,
      t: Math.max(0, r.t),
      title: r.title,
      status: r.status,
      ok: !!r.ok,
      ...(r._src === undefined ? {} : { src: r._src }),
    }))
    .sort((a, b) => a.at - b.at);
}

/** Every entity, the most often failing first: runs that used it, failed runs, tests, last seen. */
export function entityList(ask: Ask, { kind, max = 100 }: { kind?: string; max?: number } = {}): Row[] {
  const rows = ask(
    `SELECT e.kind, e.entity_id AS id, e.run, e.use, r.ok, r.title, r.started_at AS startedAt
       FROM entities e JOIN runs r ON r.id = e.run
      WHERE (? IS NULL OR e.kind = ?)`,
    [kind ?? null, kind ?? null],
  );
  return groups(rows, (r) => `${r.kind}=${r.id}`)
    .map((g) => ({
      kind: g[0].kind as string,
      id: g[0].id as string,
      runs: runsIn(g),
      failed: runsIn(g, true),
      tests: new Set(g.map((r) => r.title)).size,
      lastSeen: latest(g),
      uses: [...new Set(g.map((r) => r.use))].sort().join(','),
    }))
    .sort(
      (a, b) =>
        b.failed - a.failed ||
        b.runs - a.runs ||
        a.kind.localeCompare(b.kind) ||
        a.id.localeCompare(b.id, undefined, { numeric: true }),
    )
    .slice(0, max);
}

/**
 * One entity and what is linked to it, or undefined when no run used it. Its runs are the latest 50,
 * everything else the most often met; the counts are of every run.
 */
export function entityLinks(ask: Ask, of: EntityName): Row | undefined {
  const one = isOne(of);
  const used = `SELECT run FROM entities WHERE ${one.sql}`;
  const uses = entityUses(ask, of);
  if (!uses.length) return undefined;
  const runs = once(
    ask(
      `SELECT id AS run, title, file, status, ok, started_at AS startedAt, start_ms, launch
         FROM runs WHERE id IN (${used}) ORDER BY start_ms DESC`,
      one.args,
    ),
  ).sort((a, b) => b.start_ms - a.start_ms);
  const tests = groups(runs, (r) => `${r.title}\n${r.file}`)
    .map((g) => ({
      title: g[0].title,
      file: g[0].file,
      runs: g.length,
      failed: runsIn(g, true),
      lastSeen: latest(g),
    }))
    .sort((a, b) => b.failed - a.failed || b.runs - a.runs);
  const steps = groups(uses, (u) => `${u.step}\n${u.use}`)
    .map((g) => ({ step: g[0].step, use: g[0].use, times: g.length }))
    .sort((a, b) => b.times - a.times)
    .slice(0, 20);
  // Its links: the other entities of the same runs, the most shared first.
  const linked = groups(
    ask(
      `SELECT DISTINCT kind, entity_id AS id, run FROM entities WHERE run IN (${used}) AND NOT (${one.sql})`,
      [...one.args, ...one.args],
    ),
    (r) => `${r.kind}=${r.id}`,
  )
    .map((g) => ({ kind: g[0].kind, id: g[0].id, together: runsIn(g) }))
    .sort((a, b) => b.together - a.together)
    .slice(0, 20);
  const calls = groups(
    once(
      ask(
        `SELECT run, name, protocol, count(*) AS calls,
                sum(CASE WHEN status >= 400 OR status = 0 THEN 1 ELSE 0 END) AS failed
           FROM calls WHERE run IN (${used}) GROUP BY run, name, protocol`,
        one.args,
      ),
    ),
    (r) => `${r.name}\n${r.protocol}`,
  )
    .map((g) => ({
      name: g[0].name,
      protocol: g[0].protocol,
      calls: g.reduce((n, r) => n + r.calls, 0),
      failed: g.reduce((n, r) => n + r.failed, 0),
    }))
    .sort((a, b) => b.calls - a.calls)
    .slice(0, 20);
  const errors = groups(
    once(ask(`SELECT run, scope, msg FROM errors WHERE run IN (${used})`, one.args)).map((r) => ({
      scope: r.scope,
      msg: String(r.msg ?? '')
        .split('\n')[0]
        .slice(0, 200),
    })),
    (r) => `${r.scope}\n${r.msg}`,
  )
    .map((g) => ({ ...g[0], times: g.length }))
    .sort((a, b) => b.times - a.times)
    .slice(0, 10);
  const kinds = [...new Set(uses.map((u) => u.kind))];
  const failed = runsIn(runs, true);
  const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
  return {
    entity: `${kinds.length === 1 ? `${kinds[0]}=` : ''}${of.id}`,
    kinds,
    summary: `${many(runs.length, 'run')} of ${many(tests.length, 'test')} used it; ${failed} failed`,
    tests,
    runs: runs
      .slice(0, 50)
      .map((r) => ({ id: r.run, title: r.title, status: r.status, at: r.startedAt, launch: r.launch })),
    steps,
    linked,
    calls,
    errors,
  };
}

/** How many uses of entities each of these runs has, by the run. */
export function entityCounts(ask: Ask, runs: readonly string[]): Map<string, number> {
  const rows = ask(`SELECT run, count(*) AS n FROM entities WHERE run IN (${marks(runs)}) GROUP BY run`, [
    ...runs,
  ]);
  return new Map(once(rows).map((r) => [r.run, r.n]));
}

/** The uses of entities in these runs up to a time, as marks on a timeline; the latest `max` first, when given. */
export function entityMarks(ask: Ask, runs: readonly string[], until: number, max?: number): Row[] {
  return ask(
    `SELECT run, at, kind || '=' || entity_id AS label FROM entities WHERE run IN (${marks(runs)}) AND at <= ?
      ${max === undefined ? '' : 'ORDER BY at DESC LIMIT ?'}`,
    [...runs, until, ...(max === undefined ? [] : [max])],
  );
}

/** The other runs that used an entity this run used, each with the first such entity. */
export function runsSharing(ask: Ask, run: string): Map<string, string> {
  const names = groups(entityUses(ask, { run }), (u) => `${u.kind}=${u.id}`).map((g) => g[0]);
  const out = new Map<string, string>();
  if (!names.length) return out;
  const rows = ask(
    `SELECT DISTINCT run, kind || '=' || entity_id AS label FROM entities
      WHERE (kind, entity_id) IN (VALUES ${names.map(() => '(?, ?)').join(', ')}) AND run != ?`,
    [...names.flatMap((n) => [n.kind, n.id]), run],
  );
  for (const r of rows) if (!out.has(r.run)) out.set(r.run, r.label);
  return out;
}
