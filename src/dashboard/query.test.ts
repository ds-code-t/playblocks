import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { writeLaunch } from './fakerecords.ts';
import { failureKey, overlapGroups } from './index.ts';

/** Add a pb() plan event for the "pay" step of every record in a launch. */
function addPlan(results: string, launch: string, sentence: string, target: Record<string, unknown>) {
  for (const d of readdirSync(join(results, launch))) {
    if (d === 'launch.json') continue;
    const f = join(results, launch, d, 'record.json');
    const r = JSON.parse(readFileSync(f, 'utf8'));
    r.steps[1].title = sentence;
    r.events.push({ type: 'plan', sentence, step: sentence, st: 2, plan: [{ word: 'click', target }] });
    r.logs.push({ at: 0, msg: 'clicked Pay now', step: sentence, st: 2 });
    writeFileSync(f, JSON.stringify(r));
  }
}

async function cli(cwd: string, ...argv: string[]) {
  const e: Envelope = await main(argv, { out: () => {}, cwd, env: {} });
  assert.ok(e.ok, JSON.stringify(e.err));
  return e.items?.[0] as any;
}

test('failure text is blurred and overlapping runs are grouped', () => {
  assert.equal(
    failureKey('Timeout 30000ms waiting for #order-8f3a2b91c4\nmore'),
    'timeout #ms waiting for #order-#',
  );
  assert.deepEqual(
    overlapGroups([
      { id: 'a', start: 0, end: 10 },
      { id: 'b', start: 5, end: 20 },
      { id: 'c', start: 20, end: 30 },
    ]).map((g) => g.map((r) => r.id)),
    [['a', 'b'], ['c']],
  );
});

test('dashboard.query, xref, and overlap answer from the index', async (t) => {
  const cwd = tempDir(t, 'pb-q-');
  const results = join(cwd, 'playblocks-results');
  const t0 = Date.UTC(2026, 11, 1, 10);
  // Two runs at the same time fail with the same network error (ids and numbers differ).
  writeLaunch(results, '20261201-100000-aaaa', t0, [
    {
      title: 'checkout',
      status: 'failed',
      error: ['environmental', 'net::ERR_CONNECTION_REFUSED at 10.0.0.1'],
      ms: 4000,
    },
    {
      title: 'refund',
      status: 'failed',
      error: ['environmental', 'net::ERR_CONNECTION_REFUSED at 10.0.0.2'],
      ms: 4000,
    },
    { title: 'search', status: 'passed', ms: 1000 },
  ]);
  writeLaunch(results, '20261201-120000-bbbb', t0 + 7_200_000, [
    { title: 'checkout', status: 'passed', entity: ['account', 'ACC-1', 'write'], tag: '@smoke' },
  ]);
  addPlan(results, '20261201-120000-bbbb', 'click the "Pay" Button', {
    category: 'Button',
    text: 'Pay',
    exact: true,
    states: [],
    context: [],
  });

  const q = await cli(cwd, 'dashboard', 'query', '--max', '2');
  assert.equal(q.total, 4);
  assert.deepEqual(
    q.runs.map((r: { title: string }) => r.title),
    ['checkout', 'search'],
  );
  assert.equal((await cli(cwd, 'dashboard', 'query', '--status', 'failed')).total, 2);
  assert.equal((await cli(cwd, 'dashboard', 'query', '--entity', 'account=ACC-1')).total, 1);
  assert.equal((await cli(cwd, 'dashboard', 'query', '--error', 'REFUSED')).total, 2);

  const x = await cli(cwd, 'xref', 'the "Pay" Button');
  assert.equal(x.runs.length, 1);
  assert.deepEqual(x.steps[0].word, 'click');
  assert.match(x.steps[0].step, /^shop\.spec\.ts:5:/);
  assert.deepEqual(
    x.logs.map((l: { msg: string }) => l.msg),
    ['clicked Pay now'],
  );
  assert.equal((await cli(cwd, 'xref', 'button=pay')).runs.length, 1);
  assert.equal((await cli(cwd, 'xref', 'the "Nope" Button')).runs.length, 0);

  const o = (await main(['overlap'], { out: () => {}, cwd, env: {} })).items as any[];
  assert.equal(o.length, 1);
  assert.deepEqual([o[0].runs, o[0].failed], [3, 2]);
  assert.equal(o[0].shared[0].text, 'net::err_connection_refused at #.#.#.#');
  assert.equal(o[0].shared[0].runs.length, 2);
});

test('dashboard.steps --inside lists what one step holds, at any depth, not what one written alike does', async (t) => {
  const cwd = tempDir(t, 'pb-q-');
  const results = join(cwd, 'playblocks-results');
  writeLaunch(results, '20261201-100000-aaaa', Date.UTC(2026, 11, 1, 10), [
    { title: 'pays', status: 'passed' },
  ]);
  const [run] = readdirSync(join(results, '20261201-100000-aaaa')).filter((d) => d !== 'launch.json');
  const f = join(results, '20261201-100000-aaaa', run, 'record.json');
  const r = JSON.parse(readFileSync(f, 'utf8'));
  const step = (title: string, around?: number) => ({
    ...{ ...r.steps[0], title, path: title },
    ...(around ? { in: around } : {}),
  });
  r.steps = [step('Pay'), step('open', 1), step('fill', 2), step('Pay'), step('send', 4), step('done')];
  r.events.push({ type: 'step', title: 'Pay', name: 'pay', step: 'Pay', st: 1 });
  writeFileSync(f, JSON.stringify(r));
  const inside = (
    await main(['dashboard', 'steps', '--name', 'pay', '--inside'], { out: () => {}, cwd, env: {} })
  ).items as { title: string }[];
  assert.deepEqual(
    inside.map((s) => s.title),
    ['open', 'fill'],
  );
});
