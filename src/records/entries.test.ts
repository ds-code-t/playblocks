// A run's log as it is written: PlayBlocks' own cost (on each phrase, what came after its entry
// included, and on the test for the rest), which entries are folded into a count, and the step the
// page of a failure is of.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildEntries, Templates } from './entries.ts';

const cost = (ms: number, parts: Record<string, number>, calls: number) => ({ ms, parts, calls });

test('each phrase says what PlayBlocks itself cost it, and the test what was left', () => {
  const at = { step: 'click the "Pay" Button' };
  const { entries } = buildEntries(
    {
      title: 'pays',
      status: 'passed',
      startedAt: 1000,
      ms: 900,
      steps: [{ title: at.step, path: at.step, start: 1010, ms: 500, ok: true }],
      errors: [],
      events: [
        {
          type: 'phrase',
          phrase: 'click the "Pay" Button',
          ms: 300,
          at: 1400,
          own: { n: 1, ...cost(90, { read: 60 }, 40) },
          ...at,
        },
        { type: 'phrase', phrase: 'then log "x"', ms: 5, at: 1450, own: { n: 2, ...cost(1, {}, 0) }, ...at },
        {
          type: 'own',
          at: 1890,
          step: '',
          test: cost(120, { watch: 100 }, 24),
          all: 260,
          late: [{ n: 1, ...cost(150, { read: 60, bell: 60 }, 55) }],
          heap: [70_000_000],
          before: [60_000_000],
        },
      ],
    },
    new Templates(),
  );
  const phrases = entries.filter((e) => e.k === 'phrase').map((e) => (e.d as { own: unknown }).own);
  // The bell went on after the click: its entry says so, and gives no number of its own away.
  assert.deepEqual(phrases, [cost(150, { read: 60, bell: 60 }, 55), cost(1, {}, 0)]);
  const whole = entries.find((e) => e.k === 'test')!;
  assert.deepEqual(whole.d, {
    own: cost(120, { watch: 100 }, 24),
    all: 260,
    heap: [70_000_000],
    before: [60_000_000],
  });
  assert.equal(entries.filter((e) => e.k === 'note').length, 0, 'the event itself is no entry');
});

/** The entries of one step's events, the test's and the step's own left out. */
const told = (events: Record<string, unknown>[]) => {
  const tpl = new Templates();
  const { entries } = buildEntries(
    {
      title: 'pays',
      status: 'passed',
      startedAt: 1000,
      ms: 900,
      steps: [{ title: 'open', path: 'open', start: 1010, ms: 500, ok: true }],
      errors: [],
      events: events.map((e, i) => ({ step: 'open', at: 1100 + i, ...e })),
    },
    tpl,
  );
  return { rows: entries.slice(2), tpl };
};

test('every entity and every value saved has a row of its own, with what it is', () => {
  const { rows } = told([
    { type: 'entity', kind: 'account', id: 'ACC-1', use: 'read' },
    { type: 'entity', kind: 'account', id: 'ACC-2', use: 'write' },
    { type: 'entity', kind: 'account', id: 'ACC-3', use: 'mention' },
    { type: 'save', key: 'a', to: 'test', value: 1 },
    { type: 'save', key: 'b', to: 'test', value: 2 },
  ]);
  assert.deepEqual(
    rows.map((e) => [e.st, e.msg, e.d]),
    [
      [1, 'account=ACC-1 read', { kind: 'account', id: 'ACC-1', use: 'read' }],
      [1, 'account=ACC-2 write', { kind: 'account', id: 'ACC-2', use: 'write' }],
      [1, 'account=ACC-3', { kind: 'account', id: 'ACC-3', use: 'mention' }],
      [1, 'save a to test', { value: 1 }],
      [1, 'save b to test', { value: 2 }],
    ],
  );
});

test('a line repeated is folded into a count, and one that shares no word with it is not', () => {
  const { rows, tpl } = told(
    ['paid order 1', 'paid order 2', 'cart empty', 'cart full', 'order sent'].map((msg) => ({
      type: 'log',
      msg,
    })),
  );
  assert.deepEqual(
    rows.map((e) => [e.msg, e.n ?? 1]),
    [
      ['paid order 1', 2],
      ['cart empty', 2],
      ['order sent', 1],
    ],
  );
  assert.deepEqual([...tpl.ids.keys()], ['paid order <n>', 'cart <*>', 'order sent']);
});

test('the page and the picture at the failure are of the step that stopped the test', () => {
  const failure = (steps: [title: string, start: number, ok: boolean][]) =>
    buildEntries(
      {
        title: 'pays',
        status: 'failed',
        startedAt: 1000,
        ms: 900,
        steps: steps.map(([title, start, ok]) => ({ title, path: title, start, ms: 100, ok })),
        errors: [],
        events: [
          { type: 'frame', step: '', at: 1800, name: 'the page at the failure', frame: 'aa' },
          { type: 'shot', step: '', at: 1810, name: 'failed: the page at the failure', img: 'bb' },
          { type: 'shot', step: '', at: 1820, name: 'screenshot: at the end', img: 'cc' },
        ],
      },
      new Templates(),
    )
      .entries.filter((e) => e.k === 'frame' || e.k === 'shot')
      .map((e) => e.st);
  assert.deepEqual(
    failure([
      ['open', 1010, true],
      ['check', 1200, false],
    ]),
    [2, 2, undefined],
  );
  // A step of a hook ran after it, or the failure was in no step: the page is of none.
  assert.deepEqual(
    failure([
      ['check', 1010, false],
      ['clean up', 1200, true],
    ]),
    [undefined, undefined, undefined],
  );
  assert.deepEqual(failure([]), [undefined, undefined, undefined]);
});
