// The page as it stood at a moment, put together from what its documents kept: every order of what came,
// changed and went, a frame in the element that held it, a page before this one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lettersOf, type PastDocument, PastPage } from './past.ts';
import type { Stood } from './stood.ts';

const state = (el: number, t: number, is: string, has: Stood['has'], gone?: number): Stood => ({
  el,
  t,
  is,
  has,
  ...(gone === undefined ? {} : { gone }),
});
const page = (doc: string, states: Stood[], more: Partial<PastDocument> = {}): PastDocument => ({
  doc,
  top: true,
  from: 0,
  states,
  ...more,
});
/** The markup, without the refs a past page gives its elements. */
const at = (p: PastPage, t: number) => p.at(t).replace(/ data-pb-id="[^"]*"/g, '');

/** A page with a text that changes, one that goes, and one that comes. */
const SHOP = page('shop', [
  state(0, 10, '', [1]),
  state(1, 10, '<html', [2]),
  state(2, 10, '<body', [3, 4], 30),
  state(2, 30, '<body', [4], 40),
  state(2, 40, '<body', [4, 5]),
  state(3, 10, '<p', ['Loading'], 30),
  state(4, 10, '<p id="total"', ['Total 40'], 20),
  state(4, 20, '<p id="total"', ['Total 55']),
  state(5, 40, '<div role="status"', ['Saved &amp; sent']),
]);

test('each moment gives the page as it stood then', () => {
  const p = new PastPage([SHOP]);
  assert.deepEqual(p.moments(0), [10, 20, 30, 40]);
  assert.deepEqual(
    p.moments(15),
    [15, 20, 30, 40],
    'the start of the time is a moment: what stood there counts',
  );
  assert.equal(at(p, 15), '<html><body><p>Loading</p><p id="total">Total 40</p></body></html>');
  assert.equal(at(p, 20), '<html><body><p>Loading</p><p id="total">Total 55</p></body></html>');
  assert.equal(at(p, 30), '<html><body><p id="total">Total 55</p></body></html>');
  assert.match(at(p, 99), /<div role="status">Saved &amp; sent<\/div><\/body>/);
  const refs = [...p.at(15).matchAll(/data-pb-id="(n\d+)"/g)].map(([, r]) => r);
  assert.equal(new Set(refs).size, refs.length);
  assert.ok(
    refs.every((r) => Number(r!.slice(1)) > 2 ** 32),
    'none is a ref a read of the page gives',
  );
});

test('the last moment an element stood there', () => {
  const p = new PastPage([
    page('was', [state(0, 1, '', [1]), state(1, 1, '<html', ['Shop'])], { until: 5 }),
    SHOP,
  ]);
  const last = (doc: string, el: number) => p.lastOf({ doc, el });
  assert.equal(last('shop', 3), 29);
  assert.match(at(p, 29), /Loading/);
  assert.equal(last('shop', 4), Infinity, 'it stands there still');
  assert.equal(last('was', 1), 4, 'gone with its page');
  assert.equal(last('shop', 9), undefined);
  assert.equal(last('other', 1), undefined);
});

test('a frame stands in the element that held it, for as long as both were there', () => {
  const top = page('top', [
    state(0, 1, '', [1]),
    state(1, 1, '<html', [2]),
    state(2, 1, '<body', [3], 50),
    state(2, 50, '<body', []),
    state(3, 1, '<iframe title="Bank"', [], 50),
  ]);
  const bank = page('bank', [state(0, 5, '', [1]), state(1, 5, '<pb-frame', ['Card needed'])], {
    top: false,
    holder: { doc: 'top', el: 3 },
    until: 20,
  });
  const next = page('next', [state(0, 25, '', [1]), state(1, 25, '<pb-frame', ['Declined'])], {
    top: false,
    holder: { doc: 'top', el: 3 },
  });
  const p = new PastPage([top, bank, next]);
  const inside = (t: number) => /<iframe title="Bank">(.*)<\/iframe>/.exec(at(p, t))?.[1];
  assert.equal(inside(2), '');
  assert.equal(inside(10), '<pb-frame>Card needed</pb-frame>');
  assert.equal(inside(22), '', 'one page has gone, the next has not come');
  assert.equal(inside(30), '<pb-frame>Declined</pb-frame>');
  assert.equal(inside(60), undefined);
  // Nobody can tell where it stands: what it shows counts all the same.
  const stray = page('stray', [state(0, 5, '', [1]), state(1, 5, '<pb-frame', ['Somewhere'])], {
    top: false,
  });
  assert.match(at(new PastPage([top, stray]), 10), /<pb-frame>Somewhere<\/pb-frame>$/);
});

test('the page before this one is told until it went', () => {
  const next = page('next', [state(0, 60, '', [1]), state(1, 60, '<html', ['Next'])]);
  const p = new PastPage([{ ...SHOP, until: 55 }, next]);
  assert.deepEqual(p.moments(45), [45, 60]);
  assert.match(at(p, 45), /Saved/);
  assert.equal(at(p, 60), '<html>Next</html>');
});

test('older states that made room are said to be missing', () => {
  assert.equal(new PastPage([SHOP]).from, 0);
  assert.equal(new PastPage([{ ...SHOP, from: 25 }]).from, 25);
  assert.equal(
    new PastPage([page('late', [state(0, 90, '', [])], { from: 90 })]).from,
    0,
    'kept from its start',
  );
});

