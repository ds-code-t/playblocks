// Identity's text keys and member ids: a redrawn row is found again by the ids and texts no other
// row shares; keys that are gone or shared drop out; keys that disagree fail the step, and so does
// an element with none left.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import {
  CONTAINER_SEL,
  couldBe,
  IDENTITY_KEYS,
  identityOf,
  keyBook,
  MEMBER_SEL,
  phraseIn,
  pointedTo,
  queryOne,
  replay,
  type SNode,
  Snapshot,
} from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const { hash } = keyBook({
  member: MEMBER_SEL,
  container: CONTAINER_SEL,
  order: IDENTITY_KEYS,
  groupMax: 3000,
  spotMax: 60,
  badge: '.badge',
});

const page = (html: string) =>
  new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<main>${html}</main>`,
  });

const row = (who: string, status: string, extra = '') =>
  `<tr${extra}><td>${who}</td><td>${status}</td><td><button>Delete</button></td></tr>`;
const table = (rows: string[], attrs = '') => `<table${attrs}><tbody>${rows.join('')}</tbody></table>`;

const deleteIn = (s: Snapshot, who: string) =>
  s.nodes.find((n) => n.role === 'button' && n.el.closest('tr')?.textContent?.includes(who))!;

test('a button in a redrawn row is found again by the row text no other row shares', () => {
  const before = page(table([row('Alice', 'Pending'), row('Bob', 'Pending'), row('Cara', 'Done')]));
  const id = identityOf(before, deleteIn(before, 'Bob').ref);
  // "Pending" is shared at the pick: never a key. Bob's name is (each text kept as a hash).
  assert.ok(id.fingerprint.keys.some((k) => k.endsWith(`=${hash('Bob')}`)));
  assert.ok(!id.fingerprint.keys.some((k) => k.endsWith(`=${hash('Pending')}`)));
  // The rows redrawn in another order, Bob's status changed: his name still points to his row.
  const after = page(table([row('Cara', 'Done'), row('Bob', 'Done'), row('Alice', 'Pending')]));
  const r = replay(after, id);
  assert.equal(r.by, 'text');
  assert.equal(after.node(r.ref).el.closest('tr')!.firstElementChild!.textContent, 'Bob');
});

test('a key shared now drops out; keys left that disagree fail the step', () => {
  const before = page(table([row('Alice', 'Open'), row('Bob', 'Closed')]));
  const id = identityOf(before, deleteIn(before, 'Bob').ref);
  // "Bob" now names Alice's row too: it drops; "Closed" still points to one row, which is it.
  const shared = page(table([row('Bob', 'Open'), row('Bob', 'Closed')]));
  const r = replay(shared, id);
  assert.equal(shared.node(r.ref).el.closest('tr')!.textContent, 'BobClosedDelete');
  // Bob's name and his status now sit in different rows: they disagree, and nothing is picked.
  const split = page(table([row('Bob', 'Open'), row('Alice', 'Closed')]));
  assert.throws(() => replay(split, id), /could be any of/);
  // None of its keys left: it was removed.
  const gone = page(table([row('Alice', 'Open'), row('Dan', 'Open')]));
  assert.throws(() => replay(gone, id), /not on the page now/);
});

test('what another one may have too tells nothing once the thing is called something else', () => {
  const found = (before: string, after: string, tag: string) => {
    const [was, now] = [page(before), page(after)];
    const box = was.nodes.find((n) => n.tag === tag)!;
    try {
      return now.node(replay(now, identityOf(was, box.ref)).ref).tag === tag;
    } catch {
      return false;
    }
  };
  const [ada, bo, cy] = [row('Ada', 'New'), row('Bo', 'Done'), row('Cy', 'New')];
  // The only row of its table, and one whose state no other row had, gone: the next one has its state.
  assert.equal(found(table([ada]), table([cy]), 'tr'), false);
  assert.equal(found(table([ada, bo]), table([bo, cy]), 'tr'), false);
  assert.equal(found(table([ada]), table([row('Ada', 'Done')]), 'tr'), true);
  // The first words that tell every row from every other are its name, where a state comes first.
  const states = (first: string) =>
    table([row(first, 'Order 1'), row('Shut', 'Order 2'), row('Shut', 'Order 3')]);
  assert.equal(found(states('Open'), states('Shut'), 'tr'), true);
  // Its name with more said beside it is its name still.
  assert.equal(found(table([ada, bo]), table([row('Ada, approved', 'New'), bo]), 'tr'), true);
  assert.equal(found(table([row('Order 1', 'New')]), table([row('Order 10', 'New')]), 'tr'), false);
  // A dialog by what it asks, whatever the app's own name for it; any other box by its heading.
  const ask = (what: string, head = 'Confirm', attrs = ' id="ask"') =>
    `<div><div role="dialog"${attrs}><h2>${head}</h2><p>${what}</p><button id="ok">OK</button></div></div>`;
  const dialog = (before: string, after: string) => found(`<p>x</p>${before}`, `<p>x</p>${after}`, 'div');
  const only = (html: string) => html.replace(/^<div>|<\/div>$/g, '');
  assert.equal(dialog(only(ask('Drop it?')), only(ask('Pay it?'))), false);
  assert.equal(dialog(only(ask('Drop it?', 'Drop')), only(ask('Drop it?', 'Pay'))), false);
  assert.equal(dialog(only(ask('Drop it?')), only(ask('Drop it?', 'Confirm', ''))), true);
  const cart = (head: string, attrs = '') =>
    `<section${attrs}><h2>${head}</h2><p>Tea</p><button>Add</button></section>`;
  assert.equal(found(cart('Cart (1)'), cart('Cart (2)'), 'section'), true, 'a count is no name');
  assert.equal(found(cart('Ship to'), cart('Bill to'), 'section'), false);
  assert.equal(found(cart('Ship to', ' id="to"'), cart('Bill to', ' id="to"'), 'section'), true);
  // One with no name is there while any of its words is.
  const form = (error: string) => `<form>${error}<label>Email</label><button>Send</button></form>`;
  assert.equal(found(form(''), form('<p>Email is missing</p>'), 'form'), true);
  assert.equal(found(form(''), '<form><label>Card</label><button>Send</button></form>', 'form'), false);
});

test("a row's id follows the element inside the row, before any text", () => {
  const before = page(table([row('Alice', 'Open', ' data-id="7"'), row('Bob', 'Open', ' data-id="8"')]));
  const id = identityOf(before, deleteIn(before, 'Bob').ref);
  assert.ok(id.fingerprint.keys.includes('p|i:data-id=8'));
  // Every text changed; the row's id still says which row it is.
  const after = page(table([row('Robert', 'Closed', ' data-id="8"'), row('Alice', 'Open', ' data-id="7"')]));
  const r = replay(after, id);
  assert.equal(r.by, 'key');
  assert.equal(after.node(r.ref).el.closest('tr')!.getAttribute('data-id'), '8');
});

test('an id unique only within its group follows the element inside that group alone', () => {
  const two = (a: string[], b: string[]) => table(a, ' id="mine"') + table(b, ' id="theirs"');
  const before = page(
    two(
      [row('Alice', 'Open', ' data-id="1"'), row('Bob', 'Open', ' data-id="2"')],
      [row('Zed', 'Open', ' data-id="1"')],
    ),
  );
  const id = identityOf(before, deleteIn(before, 'Alice').ref);
  assert.ok(id.fingerprint.keys.includes('g|i:data-id=1'));
  // Alice's row is gone from its own table; the other table's row with the same id is not it.
  const after = page(two([row('Bob', 'Open', ' data-id="2"')], [row('Zed', 'Open', ' data-id="1"')]));
  assert.throws(() => replay(after, id), /not on the page now/);
});

test('an element in no row is its own member: its text, unique among its kind, is its key', () => {
  const before = page('<button>Save</button><button>Cancel</button>');
  const save = queryOne(before, 'the "Save" Button');
  const after = page('<div><button>Cancel</button><button>Save</button></div>');
  assert.equal(after.node(replay(after, identityOf(before, save.ref)).ref).name, 'Save');
});

test('the only control of its kind in its container is a key: Play becomes Pause and is still found; a second one, and it is not', () => {
  const player = (buttons: string) =>
    page(
      `<section data-testid="player"><h2>Player</h2>${buttons}</section><section data-testid="other"><button>Play</button><button>Stop</button></section>`,
    );
  const before = player('<button>Play</button>');
  const play = before.nodes.find((n) => n.role === 'button' && n.el.closest('[data-testid="player"]'))!;
  const id = identityOf(before, play.ref);
  assert.ok(id.fingerprint.keys.includes('g|o:'));
  // Clicked: its text changed, the page redrew it; the only button of the player still.
  const after = player('<button>Pause</button>');
  const r = replay(after, id);
  assert.equal(r.via, 'only');
  assert.equal(after.node(r.ref).el.textContent, 'Pause');
  // A second button in the player: the key drops out, and nothing says which one it was.
  assert.throws(
    () => replay(player('<button>Pause</button><button>Next</button>'), id),
    (e: { code: string }) => e.code === 'E_STALE_REF',
  );
});

test('what the key book read is kept while its root keeps its mark, and read again after', async () => {
  const s = page(table([row('Alice', 'Pending'), row('Bob', 'Pending')]));
  const doc = s.nodes[0].el.ownerDocument as unknown as Document;
  const bob = deleteIn(s, 'Bob').el as unknown as Element;
  const cfg = {
    member: MEMBER_SEL,
    container: CONTAINER_SEL,
    order: IDENTITY_KEYS,
    groupMax: 3000,
    spotMax: 60,
    badge: '.badge',
  };
  let mark = 1;
  const book = keyBook(cfg, () => mark);
  const name = (keys: string[]) => keys.some((k) => k.endsWith(`=${hash('Bob')}`));
  assert.ok(name(book.take(bob).keys));
  // Another row takes the name while the mark stands (the feed has not said so yet): the book
  // answers from what it read, in a later task too.
  doc.querySelector('td')!.textContent = 'Bob';
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(name(book.take(bob).keys));
  // The root's mark moves: the rows are read again, and a name two rows share is no key.
  mark = 2;
  assert.ok(!name(book.take(bob).keys));
  // With no mark to ask, what was read lasts one task.
  const alone = keyBook(cfg);
  assert.ok(!name(alone.take(bob).keys));
  doc.querySelector('td')!.textContent = 'Alice';
  assert.ok(!name(alone.take(bob).keys), 'the same task: still what was read');
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(name(alone.take(bob).keys));
});

test('an identity points to one, to several or to none, and then it could be any of its kind there', () => {
  const said = (nodes: { el: Element }[]) => nodes.map((n) => n.el.closest('tr')!.textContent);
  const before = page(table([row('Ann', 'Open'), row('Bob', 'Closed')]));
  const id = identityOf(before, deleteIn(before, 'Bob').ref);
  const at = (rows: string[], more = '') => page(table(rows) + more);
  assert.deepEqual(said(pointedTo(at([row('Bob', 'Sent'), row('Ann', 'Open')]), id)), ['BobSentDelete']);
  const two = at([row('Bob', 'Sent'), row('Ann', 'Closed')]);
  assert.deepEqual(said(pointedTo(two, id)), ['BobSentDelete', 'AnnClosedDelete'], 'each holds a key of it');
  // Its words stand in two rows now, so neither is told; a row that shares none of them is another.
  const others = at(
    [row('Cid', 'Closed'), row('Dee', 'Closed'), row('Eve', 'Open')],
    '<button>Delete</button>',
  );
  assert.deepEqual(pointedTo(others, id), []);
  assert.deepEqual(said(couldBe(others, id)), ['CidClosedDelete', 'DeeClosedDelete']);
  // One that is a single text may have said anything else.
  const item = page('<ul><li>Bob: Idle</li><li>Ann: Idle</li></ul>');
  const bob = identityOf(item, item.nodes.find((n) => n.role === 'listitem')!.ref);
  const later = couldBe(page('<ul><li>Bob: Saving</li><li>Cid: Idle</li></ul>'), bob);
  assert.deepEqual(
    later.map((n) => n.text),
    ['Bob: Saving', 'Cid: Idle'],
  );
  assert.deepEqual(couldBe(page('<p>Loading</p>'), id), []);
});

test('it could be none of another group, where its own is told, nor of a row with another key', () => {
  const said = (nodes: { el: Element }[]) => nodes.map((n) => n.el.textContent);
  const twin = row('Same', 'Open');
  const both = (a: string[], b: string[]) =>
    page(table(a, ' aria-label="Staff"') + table(b, ' aria-label="Orders"'));
  const before = both([twin, twin], [twin]);
  const id = identityOf(before, before.nodes.filter((n) => n.role === 'row')[1]!.ref);
  assert.deepEqual(id.fingerprint.keys, []);
  const after = both([row('Same', 'Sent')], [row('Other', 'Sent')]);
  assert.deepEqual(said(couldBe(after, id)), ['SameSentDelete']);
  const keyed = page(table([row('Bob', 'Open', ' data-id="7"')]));
  const seven = identityOf(keyed, keyed.nodes.find((n) => n.role === 'row')!.ref);
  const eight = page(table([row('Cid', 'Open', ' data-id="8"'), row('Dee', 'Open')]));
  assert.deepEqual(said(couldBe(eight, seven)), ['DeeOpenDelete']);
});

/** Whether one that a line found on a page is found again on another, and what it says there. */
const again = (
  before: string,
  after: string,
  is: (n: SNode) => boolean,
  said: (n: SNode) => { el: Element; words?: string[] }[],
  trusted = IDENTITY_KEYS,
) => {
  const [was, now] = [page(before), page(after)];
  const n = was.nodes.find(is)!;
  const id = identityOf(was, n.ref, { trusted, led: said(n) });
  return pointedTo(now, id).map((x) => x.el.closest('tr, li, .card, section')!.textContent);
};
const card = (...says: string[]) =>
  `<div class="card">${says.map((t) => `<p>${t}</p>`).join('')}<button>OK</button></div>`;
const isRow = (n: SNode) => n.tag === 'tr';

test('a row with a key of its own is no other row, whatever its words are, unless the list leaves that key out', () => {
  const order = (attrs: string, n: string) => table([row('Acme', n, attrs), row('Bolt', '#104')]);
  const found = (was: string, now: string, trusted?: string[]) =>
    again(order(was, 'Paid'), order(now, 'Paid'), isRow, () => [], trusted).length;
  for (const a of ['data-id', 'data-row-key', 'id']) {
    assert.equal(found(` ${a}="103"`, ` ${a}="103"`), 1);
    assert.equal(found(` ${a}="103"`, ` ${a}="101"`), 0, a);
    const others = IDENTITY_KEYS.filter((k) => k !== a);
    assert.equal(found(` ${a}="103"`, ` ${a}="101"`, others), 1, `${a} left out`);
  }
});

test('one with no name is told by the words the line named it by, or by all of them', () => {
  const says = (n: SNode, ...text: string[]) => [
    { el: n.el, words: text.map((t) => phraseIn(page(''), n, t)!) },
  ];
  const isCard = (n: SNode) => n.el.className === 'card';
  const [pears, plums] = [card('In stock', 'Pears'), card('In stock', 'Plums')];
  const sold = card('Sold out', 'Pears');
  assert.deepEqual(
    again(pears, plums, isCard, (n) => says(n, 'Pears')),
    [],
  );
  assert.equal(again(pears, sold, isCard, (n) => says(n, 'Pears')).length, 1);
  assert.equal(again(pears, plums, isCard, (n) => says(n, 'In stock')).length, 1, 'the line named that');
  // A place alone (`the 1st Card`) says no words: each it had has to be there, and others may join them.
  assert.deepEqual(
    again(pears, plums, isCard, (n) => says(n)),
    [],
  );
  assert.deepEqual(
    again(pears, sold, isCard, (n) => says(n)),
    [],
  );
  assert.equal(again(pears, card('In stock', 'Pears', 'New'), isCard, (n) => says(n)).length, 1);
  // A card with nothing in it to press is one too.
  const plain = (html: string) => html.replace('<button>OK</button>', '');
  assert.deepEqual(
    again(plain(pears), plain(plums), isCard, (n) => says(n, 'Pears')),
    [],
  );
  assert.equal(again(plain(pears), plain(sold), isCard, (n) => says(n, 'Pears')).length, 1);
  // Nobody says how it was found (a picture of the page, an agent's look): any of its words.
  assert.equal(again(pears, plums, isCard, () => []).length, 1);
  // The only row of a table the same, and one of two where the line's words and its first ones tell both apart.
  const [open, next] = [row('Open', 'Pears'), row('Open', 'Plums')];
  assert.deepEqual(
    again(table([open]), table([next]), isRow, (n) => says(n, 'Pears')),
    [],
  );
  assert.equal(again(table([open]), table([row('Shut', 'Pears')]), isRow, (n) => says(n, 'Pears')).length, 1);
  const figs = row('Shut', 'Figs');
  assert.deepEqual(
    again(table([open, figs]), table([next, figs]), isRow, (n) => says(n, 'Pears')),
    [],
  );
});

test('a button in a box the line named is of that box', () => {
  const isOk = (n: SNode) => n.role === 'button' && /Pears/.test(n.el.closest('.card')?.textContent ?? '');
  const inCard = (n: SNode) => {
    const box = n.el.closest('.card')!;
    return [{ el: n.el }, { el: box, words: [phraseIn(page(''), { el: box } as SNode, 'Pears')!] }];
  };
  const [pears, plums] = [card('New', 'Pears'), card('New', 'Plums')];
  assert.deepEqual(again(pears, plums, isOk, inCard), []);
  assert.equal(again(pears, plums, isOk, () => []).length, 1, 'a line that named no box means the button');
  // Of several like it, the one in the box that says so still, whatever else changed there.
  const several = again(plums + pears, card('New', 'Figs') + plums + card('Sold', 'Pears'), isOk, inCard);
  assert.deepEqual(several, ['SoldPearsOK']);
  // Its box is there with no button in it: the button of the next box is not it, though what lays both out says Pears.
  const bare = '<div class="card"><p>New</p><p>Pears</p></div>';
  assert.deepEqual(again(`<div>${pears}</div>`, `<div>${bare}${plums}</div>`, isOk, inCard), []);
});

test('a count or a badge in a heading and a number in front of a row are no part of the name', () => {
  const board = (...heads: string[]) =>
    heads.map((h) => `<section><h3>${h}</h3><p>One</p><button>OK</button></section>`).join('');
  const badge = (t: string) => `<span class="badge">${t}</span>`;
  const isPlums = (n: SNode) => n.tag === 'section' && /Plums/.test(n.text);
  const found = (a: string[], b: string[]) => again(board(...a), board(...b), isPlums, () => []);
  assert.deepEqual(found(['Plums (0)', 'Figs (0)'], ['Figs (1)', 'Plums (1)']), ['Plums (1)OneOK']);
  for (const more of [[], ['Figs']])
    assert.deepEqual(found([`Plums ${badge('New')}`, ...more], [`Plums ${badge('Open')}`, ...more]), [
      'Plums OpenOneOK',
    ]);
  assert.deepEqual(found([`Plums ${badge('New')}`], [`Pears ${badge('New')}`]), []);
  const numbered = (...names: string[]) =>
    table(names.map((n, i) => `<tr><td>${i + 1}</td><td>${n}</td></tr>`));
  const isAda = (n: SNode) => isRow(n) && n.text.includes('Ada');
  assert.deepEqual(
    again(numbered('Ada', 'Bo'), numbered('Bo', 'Ada'), isAda, () => []),
    ['2Ada'],
  );
  // A project's Badge that a kept page cannot be asked for says nothing there, and stops nothing.
  registerCategory('Badge', { css: '[onclick]' });
  try {
    assert.deepEqual(found(['Plums (0)'], ['Plums (1)']), ['Plums (1)OneOK']);
  } finally {
    unregisterCategory('Badge');
  }
});
