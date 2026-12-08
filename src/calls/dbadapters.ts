// Database adapters for service calls: Postgres, MySQL/MariaDB, SQL Server, Oracle, and
// MongoDB. Each driver is an optional package the project installs itself; it is loaded only
// when a call uses that database. SQL keeps PlayBlocks' bound parameters ({{...}} becomes ?),
// rewritten into each driver's placeholder style.
import { PbError } from '../registry/index.ts';
import { registerAdapter } from './adapters.ts';
import type { Adapter, CallRequest } from './types.ts';

const READ_SQL = /^\s*(select|with|show|explain|values|describe|desc)\b/i;

type Loader = (name: string) => Promise<unknown>;
let load: Loader = (name) => import(name);

/** Replace how drivers are loaded (tests use fake drivers). */
export function setDriverLoader(fn: Loader | undefined): void {
  load = fn ?? ((name) => import(name));
}

async function driver<T>(name: string, db: string): Promise<T> {
  try {
    const m = (await load(name)) as { default?: T } & T;
    return (m.default ?? m) as T;
  } catch {
    throw new PbError('E_UNSUPPORTED', `${db} calls need the "${name}" package`, {
      possibleCause: `the package may not be installed in this project (npm install ${name})`,
    });
  }
}

/** Rewrite ? placeholders (outside quotes) into a driver's style: $1, @p1, :1. */
export function placeholders(sql: string, style: (n: number) => string): string {
  let n = 0;
  let out = '';
  let q: string | undefined;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (q) {
      out += c;
      if (c === q) q = undefined;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') q = c;
    out += c === '?' ? style(++n) : c;
  }
  return out;
}

const pools = new Map<string, { close(): Promise<void> | void }>();

/** Close every database connection pool that calls opened (for a teardown). */
export async function closePools(): Promise<void> {
  for (const p of pools.values()) await p.close();
  pools.clear();
}

async function pooled<T extends { close(): Promise<void> | void }>(
  key: string,
  open: () => Promise<T>,
): Promise<T> {
  let p = pools.get(key) as T | undefined;
  if (!p) {
    p = await open();
    pools.set(key, p);
  }
  return p;
}

const sqlEffect = (r: CallRequest) => (READ_SQL.test(r.sql ?? '') ? ('read' as const) : ('write' as const));
const fail = (e: unknown) => ({ error: (e as Error).message });
const need = (r: CallRequest) => {
  if (!r.endpoint) throw new PbError('E_INPUT', 'a database call needs an endpoint (a connection string)');
  return r.endpoint;
};

