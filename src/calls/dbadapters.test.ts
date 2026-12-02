import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { call, closePools, placeholders, protocolOf, setDriverLoader } from './index.ts';

after(() => setDriverLoader(undefined));

test('placeholders are rewritten outside quotes, and database URLs pick their adapter', () => {
  assert.equal(
    placeholders("SELECT * FROM t WHERE a = ? AND b = '?' AND c = ?", (n) => `$${n}`),
    "SELECT * FROM t WHERE a = $1 AND b = '?' AND c = $2",
  );
  assert.equal(
    placeholders('a = ? or b = ?', (n) => `@p${n}`),
    'a = @p1 or b = @p2',
  );
  assert.equal(protocolOf({ endpoint: 'postgresql://u@h/db', sql: 'select 1' }), 'postgres');
  assert.equal(protocolOf({ endpoint: 'mysql://u@h/db', sql: 'select 1' }), 'mysql');
  assert.equal(protocolOf({ endpoint: 'sqlserver://h', sql: 'select 1' }), 'mssql');
  assert.equal(protocolOf({ endpoint: 'oracle://u:p@h:1521/svc', sql: 'select 1' }), 'oracle');
  assert.equal(protocolOf({ endpoint: 'mongodb+srv://h' }), 'mongodb');
  assert.equal(protocolOf({ endpoint: 'shop.db', sql: 'select 1' }), 'sqlite');
});

test('each database adapter sends bound parameters in its driver style (fake drivers)', async () => {
  const seen: Record<string, unknown[]> = {};
  setDriverLoader(async (name) => {
    if (name === 'pg')
      return {
        Pool: class {
          query(sql: string, params: unknown[]) {
            seen.pg = [sql, params];
            return Promise.resolve({ rows: [{ id: 1 }], rowCount: 1 });
          }
          end() {}
        },
      };
    if (name === 'mysql2/promise')
      return {
        createPool: () => ({
          query: (sql: string, params: unknown[]) => {
            seen.mysql = [sql, params];
            return Promise.resolve([{ affectedRows: 2 }, null]);
          },
          end() {},
        }),
      };
    if (name === 'mssql')
      return {
        ConnectionPool: class {
          connect() {
            return Promise.resolve(this);
          }
          request() {
            const inputs: unknown[] = [];
            const r = {
              input: (n: string, v: unknown) => {
                inputs.push([n, v]);
                return r;
              },
              query: (sql: string) => {
                seen.mssql = [sql, inputs];
                return Promise.resolve({ recordset: [{ n: 1 }], rowsAffected: [1] });
              },
            };
            return r;
          }
          close() {}
        },
      };
    if (name === 'oracledb')
      return {
        OUT_FORMAT_OBJECT: 4002,
        createPool: (cfg: unknown) =>
          Promise.resolve({
            getConnection: () =>
              Promise.resolve({
                execute: (sql: string, params: unknown[]) => {
                  seen.oracle = [sql, params, cfg];
                  return Promise.resolve({ rows: [{ X: 1 }] });
                },
                close: () => Promise.resolve(),
              }),
            close: () => Promise.resolve(),
          }),
      };
    if (name === 'mongodb')
      return {
        MongoClient: class {
          connect() {
            return Promise.resolve(this);
          }
          db() {
            return {
              collection: () => ({
                find: (f: unknown) => {
                  seen.mongo = ['find', f];
                  return {
                    toArray: () => Promise.resolve([{ _id: 1, sku: 'A' }]),
                    limit: () => ({ toArray: () => Promise.resolve([]) }),
                  };
                },
              }),
            };
          }
          close() {}
        },
      };
    throw new Error('no such module');
  });
  const pg = await call({
    endpoint: 'postgres://u@h/db',
    sql: 'SELECT * FROM orders WHERE id = ? AND s = ?',
    params: [7, 'x'],
  });
  assert.deepEqual([pg.rowCount, seen.pg], [1, ['SELECT * FROM orders WHERE id = $1 AND s = $2', [7, 'x']]]);
  const my = await call({ endpoint: 'mysql://u@h/db', sql: 'UPDATE t SET a = ?', params: [1] });
  assert.deepEqual([my.rowCount, seen.mysql], [2, ['UPDATE t SET a = ?', [1]]]);
  const ms = await call({ endpoint: 'sqlserver://h', sql: 'SELECT ? AS n', params: [1] });
  assert.deepEqual([ms.rowCount, seen.mssql], [1, ['SELECT @p1 AS n', [['p1', 1]]]]);
  const ora = await call({
    endpoint: 'oracle://scott:tiger@db:1521/XE',
    sql: 'SELECT ? FROM dual',
    params: [1],
  });
  assert.deepEqual(ora.rows, [{ X: 1 }]);
  assert.deepEqual(seen.oracle, [
    'SELECT :1 FROM dual',
    [1],
    { user: 'scott', password: 'tiger', connectString: 'db:1521/XE' },
  ]);
  const mg = await call({
    endpoint: 'mongodb://h',
    body: { collection: 'orders', op: 'find', filter: { sku: 'A' } },
  });
  assert.deepEqual([mg.rows, seen.mongo], [[{ _id: 1, sku: 'A' }], ['find', { sku: 'A' }]]);
  await closePools();
  // A missing driver says which package to install.
  setDriverLoader(async () => {
    throw new Error('missing');
  });
  const none = await call({ endpoint: 'postgres://u@h/db2', sql: 'select 1' });
  assert.match(none.error!, /need the "pg" package/);
});
