// The scoring of scripts/agent-tasks.ts: what a picture costs, how a sequence is tallied, and when
// a way of seeing held a task's answer. No browser: the replies are written here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  linesOf,
  namelessControlAfter,
  pictureTokens,
  pngSize,
  type Reply,
  sameRow,
  type Task,
  tally,
  tasks,
} from './agent-tasks.ts';

const reply = (argv: string[], items: unknown[], extra: Partial<Reply> = {}): Reply => ({
  argv,
  text: JSON.stringify({ ok: true, op: argv[0], items }),
  ok: true,
  ms: 10,
  ...extra,
});
const failed = (argv: string[], msg: string): Reply => ({
  argv,
  text: JSON.stringify({ ok: false, op: argv[0], err: { code: 'E_TIMEOUT', msg } }),
  ok: false,
  ms: 5000,
});
const all = tasks((f) => `http://127.0.0.1:1/${f}`);
const named = (start: string): Task => all.find((t) => t.name.startsWith(start))!;

test('a picture costs its pixels / 750, scaled to fit what a vision model reads', () => {
  assert.equal(pictureTokens(1280, 720), 1229);
  assert.equal(pictureTokens(200, 100), 27);
  // A big screen is scaled down first: the long side to 1568 pixels, the whole to about 1.15 megapixels.
  assert.equal(pictureTokens(3000, 1000), Math.round((1568 * 523) / 750));
  assert.ok(pictureTokens(2560, 1440) <= 1534);
  // The size comes from the PNG header.
  const png = Buffer.alloc(24);
  png.writeUInt32BE(0x89504e47, 0);
  png.writeUInt32BE(1280, 16);
  png.writeUInt32BE(720, 20);
  assert.deepEqual(pngSize(png), { width: 1280, height: 720 });
  assert.throws(() => pngSize(Buffer.from('GIF89a, not a PNG at all')), /not a PNG/);
});

test('a tally sums the replies: bytes / 4, pictures by their pixels, calls and time', () => {
  const t = named('an error');
  const rs = [
    reply(['session', 'start', 'x'], [{ session: 's1' }]),
    reply(['screenshot'], [{ file: 'a.png' }], { picture: { width: 1280, height: 720, bytes: 9000 } }),
  ];
  const sum = tally(t, 'screenshots', rs);
  const text = rs.reduce((n, r) => n + Math.round(r.text.length / 4), 0);
  assert.equal(sum.calls, 2);
  assert.equal(sum.pictureTokens, 1229);
  assert.equal(sum.tokens, text + 1229);
  assert.equal(sum.ms, 20);
  assert.deepEqual(
    sum.steps.map((s) => s.call),
    ['session start x', 'screenshot'],
  );
  // Screenshots are costed, never judged, even when a reply held the answer.
  const said = [...rs, failed(['step', 'x'], 'Email is invalid')];
  assert.equal(tally(t, 'screenshots', said).score, 'costed');
  assert.deepEqual(tally(t, 'screenshots', said).errors, ['step x: Email is invalid']);
});

test('the call words in the report leave out the server, the record id and the picture id', () => {
  const sum = tally(named('why'), 'outline', [
    reply(['session', 'start', 'http://127.0.0.1:4455/form.html'], []),
    reply(['records', 'open', 'r64e7'], []),
    reply(
      ['snapshot.outline', 'playblocks-results/20261231-235959-ab12/pay-64e7b26f-r0/diagnosis/snapshot.json'],
      [],
    ),
    reply(['shots', 'get', 'img:0123abcd', '--as', 'file'], []),
  ]);
  assert.deepEqual(
    sum.steps.map((s) => s.call),
    [
      'session start form.html',
      'records open <run>',
      'snapshot.outline playblocks-results/<record>/diagnosis/snapshot.json',
      'shots get img:<last> --as file',
    ],
  );
});

test('a reply reads as lines: outline lines, items and an error message with its cause', () => {
  assert.deepEqual(linesOf(reply(['snapshot.outline', 'f'], ['# Checkout\nn14 heading "Checkout"'])), [
    '# Checkout',
    'n14 heading "Checkout"',
  ]);
  assert.deepEqual(linesOf(reply(['records', 'list'], [{ id: 'a/b' }])), ['{"id":"a/b"}']);
  const e = failed(['step', 'x'], 'it is covered');
  assert.deepEqual(linesOf(e), ['it is covered']);
});

test('the red-text error is held only when a reply says it', () => {
  const t = named('an error');
  const without = [reply(['snap'], [{ url: 'x' }, 'n4 textbox "Email" ="ada@"', 'n6 button "Sign up"'])];
  const withIt = [...without, reply(['snap'], ['n32 text "Email is invalid"'])];
  assert.equal(tally(t, 'outline', without).score, 'missed');
  assert.equal(tally(t, 'outline', withIt).score, 'held');
  assert.equal(tally(t, 'lean', withIt).score, 'held');
});

