// The measured part of a field trial (Phase 63): time to the first useful action, dead ends, per
// tool numbers, channel round trips; and the shape of the agent's own words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TrialCall } from '../registry/index.ts';
import { BUDGETS, checkAnswers, measure, reportPage } from './trial.ts';

const call = (at: number, op: string, o: Partial<TrialCall> = {}): TrialCall => ({
  at,
  op,
  surface: 'agent',
  actor: 'agent',
  ms: 100,
  bytes: 500,
  ok: true,
  call: op.replace('.', ' '),
  ...o,
});

test('orientation: reading about PlayBlocks does not count; the first thing done does', () => {
  const calls = [
    call(1000, 'agents.guide', { bytes: 4000 }),
    call(2000, 'ops', { bytes: 9000 }),
    call(3000, 'act', { ok: false, err: { code: 'E_NOT_FOUND', msg: 'nothing matches' } }),
    call(5000, 'act'),
    call(6000, 'test', { ms: 9000 }),
  ];
  const m = measure(calls, 0);
  assert.equal(m.orientation.msToFirstUseful, 5000);
  assert.equal(m.orientation.callsBefore, 3);
  assert.equal(m.orientation.charsReadBefore, 13_500);
  assert.equal(m.orientation.firstUseful, 'act');
  // The failed act is a dead end, and the act straight after it a retry.
  assert.deepEqual(
    m.deadEnds.map((d) => d.kind),
    ['error', 'retry'],
  );
  const test1 = m.tools.find((t) => t.op === 'test')!;
  assert.equal(test1.slow, true);
  assert.equal(m.tools.find((t) => t.op === 'act')!.errors, 1);
  assert.equal(m.totals.calls, 5);
});

test('wordy replies and paging are dead ends; waiting for the person is not slow', () => {
  const m = measure(
    [
      call(0, 'snap', { bytes: BUDGETS.wordyChars + 1 }),
      call(10, 'records.list', { call: 'records list --next 50' }),
      call(20, 'chat.wait', { ms: 30_000 }),
    ],
    0,
  );
  assert.deepEqual(
    m.deadEnds.map((d) => d.kind),
    ['wordy', 'paged'],
  );
  assert.equal(m.tools.find((t) => t.op === 'chat.wait')!.slow, false);
  assert.equal(m.tools.find((t) => t.op === 'snap')!.wordy, true);
});

test('channel round trips: from the person doing something to the agent seeing it', () => {
  const m = measure(
    [
      call(0, 'chat.send'),
      call(1000, 'chat.person', { actor: 'person', ms: 50 }),
      call(1100, 'events.wait', { ms: 150 }),
      call(3000, 'act', { actor: 'person', ms: 100 }),
      call(3500, 'chat.read', { ms: 20 }),
    ],
    0,
  );
  assert.deepEqual(m.channels.roundTrips, [200, 420]);
  assert.equal(m.totals.personCalls, 2);
});

test("the agent's own words have a fixed shape", () => {
  assert.throws(() => checkAnswers({}), /cold/);
  assert.throws(() => checkAnswers({ cold: true, score: 9 }), /1 to 5/);
  assert.throws(() => checkAnswers({ cold: true, wished: [{ why: 'x' }] }), /names a tool/);
  assert.throws(() => checkAnswers({ cold: true, mood: 'fine' }), /unknown fields: mood/);
  const a = checkAnswers({
    cold: true,
    missing: ['how to open an app'],
    wished: [{ tool: 'snap --diff', why: 'see what changed', savesSeconds: 20 }],
    score: 4,
  });
  const page = reportPage({
    version: 1,
    trial: { id: 't', agent: 'claude', script: 'real-work', startedAt: '2026-12-04T00:00:00Z', cold: true },
    ...measure([call(0, 'act')], 0),
    words: a,
  });
  assert.match(page, /how to open an app/);
  assert.match(page, /snap --diff/);
  assert.match(page, /Cold start/);
});

test('efficiency trial: each task is scored right or wrong, with its own calls, tokens and time', async () => {
  const { scoreTasks, EFFICIENCY_TASKS } = await import('./trial.ts');
  const calls = [
    call(1000, 'run', { bytes: 4000 }),
    call(2000, 'log.cut', { bytes: 800 }),
    call(3000, 'trial.answer', { bytes: 50 }),
    call(4000, 'records.entities', { bytes: 400 }),
  ];
  const answers = [
    { task: 'why-failed', answer: 'A cookie banner covers the Pay button', at: 3000 },
    { task: 'find-value', answer: 'account 4471', at: 4500 },
  ];
  const s = scoreTasks(calls, answers, 0);
  assert.equal(s.length, EFFICIENCY_TASKS.length);
  assert.deepEqual(
    s.map((t) => [t.id, t.right, t.calls, t.tok, t.ms]),
    [
      ['why-failed', true, 2, 1200, 3000],
      ['find-value', false, 1, 100, 1500],
      ['brief-message', false, 0, 0, 0],
      ['fix-selector', false, 0, 0, 0],
    ],
  );
});
