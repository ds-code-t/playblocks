// Business entities and their links: which entities the failing runs used, and for one entity its
// tests, runs, steps, linked entities, calls and errors; asked of one index, and of several at once as
// a page that has them loaded asks.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import {
  type Ask,
  entityCounts,
  entityLinks,
  entityList,
  entityMarks,
  entityOf,
  entityUses,
  runsSharing,
} from './entities.ts';
import { writeLaunch } from './fakerecords.ts';
import { buildIndex } from './indexer.ts';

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
  assert.equal(one.summary, '3 runs of 2 tests used it; 2 failed');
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

test('an entity is written kind=id, or its id alone', () => {
  assert.deepEqual(entityOf('account=ACC-1'), { kind: 'account', id: 'ACC-1' });
  assert.deepEqual(entityOf('ACC-1'), { id: 'ACC-1' });
  // What follows the first = is the id, whatever is in it.
  assert.deepEqual(entityOf('token=a=b'), { kind: 'token', id: 'a=b' });
});

test('asked of several indexes at once, a run that is in two of them counts once', async (t) => {
  const { DatabaseSync } = await import('node:sqlite');
  const base = tempDir(t, 'pb-entities-two-');
  const pay = { title: 'pay', status: 'failed', error: ['test', 'card declined'] as [string, string] };
  const used: [string, string, string] = ['account', 'ACC-1', 'read'];
  const mine = join(base, 'mine');
  writeLaunch(mine, 'L1', Date.parse('2026-12-01T10:00:00Z'), [
    { ...pay, entity: used, also: [['order', '77']] },
    { title: 'browse', status: 'passed', entity: ['account', 'ACC-1', 'write'] },
  ]);
  // The shared one holds the same launch, and one of another machine.
  const shared = join(base, 'shared');
  writeLaunch(shared, 'L1', Date.parse('2026-12-01T10:00:00Z'), [
    { ...pay, entity: used, also: [['order', '77']] },
    { title: 'browse', status: 'passed', entity: ['account', 'ACC-1', 'write'] },
  ]);
  writeLaunch(shared, 'L2', Date.parse('2026-12-02T10:00:00Z'), [
    { ...pay, entity: used, also: [['order', '78']] },
    { title: 'look', status: 'passed', entity: ['case', 'CASE-1'] },
  ]);
  const dbs: { name: string; db: InstanceType<typeof DatabaseSync> }[] = [];
  for (const [name, dir] of [
    ['index.db', mine],
    ['shared.db', shared],
  ]) {
    await buildIndex(dir, join(base, name));
    dbs.push({ name, db: new DatabaseSync(join(base, name), { readOnly: true }) });
  }
  t.after(() => {
    for (const { db } of dbs) db.close();
  });
  const ask: Ask = (sql, args = []) =>
    dbs.flatMap(({ name, db }) =>
      (db.prepare(sql).all(...args) as Record<string, unknown>[]).map((r) => ({ ...r, _src: name })),
    );
  assert.deepEqual(
    entityList(ask).map((e) => `${e.kind}=${e.id} ${e.runs}/${e.failed}, ${e.tests}: ${e.uses}`),
    [
      'account=ACC-1 3/2, 2: read,write',
      'order=77 1/1, 1: mention',
      'order=78 1/1, 1: mention',
      'case=CASE-1 1/0, 1: mention',
    ],
  );
  const one = entityLinks(ask, { kind: 'account', id: 'ACC-1' })!;
  assert.equal(one.summary, '3 runs of 2 tests used it; 2 failed');
  assert.deepEqual(one.errors, [{ scope: 'test', msg: 'card declined', times: 2 }]);
  assert.deepEqual(one.calls, [{ name: 'getUser', protocol: 'http', calls: 3, failed: 0 }]);
  assert.equal(entityLinks(ask, { id: 'nope' }), undefined);
  // Each use, in time order, says where it was: the index, the run, the step and how long in.
  const uses = entityUses(ask, { kind: 'account', id: 'ACC-1' });
  assert.deepEqual(
    uses.map((u) => [u.src, u.run, u.use, u.step, u.t, u.ok]),
    [
      ['index.db', 'L1/pay-0-r0', 'read', 'open', 50, false],
      ['index.db', 'L1/browse-1-r0', 'write', 'open', 50, true],
      ['shared.db', 'L2/pay-0-r0', 'read', 'open', 50, false],
    ],
  );
  assert.deepEqual(
    entityUses(ask, { run: 'L1/pay-0-r0' }).map((u) => `${u.kind}=${u.id}`),
    ['account=ACC-1', 'order=77'],
  );
  assert.deepEqual(
    [...entityCounts(ask, ['L1/pay-0-r0', 'L2/look-1-r0'])],
    [
      ['L1/pay-0-r0', 2],
      ['L2/look-1-r0', 1],
    ],
  );
  assert.deepEqual(
    [...runsSharing(ask, 'L1/browse-1-r0')],
    [
      ['L1/pay-0-r0', 'account=ACC-1'],
      ['L2/pay-0-r0', 'account=ACC-1'],
    ],
  );
  const until = Date.parse('2026-12-01T10:00:00Z') + 55;
  assert.deepEqual(
    entityMarks(ask, ['L1/pay-0-r0'], until, 1).map((m) => m.label),
    ['account=ACC-1', 'account=ACC-1'],
  );
});

test('the one-line search: key:value, -key:value, quotes, and plain words for the title', async (t) => {
  const { parseSearch } = await import('./query.ts');
  assert.deepEqual(parseSearch('status:failed tag:@smoke error:"card declined" -test:flaky check out'), {
    set: { status: 'failed', tag: '@smoke', error: 'card declined', text: 'check out' },
    not: { text: 'flaky' },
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