test('the cookie banner is held when a reply says the button is covered and the end says subscribed', () => {
  const t = named('a button under');
  const covered = reply(['snap'], ['n27 button "Subscribe" ~dismiss n33']);
  const done = reply(['snap'], ['n21 text "You are subscribed"']);
  assert.equal(tally(t, 'outline', [covered, done]).score, 'held');
  // A step's error that names the cover counts as well.
  const told = failed(
    ['step', 'click the "Subscribe" Button'],
    'timed out after 5000 ms: Button "Subscribe". The composite: n27 (button "Subscribe") is covered by n33 (div)',
  );
  assert.equal(tally(t, 'outline', [told, done]).score, 'held');
  // Getting there without being told of the cover is not the answer.
  assert.equal(tally(t, 'outline', [reply(['snap'], ['n27 button "Subscribe"']), done]).score, 'missed');
  assert.equal(tally(t, 'outline', [covered]).score, 'missed');
});

test('order 1042 is held when its row and its status are tied together', () => {
  const t = named('order 1042');
  const oneLine = reply(['find', 'x'], ['n393 row "1042 Customer 42 On hold $82.00" ~scroll page dy=306']);
  assert.equal(tally(t, 'lean', [oneLine]).score, 'held');
  const cells = reply(['snap'], ['n394 cell "1042"', 'n396 cell "Customer 42"', 'n398 cell "On hold"']);
  assert.equal(tally(t, 'outline', [cells]).score, 'held');
  // A status far from the order, or another order's number, is not its row.
  assert.ok(!sameRow(['n1 cell "1042"', 'a', 'b', 'c', 'd', 'n9 cell "On hold"'], '1042', 'On hold'));
  assert.ok(!sameRow(['n1 cell "10421"', 'n2 cell "On hold"'], '1042', 'On hold'));
  const cut = reply(['snap'], ['n34 cell "1002"', '… 2454 more nodes (raise --max or query instead)']);
  assert.equal(tally(t, 'lean', [cut]).score, 'missed');
});

test('the icon with no name: a control with no name in its draft, never one in the next draft', () => {
  const lines = [
    '# Drafts',
    'n25 text "Quarterly report"',
    'n27 clickable',
    'n35 text "Team picnic"',
    'n37 button',
  ];
  assert.equal(namelessControlAfter(lines, 'Quarterly report'), 'n27');
  // A named control is not the icon, and the next draft's icon is not this draft's.
  assert.equal(
    namelessControlAfter(
      ['n25 text "Quarterly report"', 'n26 button "Open"', 'n35 text "Team picnic"', 'n37 button'],
      'Quarterly report',
    ),
    undefined,
  );
  assert.equal(
    namelessControlAfter(['n25 text "Quarterly report"', 'n35 text "Team picnic"'], 'Quarterly report'),
    undefined,
  );
  assert.equal(namelessControlAfter(['n37 button'], 'Quarterly report'), undefined);
  // The outline way acts on that ref; without one, its sequence stops and the task is missed.
  const t = named('an icon');
  const act = t.ways.outline[2].argv as (rs: Reply[]) => string[] | undefined;
  assert.deepEqual(act([reply(['snap'], lines)]), ['act', 'click', 'n27']);
  assert.equal(act([reply(['snap'], ['n25 text "Quarterly report"', 'n35 text "Team picnic"'])]), undefined);
  const stopped = tally(t, 'outline', [reply(['snap'], ['n25 text "Quarterly report"'])], 'after 1 call');
  assert.equal(stopped.score, 'missed');
  assert.equal(tally(t, 'outline', [reply(['snap'], ['n43 text "Quarterly report deleted"'])]).score, 'held');
});

test('the failed run is held when a reply says what the page said', () => {
  const t = named('why');
  const summary = reply(
    ['runs.summary'],
    ['  FAIL r64e7 pay for the order: FAIL at step 3/3 (e47): ensure …'],
  );
  assert.equal(tally(t, 'outline', [summary]).score, 'missed');
  const page = reply(['snapshot.outline', 'f'], ['# Checkout\nn24 button "Pay"\nn26 text "Card declined"']);
  assert.equal(tally(t, 'lean', [summary, page]).score, 'held');
  // The record opens by the pointer the summary gives, and the outline is of the page it keeps at the failure.
  const open = t.ways.lean[1].argv as (rs: Reply[]) => string[] | undefined;
  assert.deepEqual(open([summary]), ['records', 'open', 'r64e7']);
  const record = reply(
    ['records', 'open', 'r64e7'],
    [{ id: '20261231-235959-ab12/pay-for-the-order-64e7b26f-r0' }],
  );
  const outline = t.ways.lean[2].argv as (rs: Reply[]) => string[] | undefined;
  assert.deepEqual(outline([summary, record]), [
    'snapshot.outline',
    'playblocks-results/20261231-235959-ab12/pay-for-the-order-64e7b26f-r0/diagnosis/snapshot.json',
    '--max',
    '40',
  ]);
  assert.equal(outline([summary]), undefined);
});

test('every task gives every way a sequence, and every page task starts a session', () => {
  for (const t of all)
    for (const [way, calls] of Object.entries(t.ways)) {
      assert.ok(calls.length > 0, `${t.name}, ${way}`);
      const first = calls[0].argv;
      if (t.on === 'page') assert.deepEqual(Array.isArray(first) && first.slice(0, 2), ['session', 'start']);
      if (way === 'lean' && t.on === 'page') assert.ok(Array.isArray(first) && first.includes('--lean'));
    }
});
