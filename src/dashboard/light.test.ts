// A light index (Dan, 2026-12-17): one light row per run in index.db, each run's steps, log lines
// and whole errors in a file of its own beside it, fetched when the run is opened.
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { writeLaunch } from './fakerecords.ts';
import { buildIndex, LIGHT_ERROR_LINES, lightenIndex, RUN_TABLES, runFile } from './index.ts';

test('a light index keeps a row per run; steps, logs and whole errors go to the run file', async (t) => {
  const base = tempDir(t, 'pb-light-');
  const results = join(base, 'results');
  const long = ['first line', 'second', 'third', 'at a (x.ts:1)', 'at b (y.ts:2)'].join('\n');
  writeLaunch(results, '20261201-100000-aaaa', Date.UTC(2026, 11, 1, 10), [
    { title: 'checkout', status: 'passed', entity: ['account', 'ACC-1'], tag: '@smoke', log: 'paid' },
    { title: 'refund', status: 'failed', error: ['test', long] },
  ]);
  const file = join(base, 'site', 'index.db');
  await buildIndex(results, file);
  const full = statSync(file).size;
  assert.deepEqual(await lightenIndex(file), { runs: 2 });
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file);
  const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  assert.equal(n('SELECT count(*) AS n FROM runs'), 2);
  assert.equal(n('SELECT count(*) AS n FROM entities'), 1);
  assert.equal(n('SELECT count(*) AS n FROM tags'), 1);
  for (const t of RUN_TABLES) assert.equal(n(`SELECT count(*) AS n FROM ${t}`), 0, t);
  const err = (db.prepare('SELECT msg FROM errors').get() as { msg: string }).msg;
  assert.equal(err.split('\n').length, LIGHT_ERROR_LINES);
  assert.equal((db.prepare("SELECT v FROM meta WHERE k = 'light'").get() as { v: string }).v, '1');
  const runs = (db.prepare('SELECT id, title FROM runs').all() as { id: string; title: string }[]).sort(
    (a, b) => a.title.localeCompare(b.title),
  );
  db.close();
  assert.ok(statSync(file).size <= full);
  // Each run's own file: its steps, its logs, its whole error.
  const [checkout, refund] = runs;
  for (const r of runs) assert.ok(existsSync(runFile(file, r.id)), r.id);
  const one = new DatabaseSync(runFile(file, checkout.id));
  assert.equal((one.prepare('SELECT count(*) AS n FROM steps').get() as { n: number }).n, 2);
  assert.equal((one.prepare('SELECT msg FROM logs').get() as { msg: string }).msg, 'paid');
  one.close();
  const two = new DatabaseSync(runFile(file, refund.id));
  assert.equal((two.prepare('SELECT msg FROM errors').get() as { msg: string }).msg, long);
  assert.equal((two.prepare('SELECT count(*) AS n FROM steps').get() as { n: number }).n, 2);
  two.close();
});
