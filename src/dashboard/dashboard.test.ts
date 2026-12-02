import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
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