test('a question hangs on where its words stand, what is beside them and the controls', () => {
  const clock = Array.from({ length: 9 }, (_, i) =>
    state(6, 10 + i, '<i', [`${i}`], i < 8 ? 11 + i : undefined),
  );
  const p = new PastPage([
    page('d', [
      state(0, 10, '', [1]),
      state(1, 10, '<body', [2, 7, 6]),
      state(2, 10, '<section aria-label="Cart"', [3, 4]),
      state(3, 10, '<dt', ['Order ', 5]),
      state(4, 10, '<dd', ['Open'], 14),
      state(4, 14, '<dd', ['Sent']),
      state(5, 10, '<b', ['No. 7']),
      ...clock,
      state(7, 10, '<input data-pb-value=""', [], 16),
      state(7, 16, '<input data-pb-value="x"', []),
    ]),
  ]);
  const like = (t: number, ...words: string[]) => p.like(t, words);
  // A clock ticks elsewhere: nothing the question hangs on.
  assert.deepEqual(like(11, 'order no 7', 'Cart'), like(13, 'order no 7', 'Cart'));
  assert.deepEqual(like(11, 'order no 7').found, [true], 'words over several elements');
  assert.deepEqual(like(11, 'Cart', 'Carts').found, [true, false], 'words of an attribute');
  assert.equal(like(13, 'order no 7').as, like(14, 'order no 7').as);
  assert.notEqual(
    like(13, 'order no 7').beside,
    like(14, 'order no 7').beside,
    'its value beside it changed',
  );
  assert.notEqual(like(15, 'Cart').controls, like(16, 'Cart').controls);
  assert.equal(like(18, 'order no 7').since, 10);
  assert.equal(like(18, 'Sent').since, 14);
});

test('a question of an element held hangs on that element, whatever it says and wherever it stands', () => {
  const p = new PastPage([
    page('d', [
      state(0, 10, '', [1]),
      state(1, 10, '<ul', [2, 3], 30),
      state(1, 30, '<ul', [3, 4]),
      state(2, 10, '<li', ['Ann'], 30),
      state(3, 10, '<li', ['Bob'], 20),
      state(3, 20, '<li', ['Bob: Saving'], 25),
      state(3, 25, '<li', ['Bob']),
      state(4, 30, '<li', ['Cid']),
    ]),
  ]);
  const ref = (el: number) => ({ ref: p.refOf({ doc: 'd', el })! });
  const like = (t: number, el: number) => p.like(t, [ref(el)]);
  assert.deepEqual(
    [10, 20, 30].map((t) => like(t, 3).found),
    [[true], [true], [true]],
  );
  assert.notEqual(like(10, 3).as, like(20, 3).as, 'it says something else');
  assert.equal(like(10, 3).as, like(25, 3).as);
  assert.notEqual(like(25, 3).beside, like(30, 3).beside, 'something else stands beside it');
  assert.deepEqual([like(25, 4).found, like(30, 4).found], [[false], [true]], 'not there yet');
  assert.equal(like(30, 4).since, 30);
  assert.deepEqual(p.like(20, [ref(3), 'Bob']).found, [true, true]);
});

test('what the page wrote in an element is told by the refs of that moment, and says no words', () => {
  const p = new PastPage([
    page('d', [
      state(0, 10, '', [1]),
      state(
        1,
        10,
        '<x-list data-pb-wrote="n3 - n2" data-pb-root="1" data-pb-left="[[&quot;style&quot;]]"',
        [2, 3],
      ),
      state(2, 10, '<li', ['Ann']),
      state(3, 10, '<li', ['Bob']),
    ]),
  ]);
  const refOf = (el: number) => p.refOf({ doc: 'd', el });
  const html = p.at(10);
  assert.ok(html.includes(` data-pb-wrote="${refOf(3)} - ${refOf(2)}" data-pb-root="1"`), html);
  assert.deepEqual(p.like(10, ['Ann', 'style']).found, [true, false]);
});

test('two ways to write a name have their letters in common', () => {
  assert.equal(lettersOf('  Café &  Crème-brûlée No. 7 '), 'cafecremebruleeno7');
});

test('what is pressed is called by the words a person reads on it, none in no colour among them', () => {
  const button = (is: string, words: Stood['has'] = ['Save ', 5]) =>
    new PastPage([
      page('b', [
        state(0, 1, '', [1]),
        state(1, 1, '<body', [4]),
        state(4, 1, is, words),
        state(5, 1, '<b', ['now']),
      ]),
    ]).at(1);
  const shown = (html: string) => / data-pb-shown="([^"]*)"/.exec(html)?.[1];
  assert.equal(shown(button('<button')), 'Save now');
  assert.equal(shown(button('<button data-pb-inkless="words"')), 'now');
  assert.equal(shown(button('<div role="tab" data-pb-inkless="words"', ['Save'])), '');
  // An <input> that is a button says its value.
  assert.equal(shown(button('<input type="submit" value="Save"', [])), undefined);
  assert.equal(shown(button('<input type="submit" value="Save" data-pb-inkless="words"', [])), '');
});
