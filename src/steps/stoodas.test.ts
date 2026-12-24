// Which element of the page as it stood earlier one of the page now was: the element itself while the page kept
// it, the one its keys point to where the page drew it anew, and those it could have been where nothing says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { identityOf, phraseIn, Snapshot, type SNode } from '../snapshot/index.ts';
import { StoodAs } from './stoodas.ts';

/** A list as it stood, each item by its ref: `n1001 Bob: Idle`. */
const page = (...items: string[]) =>
  new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<main><ul>${items
      .map((x) => {
        const [, ref, attrs, text] = /^(n\d+)((?: [\w-]+="[^"]*")*) (.*)$/.exec(x)!;
        const spans = text!.split(': ').map((s) => `<span>${s}</span>`);
        return `<li data-pb-id="${ref}"${attrs}>${spans.length > 1 ? spans.join(' ') : text}</li>`;
      })
      .join('')}</ul></main>`,
  });
const refs = (nodes: SNode[]) => nodes.map((n) => n.ref);
/** What `n1001` of the page now was on an earlier one. */
const was = (now: Snapshot, then: Snapshot) => {
  const { told, perhaps } = new StoodAs(() => now).on(then, 'n1001');
  return told ? told.ref : refs(perhaps);
};

test('an element the page kept is that one, whatever it said and wherever it stood', () => {
  const now = page('n1001 Bob: Idle', 'n1002 Ann: Idle');
  assert.equal(was(now, page('n1002 Ann: Idle', 'n1001 Robert: Saving')), 'n1001');
  assert.equal(was(now, page('n1001 Bob: Idle', 'n1002 Bob: Idle')), 'n1001', 'another with its words');
  assert.equal(was(now, page('n1001 hidden="" Bob: Idle')), 'n1001', 'that it did not show is an answer');
});

test('one drawn anew since is told by what no other shares', () => {
  const now = page('n1001 Bob: Idle', 'n1002 Ann: Idle');
  assert.equal(was(now, page('n1011 Ann: Saving', 'n1012 Bob: Saving')), 'n1012');
  assert.equal(was(page('n1001 data-id="7" Bob: Idle'), page('n1011 data-id="7" Bobby: Saving')), 'n1011');
});

test('an element used for another row before is none of it', () => {
  const now = page('n1001 data-id="7" Bob: Idle');
  assert.deepEqual(was(now, page('n1001 data-id="6" Ann: Saving')), []);
  assert.equal(was(now, page('n1001 data-id="6" Ann: Saving', 'n1002 data-id="7" Bob: Saving')), 'n1002');
});

test('where nothing tells it, it could be each of its kind, or each one its words point to', () => {
  const now = page('n1001 Bob: Idle', 'n1002 Ann: Sent');
  assert.deepEqual(was(now, page('n1011 Cid: Saving', 'n1012 Dee: Saving')), [], 'none says a word of it');
  const one = page('n1001 Bob is idle', 'n1002 Ann is idle');
  assert.deepEqual(was(one, page('n1011 Bob is saving', 'n1012 Cid is idle')), ['n1011', 'n1012']);
  assert.deepEqual(was(now, page('n1011 Bob: Saving', 'n1012 Ann: Idle', 'n1013 Cid: Sent')), [
    'n1011',
    'n1012',
  ]);
  assert.deepEqual(was(now, page()), []);
});

test('what one of an earlier page is now: it, another, or nobody can tell', () => {
  const now = page('n1001 Bob: Idle', 'n1002 Ann: Sent', 'n1003 Cid: Failed');
  const were = new StoodAs(() => now);
  const became = (then: Snapshot, ref: string) => were.became(then, then.node(ref), 'n1001');
  const then = page(
    'n1011 Bob: Saving',
    'n1012 Ann: Saving',
    'n1013 Zed: Saving',
    'n1003 Cid: Saving',
    'n1014 Ann: Failed',
  );
  assert.equal(became(then, 'n1011'), true);
  assert.equal(became(then, 'n1003'), false, 'it stands there still');
  assert.equal(became(then, 'n1013'), undefined);
  assert.equal(became(page('n1012 Ann: Failed'), 'n1012'), false, 'one of two others');
  assert.equal(became(page('n1012 Bob: Failed'), 'n1012'), undefined, 'it or another');
});

test('one that stood beside it on a page in between is another, though they share a name', () => {
  const [open, paid] = ['Acme: Open 101', 'Acme: Paid 103'];
  const first = page(`n1011 ${open}`);
  const both = page(`n1021 ${paid}`, `n1022 ${open}`);
  const now = page(`n1001 ${paid}`);
  const other = (...between: Snapshot[]) => {
    const were = new StoodAs(
      () => now,
      () => between,
    );
    const told = were.on(first, 'n1001').told!;
    assert.equal(told.ref, 'n1011', 'its name points there');
    return [were.isAnother(first, told, 'n1001'), were.became(first, told, 'n1001')];
  };
  assert.deepEqual(other(both), [true, false]);
  assert.deepEqual(other(), [false, true], 'nothing says that they are two');
  assert.deepEqual(other(page()), [false, true], 'nor does a list that was empty for a while');
  // What the line named it by is not said there: another, or it with other words.
  const row = now.node('n1001');
  const led = [{ el: row.el, words: [phraseIn(now, row, '103')!] }];
  const were = new StoodAs(() => now);
  const { told, perhaps } = were.on(first, 'n1001', identityOf(now, 'n1001', { led }));
  assert.deepEqual([told?.ref, refs(perhaps)], [undefined, ['n1011']]);
  assert.equal(were.became(first, perhaps[0]!, 'n1001'), undefined);
});

test('of two that share a name one is not taken for the other by a state that has passed between them', () => {
  const orders = (k: number, one: string, two: string) =>
    page(`n${k}1 Ann: #101: ${one}`, `n${k}2 Ann: #102: ${two}`);
  const [first, between, now] = [
    orders(101, 'Idle', 'Done'),
    orders(102, 'Done', 'Idle'),
    orders(100, 'Failed', 'Idle'),
  ];
  const were = new StoodAs(
    () => now,
    () => [between],
  );
  const { told, perhaps } = were.on(first, 'n1001');
  assert.deepEqual([told?.ref, refs(perhaps)], [undefined, ['n1011']]);
  assert.equal(were.isAnother(first, perhaps[0]!, 'n1001'), false);
  assert.equal(were.became(first, perhaps[0]!, 'n1001'), undefined);
});

