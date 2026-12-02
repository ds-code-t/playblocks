import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { writeLaunch } from './fakerecords.ts';
import { buildIndex, recordsSignature } from './index.ts';

test('index is built from records and can be rebuilt', async () => {
  const results = mkdtempSync(join(tmpdir(), 'pb-idx-'));
  writeLaunch(results, '20261201-100000-aaaa', Date.UTC(2026, 11, 1, 10), [
    { title: 'checkout', status: 'passed', entity: ['account', 'ACC-1'], tag: '@smoke' },
    {
      title: 'refund',
      status: 'failed',
      error: ['entity', 'case CASE-7 missing'],
      entity: ['case', 'CASE-7'],
    },
  ]);
  const file = join(results, '..', `${basename(results)}-index.db`);
  const s = await buildIndex(results, file);
  assert.deepEqual([s.launches, s.runs, s.entities, s.errors], [1, 2, 2, 1]);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file);
  const rows = db
    .prepare("SELECT r.title FROM runs r WHERE r.id IN (SELECT run FROM entities WHERE kind = 'case')")
    .all();
  assert.deepEqual(
    rows.map((r) => (r as { title: string }).title),
    ['refund'],
  );
  assert.equal((db.prepare('SELECT count(*) AS n FROM calls').get() as { n: number }).n, 2);
  assert.equal((db.prepare('SELECT tag FROM tags').get() as { tag: string }).tag, '@smoke');
  db.close();
  const before = recordsSignature(results);
  writeLaunch(results, '20261201-110000-bbbb', Date.UTC(2026, 11, 1, 11), [
    { title: 'login', status: 'passed' },
  ]);
  assert.notEqual(recordsSignature(results), before);
  assert.equal((await buildIndex(results, file)).runs, 3);
});

test('the index stores record paths with / even for older records written on Windows', async (t) => {
  const results = mkdtempSync(join(tmpdir(), 'pb-idx-'));
  t.after(() => rmSync(results, { recursive: true, force: true }));
  const launch = '20261201-090000-0bbb';
  writeLaunch(results, launch, Date.UTC(2026, 11, 1, 9), [
    { title: 'checkout', status: 'failed', error: ['universal', 'boom'] },
  ]);
  const [dir] = readdirSync(join(results, launch)).filter((n) => n !== 'launch.json');
  const file = join(results, launch, dir, 'record.json');
  const win = (s: string) => s.replaceAll('/', String.fromCharCode(92));
  const rec = JSON.parse(readFileSync(file, 'utf8'));
  rec.test.file = win('tests/e2e/shop.spec.ts');
  rec.errors[0].loc = win('tests/e2e/shop.spec.ts:7');
  rec.trace = win('../../trace.zip');
  writeFileSync(file, JSON.stringify(rec));
  const db = join(results, 'index.db');
  await buildIndex(results, db);
  const { DatabaseSync } = await import('node:sqlite');
  const q = new DatabaseSync(db);
  assert.deepEqual(
    { ...q.prepare('SELECT file, trace FROM runs').get() },
    {
      file: 'tests/e2e/shop.spec.ts',
      trace: '../../trace.zip',
    },
  );
  assert.equal(
    (q.prepare('SELECT loc FROM errors').get() as { loc: string }).loc,
    'tests/e2e/shop.spec.ts:7',
  );
  q.close();
});
