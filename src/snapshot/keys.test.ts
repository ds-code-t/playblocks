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
  KIND_ATTRS,
  keyBook,
  mayBe,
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
  names: KIND_ATTRS,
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

test('a drop-down is told by its label, not by what may be chosen in it, as a text area is', () => {
  const pick = (label: string, options: string[], chosen = 0) =>
    `<label>${label} <select>${options.map((o, i) => `<option${i === chosen ? ' selected' : ''}>${o}</option>`).join('')}</select></label>`;
  const at = (s: Snapshot, k: number) => s.nodes.filter((n) => n.tag === 'select')[k]!;
  const before = page(pick('Size', ['S', 'M']) + pick('Sleeve', ['S', 'M']));
  const id = identityOf(before, at(before, 1).ref);
  // Drawn anew the other way round, with other options.
  const after = page(pick('Sleeve', ['M', 'L'], 1) + pick('Size', ['S', 'M']));
  assert.equal(replay(after, id).ref, at(after, 0).ref);
  assert.throws(() => replay(page(pick('Size', ['S', 'M'])), id));
  const note = (label: string, text: string) => `<label>${label} <textarea>${text}</textarea></label>`;
  const area = (s: Snapshot, k: number) => s.nodes.filter((n) => n.tag === 'textarea')[k]!;
  const notes = page(note('Note', 'none') + note('Terms', 'none'));
  const edited = page(note('Terms', 'thirty days') + note('Note', 'none'));
  assert.equal(replay(edited, identityOf(notes, area(notes, 1).ref)).ref, area(edited, 0).ref);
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
    names: KIND_ATTRS,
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
  const { is } = pointedTo(at([row('Bob', 'Sent'), row('Ann', 'Open')]), id);
  assert.deepEqual(said([is!]), ['BobSentDelete']);
  const two = at([row('Bob', 'Sent'), row('Ann', 'Closed')]);
  assert.deepEqual(
    said(pointedTo(two, id).may),
    ['BobSentDelete', 'AnnClosedDelete'],
    'each holds a key of it',
  );
  // Its words stand in two rows now, so neither is told; a row that shares none of them is another.
  const others = at(
    [row('Cid', 'Closed'), row('Dee', 'Closed'), row('Eve', 'Open')],
    '<button>Delete</button>',
  );
  assert.deepEqual(pointedTo(others, id), { may: [] });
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
  const found = pointedTo(now, id);
  return (found.is ? [found.is] : found.may).map((x) => x.el.closest('tr, li, .card, section')!.textContent);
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

test('a row that its place alone names is told by all its words that tell every row apart', () => {
  const days = (...rows: [string, string][]) => page(table(rows.map(([day, what]) => row(day, what))));
  const found = (words: string[] | undefined, ...after: [string, string][]) => {
    const was = days(['12 Dec', 'Pears'], ['13 Dec', 'Figs']);
    const n = was.nodes.find(isRow)!;
    const id = identityOf(was, n.ref, { led: [{ el: n.el, ...(words ? { words } : {}) }] });
    return pointedTo(days(...after), id).is?.text;
  };
  const next: [string, string][] = [
    ['13 Dec', 'Figs'],
    ['12 Dec', 'Plums'],
  ];
  assert.equal(found([], ...next), undefined, 'the next one of that day');
  assert.match(found(undefined, ...next)!, /Plums/, 'nobody says how it was found');
  assert.match(found([], ['13 Dec', 'Figs'], ['12 Dec', 'Pears'])!, /Pears/);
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

test('one the page keeps is another once the next of its kind is written into it, and not while it changes', () => {
  const liveOf = (ref: string) => ref;
  /** Whether the element with this ref is the same one on each page after the first, each told from the one before. */
  const goesOn = (words: string | undefined, first: string, ...then: string[]): boolean => {
    let was = page(first);
    let n = was.node('n9');
    const said = words === undefined ? [] : [phraseIn(was, n, words)!];
    let id = identityOf(was, 'n9', { live: 'n9', liveOf, led: [{ el: n.el, words: said }] });
    for (const html of then) {
      was = page(html);
      const now = pointedTo(was, id, { liveOf }).is;
      if (now?.ref !== 'n9') return false;
      n = now;
      id = identityOf(was, 'n9', { live: 'n9', liveOf, led: id });
    }
    return true;
  };
  const box = (html: string, attrs = '') =>
    `<div class="card" data-pb-id="n9"${attrs}>${html}<button>OK</button></div>`;
  const order = (n: string, who: string, state = 'Open') =>
    box(`<h2>Order ${n}</h2><p>${who}</p><p>${state}</p>`);
  assert.equal(goesOn('Order 12', order('12', 'Ann'), order('13', 'Bob')), false, 'its name and more of it');
  assert.equal(goesOn('Order 12', order('12', 'Ann'), order('12', 'Bob', 'Paid')), true, 'its name stays');
  assert.equal(goesOn('Open', order('12', 'Ann'), order('13', 'Bob')), true, 'the line named that');
  assert.equal(goesOn('Order 12', order('12', 'Ann'), order('13', 'Ann')), true, 'its heading alone');
  // While it loads it says nothing of which one it is; what it said before still does.
  const loading = box('<p>Loading</p>');
  assert.equal(goesOn('Order 12', order('12', 'Ann'), loading, order('12', 'Ann')), true);
  assert.equal(goesOn('Order 12', order('12', 'Ann'), loading, order('13', 'Bob')), false);
  // One with no name: all it said, but for what names a field.
  const plain = (what: string, price: string) => box(`<b>${what}</b><label>Price</label><i>${price}</i>`);
  assert.equal(goesOn('Pears', plain('Pears', '3.00'), plain('Plums', '4.00')), false);
  assert.equal(goesOn('Pears', plain('Pears', '3.00'), plain('Pears', '4.00')), true);
  assert.equal(
    goesOn(undefined, box('<b>1</b><i>3.00</i>'), box('<b>2</b><i>6.00</i>')),
    true,
    'figures alone',
  );
  // An id is one's own, a test id is one name for many.
  const with9 = (attr: string, n: string, who: string) => order(n, who).replace(' class', ` ${attr} class`);
  assert.equal(goesOn('Order 12', with9('id="a"', '12', 'Ann'), with9('id="a"', '13', 'Bob')), true);
  const stock = (what: string, attrs: string) => box(`<b>${what}</b><p>In stock</p>`, attrs);
  assert.equal(goesOn('Pears', stock('Pears', ''), stock('Plums', '')), true, 'one text stays');
  assert.equal(goesOn('Pears', stock('Pears', ' id="a"'), stock('Plums', ' id="b"')), false);
  assert.equal(
    goesOn('Order 12', with9('data-testid="a"', '12', 'Ann'), with9('data-testid="a"', '13', 'Bob')),
    false,
  );
  // A message says how things stand.
  const told = (a: string, b: string) => `<div role="alert" data-pb-id="n9"><b>${a}</b><p>${b}</p></div>`;
  assert.equal(goesOn('Saving', told('Saving', 'Please wait'), told('Saved', 'All is well')), true);
  // Rows: what the one beside it said is that one's, a new name is its own.
  const rows = (...names: string[]) =>
    table(names.map((n, i) => row(n, 'Open', i ? '' : ' data-pb-id="n9"')));
  assert.equal(goesOn('Ann', rows('Ann', 'Bob', 'Cid'), rows('Bob', 'Cid')), false);
  assert.equal(goesOn('Ann', rows('Ann', 'Bob', 'Cid'), rows('Zoe', 'Ann', 'Bob')), false);
  assert.equal(goesOn('Ann', rows('Ann', 'Bob', 'Cid'), rows('Anna', 'Bob', 'Cid')), true);
  // So it is where a word of its own stands in another column now.
  const states = (...all: [string, string, string][]) =>
    table(all.map((r, i) => `<tr${i === 1 ? ' data-pb-id="n9"' : ''}>${cells(...r)}</tr>`));
  const [rice, bread, plums] = [
    ['Rice', 'Shut', 'New'],
    ['Bread', 'Shut', 'Shut'],
    ['Plums', 'Held', 'Open'],
  ] as [string, string, string][];
  assert.equal(goesOn(undefined, states(rice!, bread!, plums!), states(plums!, rice!, bread!)), false);
  assert.equal(
    goesOn(undefined, states(rice!, bread!, plums!), states(['Salt', 'Held', 'Late'], rice!, bread!)),
    false,
  );
  assert.equal(goesOn(undefined, states(rice!, bread!), states(rice!, ['Bread', 'Gone', 'Shut'])), true);
});

test('an element moved into another row is that element, whatever the row says', () => {
  const liveOf = (ref: string) => ref;
  const two = (a: string, b: string) =>
    page(
      `<table><tbody><tr data-pb-id="n1"><td>Ada</td><td>${a}</td></tr><tr data-pb-id="n2"><td>Bo</td><td>${b}</td></tr></tbody></table>`,
    );
  const pick = '<button data-pb-id="n9">Pick</button>';
  const before = two('', pick);
  const id = identityOf(before, 'n9', { live: 'n9', liveOf });
  assert.equal(pointedTo(two(pick, ''), id, { liveOf }).is?.ref, 'n9');
});

test('a group is found again by its heading less its count', () => {
  const board = (...heads: string[]) =>
    page(heads.map((h) => `<section><h3>${h}</h3><p>One</p><button>OK</button></section>`).join(''));
  const [was, now] = [board('Plums (0)', 'Figs (0)'), board('Figs (1)', 'Plums (1)')];
  const ok = was.nodes.find((n) => n.role === 'button')!;
  const { is } = pointedTo(now, identityOf(was, ok.ref));
  assert.equal(is?.el.closest('section')?.textContent, 'Plums (1)OneOK');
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

/** What a thing in a row is once the row is drawn anew: what it says now, `?` before each it only may be, or nothing. */
const inRow = (was: string, is: (n: SNode) => boolean, now: string): string => {
  const at = (cells: string) => page(`<table><tbody><tr><td>Milk</td>${cells}</tr></tbody></table>`);
  const [before, after] = [at(was), at(now)];
  const found = pointedTo(after, identityOf(before, before.nodes.find(is)!.ref));
  const says = (n: SNode) =>
    n.el.getAttribute('data-n') || n.el.textContent || n.el.getAttribute('aria-label') || n.el.id;
  return found.is ? says(found.is) : found.may.map((n) => `?${says(n)}`).join(' ');
};
const b = (...says: string[]) => says.map((t) => `<button>${t}</button>`).join(' ');
/** Buttons that say the same, each with a label in front of it or behind it. */
const x = (n: string) => `<button data-n="${n}">Remove</button>`;
const front = (...labels: string[]) => labels.map((l) => `${l} ${x(l)}`).join(' ');
const behind = (...labels: string[]) => labels.map((l) => `${x(l)} ${l}`).join(' ');
/** A button with only a picture on it. */
const icon = (pic: string, name = pic) => `<button data-n="${name}"><svg class="${pic}"></svg></button>`;
const tick = (n: string) => `<label><input type="checkbox" data-n="${n}"> ${n}</label>`;
const box = (...names: string[]) => names.map((n) => `<input type="checkbox" id="${n}">`).join('');
const cells = (...all: string[]) => all.map((c) => `<td>${c}</td>`).join('');

test('in its row an element is told by what stands beside it: the next one in its place is not it', () => {
  const button = (name: string, nth = 0) => {
    let k = 0;
    return (n: SNode) => n.role === 'button' && n.name === name && k++ === nth;
  };
  const cell = (t: string) => (n: SNode) => n.role === 'cell' && n.text === t;
  const at = (n: string) => (y: SNode) => y.el.getAttribute('data-n') === n;
  const wrong: string[] = [];
  for (const [was, which, now, so] of [
    // Gone, with the next one of its tag in its place.
    [cells(b('Edit', 'Delete')), button('Edit'), cells(b('Delete')), ''],
    [cells(b('Edit', 'Delete')), button('Edit'), cells(b('Delete', 'Undo')), ''],
    [cells(b('Edit', 'Copy', 'Copy')), button('Edit'), cells(b('Copy', 'Copy', 'Copy')), 'Copy'],
    [cells(`red ${b('Remove')} blue ${b('Remove')}`), button('Remove'), cells(`blue ${b('Remove')}`), ''],
    [
      cells(`red ${b('Remove')} blue ${b('Remove')}`),
      button('Remove'),
      cells(`blue ${b('Remove', 'Undo')}`),
      '',
    ],
    [
      cells(`<i>${b('Edit')}</i><i>${b('Delete')}</i>`),
      button('Edit'),
      cells(`<i>${b('Delete')}</i><i>${b('Undo')}</i>`),
      '',
    ],
    [cells(b('Undo', 'Remove', 'Move', 'Copy')), button('Undo'), cells(b('Copy', 'Remove', 'Move')), ''],
    // The label of each stands on one side of it, whatever stands on the other: it goes with its own.
    [cells(front('red', 'blue', 'green')), at('blue'), cells(front('red', 'green')), ''],
    [cells(front('red', 'blue', 'green')), at('green'), cells(front('red', 'green')), 'green'],
    [cells(front('red', 'blue')), at('red'), cells(front('blue', 'red')), 'red'],
    [cells(front('red', 'blue')), at('red'), cells(front('pink', 'red', 'blue')), 'red'],
    [
      cells(`<i>New</i> ${behind('red', 'blue', 'green')}`),
      at('blue'),
      cells(`<i>New</i> ${behind('red', 'green')}`),
      '',
    ],
    [cells(`<i>New</i> ${behind('red', 'blue')}`), at('blue'), cells(`<i>New</i> ${behind('blue')}`), 'blue'],
    [cells(front('red', 'blue')), at('blue'), cells(`red blue ${x('blue')}`), 'blue'],
    [cells(front('red', 'blue')), at('red'), cells(`red blue ${x('blue')}`), '?blue'],
    [cells(`red ${x('red')} blue ${x('blue')} green`), at('blue'), cells(`red ${x('red')} green`), '?red'],
    // One with no words is told by its place, but for one that shows what the button beside it showed.
    [cells(icon('pen') + icon('bin')), at('pen'), cells(icon('bin')), ''],
    [cells(icon('pen') + icon('bin')), at('pen'), cells(icon('bin') + icon('back')), '?back'],
    [cells(icon('star') + icon('bin')), at('star'), cells(icon('starred') + icon('bin')), 'starred'],
    [cells(icon('off', 'a') + icon('on', 'b')), at('a'), cells(icon('on', 'a') + icon('off', 'b')), '?b'],
    // A box is called what its label says.
    [cells(tick('Red') + tick('Blue')), at('Red'), cells(tick('Blue') + tick('Red')), 'Red'],
    // Figures, and words that give way to others, name none.
    [cells(`Open ${x('1')} Shut ${x('2')}`), at('2'), cells(`Shut ${x('1')} Held ${x('2')}`), '?1 ?2'],
    [cells(front('1', '2')), at('1'), cells(front('2', '3')), '2'],
    // A cell that holds only a button is told as a button is; one with links, or a list to choose from, is data.
    [
      `${cells(b('Edit'))}${cells(b('Delete'))}`,
      button('Edit'),
      `${cells(b('Delete'))}${cells(b('Undo'))}`,
      '',
    ],
    [
      `${cells(b('Edit'))}${cells(b('Delete'))}`,
      button('Edit'),
      `${cells(b('Delete'))}${cells(b('Edit'))}`,
      'Edit',
    ],
    [
      cells('<a href="#a">Ada</a>', '<a href="#b">Bo</a>'),
      (n) => n.role === 'link' && n.name === 'Ada',
      cells('<a href="#b">Bo</a>', '<a href="#c">Cy</a>'),
      'Bo',
    ],
    [
      cells(...['Red', 'Blue'].map((t) => `<button aria-haspopup="listbox">${t}</button>`)),
      button('Red'),
      cells(...['Blue', 'Green'].map((t) => `<button aria-haspopup="listbox">${t}</button>`)),
      'Blue',
    ],
    // Moved, or with others beside it.
    [
      cells('<i>red</i> <i>blue</i> <i>green</i>'),
      (n) => n.text === 'green',
      cells('<i>red</i> <i>green</i>'),
      'green',
    ],
    [
      cells(`${b('Edit')}<button id="n"></button>${b('Delete')}`),
      (n) => n.el.id === 'n',
      cells(`${b('Delete')}<button id="m"></button>${b('Edit')}`),
      'm',
    ],
    [cells(b('Edit', 'Delete')), button('Edit'), cells(b('Delete', 'Edit')), 'Edit'],
    [cells(b('Edit')), button('Edit'), cells(b('Undo', 'Edit')), 'Edit'],
    [cells(b('Edit', 'Delete')), button('Delete'), cells(b('Delete')), 'Delete'],
    [
      cells(`red ${b('x')} blue ${b('x')} green ${b('x')}`),
      button('x'),
      cells(`red ${b('x')} green ${b('x')}`),
      'x',
    ],
    // Called something else where it stands.
    [cells(b('Edit', 'Delete')), button('Edit'), cells(b('Save', 'Delete')), 'Save'],
    [cells(b('Edit', 'Delete')), button('Edit'), cells(b('Save', 'Cancel')), 'Save'],
    [cells(b('Off', 'Off', 'Off')), button('Off', 1), cells(b('Off', 'On', 'Off')), 'On'],
    // Nobody can tell.
    [cells(b('Remove', 'Remove')), button('Remove'), cells(b('Remove')), '?Remove'],
    [
      cells(b('Go', 'Remove', 'Remove', 'End')),
      button('Remove', 1),
      cells(b('Go', 'Remove', 'End')),
      '?Remove',
    ],
    [cells(b('Remove', 'End')), button('Remove'), cells(b('Remove', 'Remove', 'End')), '?Remove ?Remove'],
    [cells(b('Move', 'Move', 'Share')), button('Move'), cells(b('Move', 'Share', 'Move')), '?Move'],
    [
      cells(`<button id="n"></button>${b('Edit', 'Copy')}`),
      (n: SNode) => n.el.id === 'n',
      cells(`${b('Edit', 'Copy')}<button id="m"></button>`),
      '?m',
    ],
    [cells(b('Edit', 'Delete')), button('Edit'), cells(b('Save', 'Cancel', 'Delete')), '?Save ?Cancel'],
    [cells(b('Edit', 'Delete')), button('Edit'), cells(b('Restore')), '?Restore'],
    [cells(box('a', 'b')), (n) => n.el.id === 'a', cells(box('b')), '?b'],
    // What a cell says is data, and its column says which it is.
    [cells('3', '4'), cell('3'), cells('4', '4'), '4'],
    [cells('Yes', 'No'), cell('Yes'), cells('No', 'Yes'), 'No'],
    [cells('Yes', b('Go')), button('Go'), cells('New', 'Yes', b('Go')), 'Go'],
    [
      cells('<span>3</span><button>+</button><span>4</span>'),
      button('+'),
      cells('<span>4</span><button>+</button><span>5</span>'),
      '+',
    ],
  ] as [string, (n: SNode) => boolean, string, string][]) {
    const got = inRow(was, which, now);
    if (got !== so) wrong.push(`${was}\n    ${now}\n    is "${got}", not "${so}"`);
  }
  assert.deepEqual(wrong, []);
});

/** Which element each of a page is: numbered as they stand, or, where the page used the ones it had again, as they stood. */
const liveBy = (s: Snapshot, mark = 'a') => {
  const way = (e: Element): string =>
    e.parentElement
      ? `${way(e.parentElement)}/${[...e.parentElement.children].indexOf(e)}${e.tagName}`
      : mark;
  return (ref: string) => way(s.node(ref).el);
};

test('one the page kept is another once the page drew the next one of those beside it with it', () => {
  const wrong: string[] = [];
  const bar = (inner: string) => `<div>${inner}</div>`;
  const inRowOf = (inner: string) => `<table><tbody><tr><td>Milk</td><td>${inner}</td></tr></tbody></table>`;
  const n = (says: string, name = says) => `<button data-n="${name}">${says}</button>`;
  const l = (...says: string[]) => says.map((t) => n(t)).join('');
  const tags = (...names: string[]) => names.map((t) => `<span>${t} ${x(t)}</span>`).join('');
  for (const [was, which, now, so] of [
    [l('Edit', 'Copy', 'Delete'), 'Copy', l('Edit', 'Delete'), ''],
    [l('Edit', 'Copy'), 'Edit', l('Undo', 'Edit', 'Copy'), 'Edit'],
    [l('Edit', 'Copy', 'Move'), 'Edit', l('Move', 'Edit', 'Copy'), 'Edit'],
    [l('Edit', 'Copy', 'Move', 'Share'), 'Edit', l('Copy', 'Edit', 'Share', 'Move'), 'Edit'],
    [front('red', 'blue'), 'blue', front('pink', 'red', 'blue'), 'blue'],
    [front('red', 'blue', 'green'), 'blue', front('red', 'green'), ''],
    [front('red', 'blue', 'green'), 'green', front('red', 'green'), 'green'],
    [tags('red', 'blue', 'green'), 'blue', tags('red', 'green'), ''],
    [tags('red', 'blue', 'green'), 'green', tags('blue', 'green'), 'green'],
    [icon('pen') + icon('bin'), 'pen', icon('bin'), ''],
    [icon('star', 'a') + icon('bin'), 'a', icon('starred', 'a') + icon('bin'), 'a'],
    // It changed its words where it stands, or gave the word it had to another.
    [n('Follow', 'a') + n('Mute'), 'a', n('Following', 'a') + n('Mute'), 'a'],
    [n('Edit', 'a') + n('Delete'), 'a', n('Save', 'a') + n('Cancel'), 'a'],
    [
      n('Chosen', 'a') + n('Choose', 'b') + n('Choose', 'c'),
      'a',
      n('Choose', 'a') + n('Chosen', 'b') + n('Choose', 'c'),
      'a',
    ],
    [
      `Open ${n('Turn', 'a')} Shut ${n('Turn', 'b')}`,
      'a',
      `Shut ${n('Turn', 'a')} Open ${n('Turn', 'b')}`,
      'a',
    ],
    [
      `red ${n('Chosen', 'red')} blue ${n('Choose', 'blue')}`,
      'red',
      `blue ${n('Choose', 'blue')} red ${n('Chosen', 'red')}`,
      'red',
    ],
    // Its own id says which it is, whatever stands beside it.
    [
      '<button id="a">Edit</button><button id="b">Copy</button>',
      'a',
      '<button id="a">Copy</button><button id="c">Move</button>',
      'a',
    ],
  ] as [string, string, string, string][])
    for (const place of [bar, inRowOf]) {
      const [before, after] = [page(place(was)), page(place(now))];
      const name = (y?: SNode) => y?.el.getAttribute('data-n') ?? y?.el.id ?? '';
      const kept = before.nodes.find((y) => y.role === 'button' && name(y) === which)!;
      const liveOf = liveBy(before);
      const id = identityOf(before, kept.ref, { live: liveOf(kept.ref), liveOf });
      const got = pointedTo(after, id, { liveOf: liveBy(after) });
      const is = got.is ? name(got.is) : got.may.map((y) => `?${name(y)}`).join(' ');
      if (is !== so) wrong.push(`${place('')} ${was}, ${which}\n    ${now}\n    is "${is}", not "${so}"`);
    }
  assert.deepEqual(wrong, []);
});

test('where nothing on the page is the one looked for, what may be it says that nobody can tell', () => {
  const wrong: string[] = [];
  const rows = (...all: string[]) =>
    `<table aria-label="Orders"><tbody>${all.map((r) => `<tr>${cells(...r.split('|'))}</tr>`).join('')}</tbody></table>`;
  const list = (...all: string[]) => `<ul aria-label="Todo">${all.map((t) => `<li>${t}</li>`).join('')}</ul>`;
  const card = (...all: string[]) =>
    all.map((c) => `<div class="card"><b>${c.replace('|', '</b> <i>')}</i> ${b('Drop')}</div>`).join('');
  const first = (role: string) => (n: SNode) => n.role === role;
  const OLD = '<ul aria-label="Old"><li>Milk</li><li>Milk</li></ul>';
  for (const [was, which, now, so] of [
    // Its state changed, or its number: it says its name still.
    [rows('Milk|Open', 'Buns|Shut'), first('row'), rows('Milk|Gone', 'Buns|Shut'), 1],
    [rows('Open|Milk', 'Shut|Buns'), first('row'), rows('Gone|Milk', 'Shut|Buns'), 1],
    [rows('Milk × 2', 'Buns × 1'), first('row'), rows('Milk × 1', 'Buns × 1'), 1],
    [rows('Milk|2'), first('row'), rows('Milk|1'), 1],
    [
      rows('Milk|Open|' + b('Drop'), 'Buns|Shut|' + b('Drop')),
      first('button'),
      rows('Milk|Gone|' + b('Drop'), 'Buns|Shut|' + b('Drop')),
      1,
    ],
    [card('Milk|Open', 'Buns|Shut'), first('button'), card('Milk|Gone', 'Buns|Shut'), 1],
    ['<ul><li><b>Milk</b> 2 pcs</li></ul>', first('listitem'), '<ul><li><b>Milk</b> 1 pcs</li></ul>', 1],
    // Its name is that of others too: it says something else of its own still, or there are as many as there were.
    [rows('Import|Open|12', 'Import|Held|14'), first('row'), rows('Import|Gone|12', 'Import|Held|14'), 1],
    [rows('Import|Open|12', 'Import|Held|14'), first('row'), rows('Import|Held|14'), 0],
    [rows('Import|Open|12', 'Import|Held|14'), first('row'), rows('Import|Gone|16', 'Import|Held|14'), 0],
    [rows('Import|Open|12', 'Import|Held|14'), first('row'), rows('Export|Gone|12', 'Import|Held|14'), 0],
    [rows('Import|Open', 'Import|Held'), first('row'), rows('Import|Gone', 'Import|Held'), 1],
    [rows('Import|Open', 'Import|Held'), first('row'), rows('Import|Held', 'Import|Held'), 2],
    [rows('Import|Open', 'Import|Held'), first('row'), rows('Import|Late'), 0],
    [rows('Import|Open', 'Import|Held'), first('row'), rows('Import|Held', 'Export|Held'), 0],
    [card('Import|Open', 'Import|Held'), first('button'), card('Import|Gone', 'Import|Held'), 1],
    [card('Import|Open', 'Import|Held'), first('button'), card('Import|Held'), 0],
    // It is gone, and what is there says another name.
    [rows('Milk|Open', 'Buns|Shut'), first('row'), rows('Buns|Shut'), 0],
    [rows('Order 1|Open', 'Order 2|Shut'), first('row'), rows('Order 2|Shut'), 0],
    [rows('Milk|pink', 'Buns|pink teal'), first('row'), rows('Buns|pink teal'), 0],
    [rows('Milk|Open'), first('row'), rows('Buns|Open'), 0],
    [card('Milk|Open', 'Buns|Shut'), first('button'), card('Buns|Shut'), 0],
    // An id tells it alone.
    [
      rows('Milk|Open').replace('<tr>', '<tr id="m">'),
      first('row'),
      rows('Milk|Gone').replace('<tr>', '<tr id="n">'),
      0,
    ],
    [
      card('Milk|Open', 'Buns|Shut').replace('class', 'id="m" class'),
      first('button'),
      card('Milk|Gone', 'Buns|Shut').replace('class', 'id="n" class'),
      0,
    ],
    // Another like it came since, where it stood and not elsewhere, in sight and not out of it.
    [list('Milk'), first('listitem'), list('Milk', 'Milk'), 2],
    [
      list('Milk').replace('<li', '<li data-testid="item"'),
      first('listitem'),
      list('Milk', 'Milk').replaceAll('<li', '<li data-testid="item"'),
      2,
    ],
    [list('Milk').replace('<li', '<li id="m"'), first('listitem'), list('Milk', 'Milk'), 0],
    [list('Milk') + OLD, first('listitem'), list('Buns') + OLD, 0],
    [list('Milk') + OLD, first('listitem'), OLD, 0],
    [list('Milk', 'Milk'), first('listitem'), list('Milk').replace('<li', '<li hidden'), 0],
    [list('Milk', 'Milk'), first('listitem'), list('Milk'), 1],
  ] as [string, (n: SNode) => boolean, string, number][]) {
    const [before, after] = [page(was), page(now)];
    const kept = before.nodes.find(which)!;
    // Named by its place alone, and so is each box it was looked for in.
    const led = [];
    for (let e: Element | null = kept.el; e; e = e.parentElement)
      if (e === kept.el || e.matches('tr, li, .card')) led.push({ el: e, words: [] });
    const id = identityOf(before, kept.ref, { led });
    const got = [pointedTo(after, id).is ? 'it' : 'none', mayBe(after, id).length];
    if (got.join() !== `none,${so}`) wrong.push(`${was}\n    ${now}\n    is ${got}, not ${so}`);
  }
  assert.deepEqual(wrong, []);
});

test('a button names its row only where nothing else of it does', () => {
  const at = (more: string) =>
    page(`<table><tbody><tr>${cells('Import', 'Held')}<td></td></tr><tr>${cells('Export', 'Open', more)}</tr>
      <tr>${cells('Import', 'Open')}<td></td></tr></tbody></table>`);
  const [before, after] = [at(b('Retry')), at('')];
  const row2 = before.nodes.filter((n) => n.role === 'row')[1]!;
  assert.match(pointedTo(after, identityOf(before, row2.ref)).is?.text ?? '', /Export/);
});

test('what holds a good part of the page is not read as a neighbour of a button', () => {
  const beside = (n: number) => {
    const s = page(`<div><button>Edit</button><button>Copy</button><p>${'<i>x</i>'.repeat(n)}</p></div>`);
    const edit = s.nodes.find((y) => y.name === 'Edit')!;
    return identityOf(s, edit.ref).fingerprint.amid!.steps[0]!.all.map((is) => /:$/.test(is));
  };
  assert.deepEqual(
    [beside(9), beside(400)],
    [
      [false, false, false],
      [false, false, true],
    ],
  );
});
