// Real databases, when their URLs are given: PLAYBLOCKS_TEST_PG (postgres://...) and
// PLAYBLOCKS_TEST_MYSQL (mysql://...). CI starts both as service containers.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { call, closePools } from './index.ts';

after(() => closePools());

for (const [name, url, create] of [
  [
    'Postgres',
    process.env.PLAYBLOCKS_TEST_PG,
    'CREATE TABLE IF NOT EXISTS pb_orders (id INT PRIMARY KEY, sku TEXT)',
  ],
  [
    'MySQL',
    process.env.PLAYBLOCKS_TEST_MYSQL,
    'CREATE TABLE IF NOT EXISTS pb_orders (id INT PRIMARY KEY, sku VARCHAR(20))',
  ],
] as const) {
  test(`${name}: write, read with bound parameters, and clean up`, {
    skip: !url && `set the ${name} test URL`,
  }, async () => {
    const run = async (sql: string, params: unknown[] = []) => {
      const r = await call({ endpoint: url!, sql, params });
      assert.equal(r.error, undefined, r.error);
      return r;
    };
    await run('DROP TABLE IF EXISTS pb_orders');
    await run(create);
    assert.equal(
      (await run('INSERT INTO pb_orders (id, sku) VALUES (?, ?), (?, ?)', [1, "A'1", 2, 'B'])).rowCount,
      2,
    );
    const r = await run('SELECT id, sku FROM pb_orders WHERE sku = ? ORDER BY id', ["A'1"]);
    assert.deepEqual(
      r.rows?.map((x) => [Number(x.id), x.sku]),
      [[1, "A'1"]],
    );
    // The same call, written with a {{...}} template, is bound the same way.
    const t = await call({ endpoint: url!, sql: 'SELECT count(*) AS n FROM pb_orders WHERE id > {{min}}' }, {
      min: 0,
    } as never);
    assert.equal(t.error, undefined, t.error);
    await run('DROP TABLE pb_orders');
  });
}
