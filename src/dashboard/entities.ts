// Business entities and everything linked to them (Phase 64 polish: "how linked the business
// entities and the tests are"). An entity is what a test worked with (account=ACC-1, order=77),
// recorded by its steps. From the index: every entity with how often runs that used it failed; and
// for one entity, the tests and runs that used it, the steps that read or wrote it, the entities that
// appeared with it (its links), the service calls around it, and the errors of the failed runs.
// The dashboard's Entities page asks the same questions of the same index in the browser.
import { defineOp, PbError } from '../registry/index.ts';
import { openIndex } from './query.ts';

type Row = Record<string, unknown>;
type Db = { prepare(sql: string): { all(...p: unknown[]): Row[] } };

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

/** Every entity, the most often failing first: runs that used it, failed runs, tests, last seen. */
export function entityList(db: Db, kind?: string, max = 100): Row[] {
  return db
    .prepare(
      `SELECT e.kind AS kind, e.entity_id AS id, count(DISTINCT e.run) AS runs,
              count(DISTINCT CASE WHEN r.ok = 0 THEN e.run END) AS failed,
              count(DISTINCT r.title) AS tests, max(r.started_at) AS lastSeen,
              group_concat(DISTINCT e.use) AS uses
         FROM entities e JOIN runs r ON r.id = e.run
        WHERE (? IS NULL OR e.kind = ?)
        GROUP BY e.kind, e.entity_id
        ORDER BY failed DESC, runs DESC, e.kind, e.entity_id
        LIMIT ?`,
    )
    .all(kind ?? null, kind ?? null, max);
}

/** One entity and everything linked to it. */
export function entityLinks(db: Db, kind: string | undefined, id: string): Row {
  const where = kind ? 'kind = ? AND entity_id = ?' : 'entity_id = ?';
  const args = kind ? [kind, id] : [id];
  const runIds = `SELECT DISTINCT run FROM entities WHERE ${where}`;
  const kinds = db.prepare(`SELECT DISTINCT kind FROM entities WHERE ${where}`).all(...args);
  if (!kinds.length) throw new PbError('E_NOT_FOUND', `no run used ${kind ? `${kind}=` : ''}${id}`);
  const runs = db
    .prepare(
      `SELECT id, title, status, started_at AS at, launch FROM runs WHERE id IN (${runIds}) ORDER BY start_ms DESC LIMIT 50`,
    )
    .all(...args);
  const tests = db
    .prepare(
      `SELECT title, file, count(*) AS runs, sum(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS failed,
              max(started_at) AS lastSeen
         FROM runs WHERE id IN (${runIds}) GROUP BY title, file ORDER BY failed DESC, runs DESC`,
    )
    .all(...args);
  const steps = db
    .prepare(
      `SELECT coalesce(s.title, e.step) AS step, e.use AS use, count(*) AS times
         FROM entities e LEFT JOIN steps s ON s.run = e.run AND s.sid = e.step
        WHERE e.${where}
        GROUP BY 1, 2 ORDER BY times DESC LIMIT 20`,
    )
    .all(...args);
  // Its links: other entities in the same runs, the most shared first.
  const linked = db
    .prepare(
      `SELECT kind, entity_id AS id, count(DISTINCT run) AS together
         FROM entities WHERE run IN (${runIds}) AND NOT (${where})
        GROUP BY kind, entity_id ORDER BY together DESC LIMIT 20`,
    )
    .all(...args, ...args);
  const calls = db
    .prepare(
      `SELECT name, protocol, count(*) AS calls, sum(CASE WHEN status >= 400 OR status = 0 THEN 1 ELSE 0 END) AS failed
         FROM calls WHERE run IN (${runIds}) GROUP BY name, protocol ORDER BY calls DESC LIMIT 20`,
    )
    .all(...args);
  const errors = db
    .prepare(
      `SELECT scope, msg, count(*) AS times FROM errors WHERE run IN (${runIds})
        GROUP BY scope, msg ORDER BY times DESC LIMIT 10`,
    )
    .all(...args);
  const failed = runs.filter((r) => r.status !== 'passed' && r.status !== 'skipped').length;
  return {
    entity: `${kinds.length === 1 ? `${kinds[0].kind}=` : ''}${id}`,
    kinds: kinds.map((k) => k.kind),
    summary: `${runs.length} recent run${runs.length === 1 ? '' : 's'} of ${tests.length} test${tests.length === 1 ? '' : 's'} used it; ${failed} failed`,
    tests,
    runs,
    steps,
    linked,
    calls,
    errors: errors.map((e) => ({
      ...e,
      msg: String(e.msg ?? '')
        .split('\n')[0]
        .slice(0, 200),
    })),
  };
}

export const entitiesOp = defineOp({
  name: 'entities',
  summary:
    'Business entities the tests worked with (account=ACC-1), the most often failing first: runs, failed runs, tests, last seen; --of kind=id shows everything linked to one',
  tags: READ,
  params: {
    of: { type: 'string', pos: 0, desc: 'one entity: kind=id (or just the id)' },
    kind: { type: 'string', desc: 'only this kind' },
    max: { type: 'number', default: 100 },
  },
  async run(i: { of?: string; kind?: string; max: number }, ctx) {
    const db = await openIndex(ctx);
    try {
      if (i.of) {
        const [k, id] = i.of.includes('=') ? i.of.split(/=(.*)/s) : [undefined, i.of];
        return entityLinks(db, k, id);
      }
      return entityList(db, i.kind, i.max);
    } finally {
      (db as unknown as { close(): void }).close();
    }
  },
});