type PgPool = {
  query(
    sql: string,
    params: unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
  end(): Promise<void>;
};

export const postgresAdapter: Adapter = {
  protocol: 'postgres',
  effect: sqlEffect,
  async send(req) {
    try {
      const pg = await driver<{ Pool: new (o: { connectionString: string }) => PgPool }>('pg', 'Postgres');
      const url = need(req);
      const pool = await pooled(`pg:${url}`, async () => {
        const p = new pg.Pool({ connectionString: url });
        return Object.assign(p, { close: () => p.end() });
      });
      const r = await pool.query(
        placeholders(req.sql ?? '', (n) => `$${n}`),
        req.params ?? [],
      );
      return { rows: r.rows, rowCount: r.rowCount ?? r.rows.length };
    } catch (e) {
      return fail(e);
    }
  },
};

type MyPool = {
  query(sql: string, params: unknown[]): Promise<[unknown, unknown]>;
  end(): Promise<void>;
};

export const mysqlAdapter: Adapter = {
  protocol: 'mysql',
  effect: sqlEffect,
  async send(req) {
    try {
      const my = await driver<{ createPool(url: string): MyPool }>('mysql2/promise', 'MySQL');
      const url = need(req);
      const pool = await pooled(`mysql:${url}`, async () => {
        const p = my.createPool(url);
        return Object.assign(p, { close: () => p.end() });
      });
      const [res] = await pool.query(req.sql ?? '', req.params ?? []);
      if (Array.isArray(res)) return { rows: res.map((r) => ({ ...(r as object) })), rowCount: res.length };
      return { rows: [], rowCount: Number((res as { affectedRows?: number }).affectedRows ?? 0) };
    } catch (e) {
      return fail(e);
    }
  },
};

type MsRequest = {
  input(name: string, value: unknown): MsRequest;
  query(sql: string): Promise<{ recordset?: Record<string, unknown>[]; rowsAffected: number[] }>;
};
type MsPool = { connect(): Promise<MsPool>; request(): MsRequest; close(): Promise<void> };

export const mssqlAdapter: Adapter = {
  protocol: 'mssql',
  effect: sqlEffect,
  async send(req) {
    try {
      const ms = await driver<{ ConnectionPool: new (cs: string) => MsPool }>('mssql', 'SQL Server');
      const url = need(req);
      const pool = await pooled(`mssql:${url}`, () => new ms.ConnectionPool(url).connect());
      const r = pool.request();
      (req.params ?? []).forEach((v, i) => {
        r.input(`p${i + 1}`, v);
      });
      const res = await r.query(placeholders(req.sql ?? '', (n) => `@p${n}`));
      const rows = res.recordset ?? [];
      return { rows, rowCount: res.recordset ? rows.length : res.rowsAffected.reduce((a, b) => a + b, 0) };
    } catch (e) {
      return fail(e);
    }
  },
};

type OraConn = {
  execute(
    sql: string,
    params: unknown[],
    o: { outFormat: number; autoCommit: boolean },
  ): Promise<{ rows?: Record<string, unknown>[]; rowsAffected?: number }>;
  close(): Promise<void>;
};
type OraPool = { getConnection(): Promise<OraConn>; close(drain?: number): Promise<void> };

/** oracle://user:password@host:port/service */
function oracleConfig(endpoint: string): { user: string; password: string; connectString: string } {
  const u = new URL(endpoint);
  return {
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    connectString: `${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`,
  };
}

export const oracleAdapter: Adapter = {
  protocol: 'oracle',
  effect: sqlEffect,
  async send(req) {
    try {
      const ora = await driver<{ createPool(o: object): Promise<OraPool>; OUT_FORMAT_OBJECT: number }>(
        'oracledb',
        'Oracle',
      );
      const url = need(req);
      const pool = await pooled(`oracle:${url}`, async () => {
        const p = await ora.createPool(oracleConfig(url));
        const close = p.close.bind(p);
        // Close at once, without waiting for connections to drain.
        return Object.assign(p, { close: () => close(0) });
      });
      const conn = await pool.getConnection();
      try {
        const r = await conn.execute(
          placeholders(req.sql ?? '', (n) => `:${n}`),
          req.params ?? [],
          {
            outFormat: ora.OUT_FORMAT_OBJECT,
            autoCommit: true,
          },
        );
        return r.rows
          ? { rows: r.rows, rowCount: r.rows.length }
          : { rows: [], rowCount: r.rowsAffected ?? 0 };
      } finally {
        await conn.close();
      }
    } catch (e) {
      return fail(e);
    }
  },
};

/** A MongoDB call: endpoint is the URL; body says what to do. */
export interface MongoBody {
  db?: string;
  collection: string;
  op:
    | 'find'
    | 'findOne'
    | 'count'
    | 'aggregate'
    | 'insertOne'
    | 'insertMany'
    | 'updateOne'
    | 'updateMany'
    | 'deleteOne'
    | 'deleteMany';
  filter?: Record<string, unknown>;
  doc?: Record<string, unknown> | Record<string, unknown>[];
  update?: Record<string, unknown>;
  pipeline?: Record<string, unknown>[];
  limit?: number;
}

type MongoColl = Record<string, (...a: unknown[]) => unknown>;
type MongoClient = {
  connect(): Promise<MongoClient>;
  db(name?: string): { collection(n: string): MongoColl };
  close(): Promise<void>;
};
const MONGO_READ = new Set(['find', 'findOne', 'count', 'aggregate']);

export const mongoAdapter: Adapter = {
  protocol: 'mongodb',
  effect: (r) => (MONGO_READ.has((r.body as MongoBody | undefined)?.op ?? '') ? 'read' : 'write'),
  async send(req) {
    try {
      const m = await driver<{ MongoClient: new (url: string) => MongoClient }>('mongodb', 'MongoDB');
      const url = need(req);
      const b = req.body as MongoBody | undefined;
      if (!b?.collection || !b.op)
        throw new PbError('E_INPUT', 'a MongoDB call needs body.collection and body.op');
      const client = await pooled(`mongo:${url}`, () => new m.MongoClient(url).connect());
      const c = client.db(b.db).collection(b.collection);
      switch (b.op) {
        case 'find': {
          const cur = c.find(b.filter ?? {}) as {
            limit(n: number): { toArray(): Promise<object[]> };
            toArray(): Promise<object[]>;
          };
          const rows = await (b.limit ? cur.limit(b.limit) : cur).toArray();
          return { rows: rows.map((r) => ({ ...r })), rowCount: rows.length };
        }
        case 'findOne': {
          const r = (await c.findOne(b.filter ?? {})) as object | null;
          return { rows: r ? [{ ...r }] : [], rowCount: r ? 1 : 0 };
        }
        case 'count': {
          const n = (await c.countDocuments(b.filter ?? {})) as number;
          return { rows: [{ count: n }], rowCount: 1 };
        }
        case 'aggregate': {
          const rows = await (c.aggregate(b.pipeline ?? []) as { toArray(): Promise<object[]> }).toArray();
          return { rows: rows.map((r) => ({ ...r })), rowCount: rows.length };
        }
        case 'insertOne':
        case 'insertMany': {
          const r = (await c[b.op](b.doc)) as { insertedCount?: number; insertedId?: unknown };
          return { rows: [], rowCount: r.insertedCount ?? 1 };
        }
        default: {
          const r = (await c[b.op](b.filter ?? {}, ...(b.update ? [b.update] : []))) as {
            modifiedCount?: number;
            deletedCount?: number;
          };
          return { rows: [], rowCount: r.modifiedCount ?? r.deletedCount ?? 0 };
        }
      }
    } catch (e) {
      return fail(e);
    }
  },
};

for (const a of [postgresAdapter, mysqlAdapter, mssqlAdapter, oracleAdapter, mongoAdapter])
  registerAdapter(a);