test('one that is gone, on a page after the last that had it: drawn anew, gone, or nobody can tell', () => {
  const last = page('n1001 Bob: Idle', 'n1002 Ann: Idle');
  const were = (then: Snapshot, from = last) =>
    new StoodAs(
      () => from,
      undefined,
      () => true,
    ).on(then, 'n1001');
  const { told, perhaps } = were(page('n1011 Bob: Idle', 'n1012 Ann: Idle'));
  assert.equal(told?.ref, 'n1011');
  assert.deepEqual(perhaps, []);
  // What moved up into its place is none of it, though it is of its kind and stands where it stood.
  assert.deepEqual(were(page('n1002 Ann: Idle')), { perhaps: [] });
  assert.deepEqual(were(page('n1012 Ann: Idle')), { perhaps: [] });
  // One of its kind that shares a word with it is none either, though it could have been it on a page before.
  const saving = page('n1001 Bob: Saving', 'n1002 Ann: Idle');
  const cid = page('n1012 Cid: Saving', 'n1002 Ann: Idle');
  assert.deepEqual(refs(new StoodAs(() => saving).on(cid, 'n1001').perhaps), ['n1012']);
  assert.deepEqual(were(cid, saving), { perhaps: [] });
  // A list that uses its elements again: the one that says it all now is it, though it was the one beside it.
  assert.equal(were(page('n1002 Bob: Idle')).told?.ref, 'n1002');
  const alike = page('n1001 Bob: Idle', 'n1002 Bob: Idle');
  assert.deepEqual(refs(were(page('n1011 Bob: Idle', 'n1012 Bob: Idle'), alike).perhaps), ['n1011', 'n1012']);
  const one = page('n1002 Bob: Idle');
  const after = new StoodAs(
    () => alike,
    undefined,
    () => true,
  );
  after.on(one, 'n1001');
  assert.equal(after.became(one, one.node('n1002'), 'n1001'), false, 'it stood beside it');
});
