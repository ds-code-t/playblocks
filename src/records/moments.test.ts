// A run's moments, worked out from its log: what was in force at a time is the latest at or before
// it, a picture that looks as the one before it adds none, and the log's rows come by their groups.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Entry } from './entries.ts';
import { entityText, entriesOf, entryRows, momentAt, momentsOf, pictureOfStep } from './moments.ts';

function entry(partial: Partial<Entry> & Pick<Entry, 'id' | 't' | 'k' | 'msg'>): Entry {
  return partial as Entry;
}

const RUN: Entry[] = [
  entry({ id: 1, t: 0, k: 'test', msg: 'order', ms: 1000 }),
  entry({ id: 2, t: 0, k: 'step', p: 1, st: 1, msg: 'fill it in', ms: 500 }),
  entry({ id: 3, t: 100, k: 'step', p: 2, st: 2, msg: 'enter "Ada"', ms: 200 }),
  entry({ id: 4, t: 600, k: 'step', p: 1, st: 3, msg: 'ensure "Done"', ms: 400, ok: false }),
  entry({
    id: 5,
    t: 110,
    k: 'frame',
    p: 3,
    st: 2,
    msg: 'enter "Ada"',
    ref: ['frame:0123456789ab'],
    d: { sentence: 'enter "Ada" into the "Name" Textbox', target: 'the "Name" Textbox', acted: 'n7' },
  }),
  entry({ id: 6, t: 120, k: 'input', p: 3, st: 2, msg: 'click at 10,20', d: { sub: 'click', x: 10, y: 20 } }),
  entry({
    id: 7,
    t: 125,
    k: 'input',
    p: 3,
    st: 2,
    msg: 'pointer moved',
    d: {
      sub: 'path',
      pts: [
        [90, 1, 2],
        [125, 10, 20],
      ],
    },
  }),
  entry({
    id: 8,
    t: 200,
    k: 'shot',
    p: 3,
    st: 2,
    msg: 'after: enter "Ada"',
    ref: ['img:aaaaaaaaaaaa'],
    d: { chg: 1, w: 800, h: 600 },
  }),
  entry({
    id: 9,
    t: 300,
    k: 'shot',
    p: 3,
    st: 2,
    msg: 'after: press',
    ref: ['img:aaaaaaaaaaaa'],
    d: { chg: 0, same: true },
  }),
  entry({ id: 10, t: 350, k: 'shot', p: 3, st: 2, msg: 'screenshot: a caption', ref: ['img:cccccccccccc'] }),
  entry({ id: 11, t: 700, k: 'dom', p: 4, st: 3, msg: 'appeared: alert Card declined' }),
  entry({ id: 12, t: 950, k: 'frame', p: 1, msg: 'the page at the failure', ref: ['frame:ba9876543210'] }),
  entry({
    id: 13,
    t: 960,
    k: 'shot',
    p: 1,
    msg: 'failed: the page at the failure',
    ref: ['img:bbbbbbbbbbbb'],
    d: { w: 800, h: 600 },
  }),
];

test('the pictures, the pages and the steps of a run come from its log', () => {
  const m = momentsOf(entriesOf(`${RUN.map((e) => JSON.stringify(e)).join('\n')}\n`));
  assert.equal(m.ms, 1000);
  assert.deepEqual(
    m.pictures.map((p) => [p.file, p.t, p.dur]),
    [
      ['shots/aaaaaaaaaaaa.png', 200, 760],
      ['shots/bbbbbbbbbbbb.png', 960, 40],
    ],
  );
  assert.deepEqual(
    m.pages.map((p) => [p.frame, p.acted]),
    [
      ['0123456789ab', 'n7'],
      ['ba9876543210', undefined],
    ],
  );
  assert.deepEqual(
    m.steps.map((s) => [s.st, s.in, s.ok]),
    [
      [1, undefined, true],
      [2, 1, true],
      [3, undefined, false],
    ],
  );
  // The pointer's way is no mark, and is in time order.
  assert.deepEqual(
    m.marks.map((x) => x.k),
    ['input', 'appeared'],
  );
  assert.deepEqual(
    m.pointer.map((p) => p[0]),
    [90, 120, 125],
  );
});

