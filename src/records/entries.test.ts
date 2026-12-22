// A run's log as it is written: PlayBlocks' own cost (on each phrase, what came after its entry
// included, and on the test for the rest), which entries are folded into a count, and which step each
// entry, each error and the page of a failure are of.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildEntries, Templates } from './entries.ts';
import { failedStep } from './moments.ts';

const cost = (ms: number, parts: Record<string, number>, calls: number) => ({ ms, parts, calls });

test('each phrase says what PlayBlocks itself cost it, and the test what was left', () => {
  const at = { st: 1 };
  const { entries } = buildEntries(
    {
      title: 'pays',
      status: 'passed',
      startedAt: 1000,
      ms: 900,
      steps: [{ title: 'click the "Pay" Button', start: 1010, ms: 500, ok: true }],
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
      steps: [{ title: 'open', start: 1010, ms: 500, ok: true }],
      errors: [],
      events: events.map((e, i) => ({ st: 1, at: 1100 + i, ...e })),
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
  const failure = (steps: [title: string, start: number, ok: boolean, ms?: number][]) =>
    buildEntries(
      {
        title: 'pays',
        status: 'failed',
        startedAt: 1000,
        ms: 900,
        steps: steps.map(([title, start, ok, ms = 100]) => ({ title, start, ms, ok })),
        errors: [],
        events: [
          { type: 'frame', at: 1800, name: 'the page at the failure', frame: 'aa' },
          { type: 'shot', at: 1810, name: 'failed: the page at the failure', img: 'bb' },
          { type: 'shot', at: 1820, name: 'screenshot: at the end', img: 'cc' },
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
  // The test's time ended in one that a step inside it had left.
  assert.deepEqual(
    failure([
      ['fill the form', 1010, false, 890],
      ['open', 1020, true],
    ]),
    [1, 1, undefined],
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
  // What the test left for its end runs once the page is kept.
  assert.deepEqual(
    failure([
      ['check', 1010, false],
      ['put back', 1850, true],
    ]),
    [1, 1, undefined],
  );
});

test('the page read as a step failed is of the innermost step that failed in it', () => {
  const placed = (inner: { ok: boolean; in?: number }) =>
    buildEntries(
      {
        title: 'pays',
        status: 'failed',
        startedAt: 1000,
        ms: 900,
        steps: [
          { title: 'ensure the page is as it was', start: 1010, ms: 500, ok: false },
          { title: 'look at it', start: 1100, ms: 100, ...inner },
          { title: 'put it back', start: 1600, ms: 100, ok: true },
        ],
        errors: [],
        events: [{ type: 'frame', at: 1300, st: 1, name: 'the page at the failure', frame: 'aa' }],
      },
      new Templates(),
    ).entries.find((e) => e.k === 'frame')?.st;
  assert.equal(placed({ ok: false, in: 1 }), 2);
  // One inside it that worked, and one beside it, are not where it failed.
  assert.equal(placed({ ok: true, in: 1 }), 1);
  assert.equal(placed({ ok: false }), 1);
});

test('what a step did is under that step, by its number: two written alike, one inside another, and a watch row', () => {
  const pay = 'click the "Pay" Button';
  const steps = [
    { title: pay, start: 1010 },
    { title: 'twice', start: 1010 },
    { title: pay, start: 1010, in: 2 },
    { title: pay, start: 1600, in: 2 },
  ].map((s) => ({ ...s, ms: 100, ok: true }));
  const { entries } = buildEntries(
    {
      title: 'pays',
      status: 'passed',
      startedAt: 1000,
      ms: 900,
      steps,
      errors: [],
      events: [4, 3, 2, 1, undefined].map((st, i) => ({ type: 'phrase', st, at: 1650 + i, phrase: 'x' })),
      watch: [{ kind: 'console', t: 1700, st: 3, text: 'paid' }],
    },
    new Templates(),
  );
  const [test, ...rest] = entries;
  assert.deepEqual(
    rest.filter((e) => e.k !== 'step').map((e) => e.st),
    [4, 3, 2, 1, undefined, 3],
  );
  // Each stands under its step's entry, a nested step under the one around it, the others under the test.
  const ids = rest.slice(0, 4).map((e) => e.id);
  assert.deepEqual(
    rest.map((e) => e.p),
    [test.id, test.id, ids[1], ids[1], ids[3], ids[2], ids[1], ids[0], test.id, ids[2]],
  );
});

/** A step's error as Playwright tells it, called on a line of the test's own file. */
const stackAt = (line: number) =>
  `Error: x\n    at pb (/p/node_modules/playblocks/dist/steps/run.js:3646:18)\n    at /p/shop.spec.ts:${line}:3`;

test("each of the test's errors is of the innermost step that says it, and the run failed at the first", () => {
  const step = (title: string, err?: string, around?: number, line?: number) => ({
    title,
    start: 1010,
    ms: 100,
    ok: !err,
    ...(err ? { err } : {}),
    ...(around ? { in: around } : {}),
    ...(line ? { stack: stackAt(line) } : {}),
  });
  const failedAt = (steps: ReturnType<typeof step>[], errors: string[], lines: number[] = []) => {
    const { entries } = buildEntries(
      {
        title: 'pays',
        status: errors.length ? 'failed' : 'passed',
        startedAt: 1000,
        ms: 900,
        steps,
        errors: errors.map((msg, i) => ({ msg, ...(lines[i] ? { stack: stackAt(lines[i]) } : {}) })),
        events: [],
      },
      new Templates(),
    );
    return [failedStep(entries)?.st, entries.filter((e) => e.k === 'error').map((e) => e.st)];
  };
  // One the test let fail is not it; a flow's line fails by the step inside the flow.
  const gone = 'Heading "Thanks" is not visible';
  assert.deepEqual(
    failedAt([step('try it', 'no such Button'), step('run "Pay"', gone), step('ensure', gone, 2)], [gone]),
    [3, [3]],
  );
  // Two that failed softly, alike and not.
  assert.deepEqual(
    failedAt([step('a', gone), step('b', gone), step('c'), step('d', 'late')], [gone, gone, 'late']),
    [1, [1, 2, 4]],
  );
  // What the test tried before in the same words, and let fail, is not it: the one at the error's place in
  // the code is, and of those there (a loop that tries again) the last.
  const tries = [
    step('a', gone, 0, 9),
    step('b', gone, 0, 11),
    step('b', gone, 0, 11),
    step('c', gone, 0, 14),
  ];
  assert.deepEqual(failedAt(tries, [gone]), [4, [4]]);
  assert.deepEqual(failedAt(tries, [gone], [11]), [3, [3]]);
  assert.deepEqual(failedAt(tries, [gone], [9]), [1, [1]]);
  assert.deepEqual(failedAt(tries, [gone, gone], [11, 14]), [3, [3, 4]]);
  assert.deepEqual(failedAt(tries, [gone, gone, gone], [9, 11, 11]), [1, [1, 2, 3]]);
  // What the test left to run says which it was in front of the step's own words.
  const nope = 'no Button is called "Nope"';
  assert.deepEqual(
    failedAt(
      [
        step('click', `PbError: ${nope}`),
        step('put back', `PbError: ${gone}`),
        step('ensure', `PbError: ${gone}`, 2),
      ],
      [`Error: "Look" failed in the background: ${nope}`, `Error: cleanup failed: put back: ${gone}`],
    ),
    [1, [1, 3]],
  );
  // Thrown by the test's own code after its steps: of none.
  assert.deepEqual(failedAt([step('a', 'let go'), step('b')], ['plain']), [undefined, [undefined]]);
  assert.deepEqual(failedAt([step('a', 'let go')], []), [undefined, []]);
});
