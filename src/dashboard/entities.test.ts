// Business entities and their links (Phase 64 polish): which entities the failing runs used, and
// for one entity its tests, runs, steps, linked entities, calls and errors.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { writeLaunch } from './fakerecords.ts';

test('entities: the most often failing first, and everything linked to one', async (t) => {
  const cwd = tempDir(t, 'pb-entities-');
  const results = join(cwd, 'playblocks-results');
  writeLaunch(results, 'L1', Date.parse('2026-12-01T10:00:00Z'), [
    {
      title: 'pay',
      status: 'failed',
      entity: ['account', 'ACC-1', 'read'],
      also: [['order', '77']],
      error: ['entity', 'card declined'],
    },
    { title: 'refund', status: 'passed', entity: ['account', 'ACC-1', 'write'], also: [['order', '77']] },
    { title: 'browse', status: 'passed', entity: ['account', 'ACC-2'] },
  ]);
  writeLaunch(results, 'L2', Date.parse('2026-12-02T10:00:00Z'), [
    {
      title: 'pay',
      status: 'failed',
      entity: ['account', 'ACC-1', 'read'],
      error: ['entity', 'card declined'],
    },
  ]);
  const cli = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items as any[];
  };
  const list = await cli('entities');
  assert.deepEqual(
    list.slice(0, 2).map((e) => `${e.kind}=${e.id} ${e.runs}/${e.failed}`),
    ['account=ACC-1 3/2', 'order=77 2/1'],
  );
  assert.equal((await cli('entities', '--kind', 'order')).length, 1);
  const one = (await cli('entities', 'account=ACC-1'))[0];
  assert.equal(one.entity, 'account=ACC-1');
  assert.match(one.summary, /3 recent runs of 2 tests used it; 2 failed/);
  assert.deepEqual(
    one.tests.map((x: any) => `${x.title} ${x.failed}/${x.runs}`),
    ['pay 2/2', 'refund 0/1'],
  );
  assert.deepEqual(JSON.parse(JSON.stringify(one.linked)), [{ kind: 'order', id: '77', together: 2 }]);
  assert.equal(one.errors[0].msg, 'card declined');
  assert.equal(one.errors[0].times, 2);
  // By the id alone; an unknown one says so.
  assert.equal((await cli('entities', 'ACC-2'))[0].tests[0].title, 'browse');
  const none: Envelope = await main(['entities', 'nope'], { out: () => {}, cwd, env: {} });
  assert.equal(none.err?.code, 'E_NOT_FOUND');
});

test('the one-line search: key:value, -key:value, quotes, and plain words for the title', async (t) => {
  const { parseSearch } = await import('./query.ts');
  assert.deepEqual(parseSearch('status:failed tag:@smoke error:"card declined" -test:flaky check out'), {
    filters: { status: 'failed', tag: '@smoke', error: 'card declined', title: 'check out' },
    not: { title: 'flaky' },
    text: 'check out',
  });
  const cwd = tempDir(t, 'pb-search-');
  const results = join(cwd, 'playblocks-results');
  writeLaunch(results, 'L1', Date.now() - 3_600_000, [
    {
      title: 'pay',
      status: 'failed',
      entity: ['account', 'ACC-1'],
      error: ['entity', 'card declined'],
      tag: '@smoke',
    },
    { title: 'pay again', status: 'failed', error: ['entity', 'timeout'] },
    { title: 'browse', status: 'passed' },
  ]);
  writeLaunch(results, 'L0', Date.now() - 10 * 86_400_000, [{ title: 'pay', status: 'failed' }]);
  const q = async (s: string) => {
    const e: Envelope = await main(['dashboard', 'query', s], { out: () => {}, cwd, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return (e.items![0] as { runs: { title: string }[] }).runs.map((r) => r.title).sort();
  };
  assert.deepEqual(await q('status:failed since:2d'), ['pay', 'pay again']);
  assert.deepEqual(await q('status:failed -error:timeout since:1d'), ['pay']);
  assert.deepEqual(await q('entity:account=ACC-1'), ['pay']);
  assert.deepEqual(await q('pay'), ['pay', 'pay', 'pay again']);
  assert.deepEqual(await q('tag:@smoke'), ['pay']);
});
