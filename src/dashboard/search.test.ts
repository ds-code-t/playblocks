import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { writeLaunch } from './fakerecords.ts';
import { buildIndex } from './indexer.ts';
import { parseSearch, searchWhere } from './search.ts';

// One search, two engines (Dan, 2026-12-04 14:23): every query here runs on node:sqlite (the CLI
// and MCP) and on sql.js (the page), and both must find the same runs.
test('every search gives the same runs on node:sqlite and on sql.js', async (t) => {
  const dir = tempDir(t, 'pb-search1-');
  const results = join(dir, 'results');
  const now = Date.now();
  writeLaunch(
    results,
    'L1',
    now - 3_600_000,
    [
      {
        title: 'pay',
        status: 'failed',
        entity: ['account', 'ACC-1'],
        error: ['step', 'card declined'],
        tag: '@smoke',
        appVersion: ['Portal', '2.4.1'],
        log: 'retrying the card',
      },
      { title: 'pay again', status: 'timedOut', error: ['test', 'timeout 50%'] },
      { title: 'browse', status: 'passed', appVersion: ['Portal', '2.5.0'] },
    ],
    'abc1234def',
    { node: '24.1.0', playwright: '1.56.1', playblocks: '0.0.0' },
  );
  writeLaunch(results, 'L0', now - 10 * 86_400_000, [{ title: 'pay', status: 'failed' }], 'fff0000', {
    node: '22.18.0',
    playwright: '1.55.0',
  });
  const file = join(dir, 'index.db');
  await buildIndex(results, file);
  const { DatabaseSync } = await import('node:sqlite');
  const node = new DatabaseSync(file, { readOnly: true });
  const initSqlJs = createRequire(import.meta.url)('sql.js') as (o?: unknown) => Promise<{
    Database: new (
      d: Uint8Array,
    ) => {
      exec(sql: string, p?: unknown[]): { values: unknown[][] }[];
      close(): void;
    };
  }>;
  const SQL = await initSqlJs();
  const page = new SQL.Database(readFileSync(file));
  t.after(() => {
    node.close();
    page.close();
  });
  const titles = (q: string) => {
    const { sql, args, problems } = searchWhere(q, now);
    assert.deepEqual(problems, [], q);
    const full = `SELECT r.title FROM runs r ${sql} ORDER BY r.title, r.launch`;
    const a = (node.prepare(full).all(...(args as never[])) as { title: string }[]).map((r) => r.title);
    const b = (page.exec(full, args)[0]?.values ?? []).map((r) => String(r[0]));
    assert.deepEqual(b, a, `sql.js and node:sqlite differ on ${q}`);
    return a;
  };
  const cases: [string, string[]][] = [
    ['', ['browse', 'pay', 'pay', 'pay again']],
    ['status:failed', ['pay', 'pay', 'pay again']],
    ['status:passed', ['browse']],
    ['-status:failed', ['browse']],
    ['status:failed since:2d', ['pay', 'pay again']],
    ['tag:@smoke', ['pay']],
    ['entity:account=ACC-1', ['pay']],
    ['entity:ACC-1', ['pay']],
    ['error:"card declined"', ['pay']],
    ['error:50%', ['pay again']],
    ['-error:timeout since:1d', ['browse', 'pay']],
    ['scope:test', ['pay again']],
    ['log:retrying', ['pay']],
    ['launch:L0', ['pay']],
    ['commit:abc', ['browse', 'pay', 'pay again']],
    ['version:playwright=1.55', ['pay']],
    ['version:node=24', ['browse', 'pay', 'pay again']],
    ['version:Portal=2.5', ['browse']],
    ['version:2.4', ['pay']],
    ['again', ['pay again']],
    ['test:browse', ['browse']],
    ['shop.spec', ['browse', 'pay', 'pay', 'pay again']],
    ['-test:pay', ['browse']],
  ];
  for (const [q, want] of cases) assert.deepEqual(titles(q), want, q);
  assert.deepEqual(parseSearch('http://x status:passed').set, { status: 'passed', text: 'http://x' });
  assert.deepEqual(searchWhere('since:soon').problems, ['since:soon']);
});