test('what was in force at a time is the latest at or before it, never a later one', () => {
  const m = momentsOf(RUN);
  const early = momentAt(m, 105);
  assert.deepEqual([early.picture, early.page, early.step?.st], [undefined, undefined, 2]);
  const mid = momentAt(m, 400);
  assert.equal(mid.picture?.img, 'aaaaaaaaaaaa');
  assert.equal(mid.page?.frame, '0123456789ab');
  // The nested step ended at 300: the one around it is still running.
  assert.equal(mid.step?.st, 1);
  assert.deepEqual(
    mid.marks.map((x) => x.msg),
    ['appeared: alert Card declined'],
  );
  const end = momentAt(m, 1000);
  assert.equal(end.page?.frame, 'ba9876543210');
  assert.equal(end.before?.frame, '0123456789ab');
  assert.equal(pictureOfStep(m, 3)?.img, 'bbbbbbbbbbbb');
  // A step's picture is what it left on screen, its nested steps' among them.
  assert.equal(pictureOfStep(m, 1)?.img, 'aaaaaaaaaaaa');
  assert.equal(pictureOfStep(m, 9), undefined);
});

test("a tab's or an app's own picture, page and presses, where the steps go from one to the other", () => {
  const phrase = (id: number, t: number, tab: string) =>
    entry({ id, t, k: 'phrase', st: id, msg: `click ${id}`, d: { tab } });
  const shot = (id: number, t: number, tab: string) =>
    entry({
      id,
      t,
      k: 'shot',
      msg: `after: ${id}`,
      ref: [`img:${String(id).padStart(12, '0')}`],
      d: { tab },
    });
  const kept = (id: number, t: number, tab: string) =>
    entry({ id, t, k: 'frame', st: id, msg: `click ${id}`, ref: [`frame:${id}`], d: { tab } });
  const press = (id: number, t: number, x: number) =>
    entry({ id, t, k: 'input', msg: `press ${id}`, d: { sub: 'press', x, y: 1 } });
  // A press on the page, one in the app, and one on the page again.
  const m = momentsOf([
    ...[kept(1, 10, 't1'), press(2, 20, 11), shot(3, 30, 't1'), phrase(4, 40, 't1')],
    ...[kept(5, 50, 'a1'), press(6, 60, 22), shot(7, 70, 'a1'), phrase(8, 80, 'a1')],
    ...[kept(9, 90, 't1'), press(10, 100, 33), shot(11, 110, 't1'), phrase(12, 120, 't1')],
  ]);
  const at = (t: number) => {
    const { picture, page, before, marks, pointer } = momentAt(m, t);
    return [picture?.name, page?.frame, before?.frame, marks.map((x) => x.msg), pointer?.[1]];
  };
  // The page's picture has no press of the app on it, nor the app's one of the page.
  assert.deepEqual(at(35), ['after: 3', '1', undefined, [], 11]);
  assert.deepEqual(at(75), ['after: 7', '5', undefined, [], 22]);
  // What changed on a page is told against the page kept before it in its own tab.
  assert.deepEqual(at(115), ['after: 11', '9', '1', [], 33]);
});

test('a press stands in the tab of its own step, whichever phrase ends next', () => {
  const phrase = (t: number, st: number, tab: string) =>
    entry({ id: t, t, k: 'phrase', st, msg: `click ${st}`, d: { tab } });
  const input = (t: number, sub: string, st?: number, more = {}) =>
    entry({ id: t, t, k: 'input', st, msg: `${sub} ${t}`, d: { sub, x: t, y: 1, ...more } });
  const tabs = (entries: Entry[]) => {
    const m = momentsOf(entries);
    return { marks: m.marks.map((x) => x.tab), pointer: m.pointer.map((p) => p[3]) };
  };
  // Two lines at once, in two browsers: the second one's phrase ends while the first one's goes on.
  const atOnce = tabs([
    input(10, 'press', 1),
    input(20, 'press', 2),
    phrase(30, 2, 't2'),
    phrase(40, 1, 't1'),
  ]);
  assert.deepEqual(atOnce, { marks: ['t1', 't2'], pointer: ['t1', 't2'] });
  // A whenever line at a phrase's end, done in an app: it is logged before the phrase it follows.
  const follows = tabs([
    input(10, 'press', 1),
    input(12, 'path', 1, { x: undefined, pts: [[11, 1, 2]] }),
    phrase(20, 2, 'a1'),
    phrase(30, 1, 't1'),
  ]);
  assert.deepEqual(follows, { marks: ['t1'], pointer: ['t1', 't1'] });
  // One whose step says nothing more goes by the phrase that ran then.
  assert.deepEqual(tabs([input(10, 'press'), input(15, 'press', 7), phrase(20, 2, 'a1')]).marks, [
    'a1',
    'a1',
  ]);
});

test('a picture that looks as the last one of its tab stands on the timeline once another tab was pictured', () => {
  const shot = (t: number, tab: string, img: string, same?: true) =>
    entry({
      id: t,
      t,
      k: 'shot',
      msg: `after: ${t}`,
      ref: [`img:${img}`],
      d: { tab, chg: same ? 0 : 1, ...(same ? { same } : {}) },
    });
  const { pictures } = momentsOf([
    shot(10, 't1', 'page'),
    shot(20, 't1', 'page', true),
    shot(30, 'a1', 'app'),
    shot(40, 't1', 'page', true),
  ]);
  assert.deepEqual(
    pictures.map((p) => [p.t, p.tab, p.img, p.chg]),
    [
      [10, 't1', 'page', 1],
      [30, 'a1', 'app', 1],
      [40, 't1', 'page', 0],
    ],
  );
});

test('a window keeps the span, in time order, and only the kinds asked for', () => {
  const entries = [
    entry({ id: 1, t: 0, k: 'step', msg: 'open' }),
    entry({ id: 2, t: 50, k: 'net', msg: 'GET /x' }),
    entry({ id: 3, t: 200, k: 'error', msg: 'boom' }),
    entry({ id: 4, t: 55, k: 'shot', msg: 'img:abc' }),
  ];
  const rows = entryRows(entries, [{ t: 60, ptr: 'r1/signal', text: 'sig: failed' }], {
    from: 10,
    to: 70,
    kinds: ['logs', 'calls', 'signals', 'pictures', 'steps'],
    run: 'r1',
  });
  assert.deepEqual(
    rows.map((r) => r.kind),
    ['calls', 'pictures', 'signals'],
  );
  assert.deepEqual(
    rows.map((r) => r.t),
    [50, 55, 60],
  );
  const calls = entryRows(entries, [], {
    from: -50,
    to: 250,
    kinds: ['calls'],
    run: 'r1',
  });
  assert.deepEqual(
    calls.map((r) => r.ptr),
    ['r1/e2'],
  );
});

test('a picture row points at img: when the entry recorded one', () => {
  const rows = entryRows([entry({ id: 4, t: 10, k: 'shot', msg: 'saved', ref: ['img:abcdef123456'] })], [], {
    from: 5,
    to: 15,
    kinds: ['pictures'],
    run: 'r1',
  });
  assert.equal(rows[0]?.ptr, 'img:abcdef123456');
  const plain = entryRows([entry({ id: 4, t: 10, k: 'shot', msg: 'img:abc' })], [], {
    from: 5,
    to: 15,
    kinds: ['pictures'],
    run: 'r1',
  });
  assert.equal(plain[0]?.ptr, 'r1/e4');
});

test("a failure's picture stands with its own page, though a message's was kept while it was taken", () => {
  const m = momentsOf([
    entry({ id: 1, t: 0, k: 'test', msg: 'order', ms: 900 }),
    entry({ id: 2, t: 500, k: 'frame', msg: 'the page at the failure', ref: ['frame:0123456789ab'] }),
    entry({ id: 3, t: 520, k: 'frame', msg: 'when alert "No" appeared', ref: ['frame:ba9876543210'] }),
    entry({ id: 4, t: 600, k: 'shot', msg: 'failed: the page at the failure', ref: ['img:aaaaaaaaaaaa'] }),
    entry({ id: 5, t: 800, k: 'frame', msg: 'after all', ref: ['frame:cccccccccccc'] }),
  ]);
  assert.equal(momentAt(m, 550).page?.frame, 'ba9876543210');
  assert.equal(momentAt(m, 700).page?.frame, '0123456789ab');
  assert.equal(momentAt(m, 850).page?.frame, 'cccccccccccc');
});

test('a row that stands for several alike says how many, and an entity is told as it is written', () => {
  const folded = entry({ id: 4, t: 10, k: 'console', msg: 'retrying', n: 3, last: 6 });
  const rows = entryRows([folded], [], { from: 0, to: 20, kinds: ['logs'], run: 'r1' });
  assert.equal(rows[0]?.text, 'retrying (×3)');
  assert.equal(entityText({ kind: 'account', id: 'ACC-1' }), 'account=ACC-1');
  assert.equal(entityText({ kind: 'account', id: 'ACC-1', use: 'mention' }), 'account=ACC-1');
  assert.equal(entityText({ kind: 'account', id: 'ACC-1', use: 'write' }), 'account=ACC-1 write');
});

test("a run reaches to its last entry, whatever the test's own length says", () => {
  const m = momentsOf([
    entry({ id: 1, t: 0, k: 'test', msg: 'order', ms: 900 }),
    entry({ id: 2, t: 850, k: 'step', p: 1, st: 1, msg: 'click', ms: 200 }),
    entry({ id: 3, t: 950, k: 'frame', p: 2, st: 1, msg: 'click', ref: ['frame:0123456789ab'] }),
  ]);
  assert.equal(m.ms, 1050);
  assert.equal(momentAt(m, m.ms).page?.st, 1);
});

test('what was pressed after a scroll is told apart from what the picture shows', () => {
  const at = (id: number, t: number, sub: string) =>
    entry({ id, t, k: 'input', st: 2, msg: `${sub} at 5,5`, d: { sub, x: 5, y: 5 } });
  const shot = (id: number, t: number) =>
    entry({ id, t, k: 'shot', msg: 'after: click', ref: [`img:aaaaaaaaaaa${id}`] });
  const m = momentsOf([
    shot(1, 100),
    at(2, 150, 'down'),
    at(3, 200, 'wheel'),
    at(4, 250, 'down'),
    shot(5, 300),
  ]);
  assert.equal(momentAt(m, 100).scrolled, 200);
  assert.deepEqual(
    momentAt(m, 100).marks.map((x) => x.sub),
    ['down', 'wheel', 'down'],
  );
  assert.equal(momentAt(m, 300).scrolled, undefined);
});

test('the page a Frozen Page check held stands for its step, over the page of its failure', () => {
  const page = (id: number, t: number, st: number, name: string, frame: string, d?: object) =>
    entry({ id, t, k: 'frame', p: 1, st, msg: name, ref: [`frame:${frame}`], ...(d ? { d } : {}) });
  const m = momentsOf([
    entry({ id: 1, t: 0, k: 'step', st: 1, msg: 'ensure the "Receipt" Frozen Page', ms: 400, ok: false }),
    entry({ id: 2, t: 500, k: 'step', st: 2, msg: 'click the "Next" Button', ms: 400 }),
    page(3, 200, 1, 'the frozen page "Receipt"', '0123456789ab', { check: 'Receipt' }),
    page(4, 300, 1, 'the page at the failure', 'ba9876543210'),
    page(5, 600, 2, 'click the "Next" Button', 'abcdef012345'),
  ]);
  assert.deepEqual([momentAt(m, 250).page?.check, momentAt(m, 400).page?.check], ['Receipt', 'Receipt']);
  assert.equal(momentAt(m, 700).page?.frame, 'abcdef012345');
});
