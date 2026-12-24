// The words a person reads on a page: what is drawn, in the window and by scrolling, with what fields
// hold; nothing of a closed dialog, a closed list's options or what only a screen reader says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calledWithout,
  heldRead,
  holdRead,
  pageWords,
  query,
  type SNode,
  Snapshot,
  type SnapshotFile,
  wordsRead,
} from './index.ts';
import { wordsIn } from './query.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const taken = (body: string, kind: 'browser' | 'desktop' = 'browser') =>
  new Snapshot({
    v: 1,
    kind,
    viewport: { width: 800, height: 600 },
    html: `<html data-pb-page-scroll="0,0,800,2000,800,600"><head><title>Tab</title></head><body data-pb-box="0,0,800,2000">${body}</body></html>`,
  });
const words = (body: string, kind?: 'browser' | 'desktop') => pageWords(taken(body, kind));
const box = (y: number, w = 200, h = 20) => `data-pb-box="0,${y},${w},${h}"`;

test('what is drawn is read, in the window and by scrolling', () => {
  assert.deepEqual(words(`<h1 ${box(0)}>Orders</h1><p ${box(40)}>Two are <b ${box(40)}>open</b>.</p>`), {
    text: 'Orders Two are open.',
  });
  assert.deepEqual(words(`<p ${box(0)}>Top</p><p ${box(900)}>The end</p>`), {
    text: 'Top',
    beyond: 'The end',
  });
});

test('words are joined and kept apart as they are drawn', () => {
  const at = (x: number, w: number) => `data-pb-box="${x},0,${w},20"`;
  assert.equal(words(`<button ${at(0, 40)}>One</button><button ${at(40, 40)}>Two</button>`).text, 'One Two');
  assert.equal(words(`<span ${at(0, 40)}>Name</span><span ${at(60, 40)}>Ada</span>`).text, 'Name Ada');
  assert.equal(words(`<span ${at(0, 40)}>Sek</span><b ${at(40, 40)}>ret</b>`).text, 'Sekret');
});

test('what is in the page and nobody sees is not read', () => {
  const closed = `<dialog data-pb-display="none"><p>Internal Server Error</p></dialog>`;
  const reader = `<span data-pb-clipped="1" ${box(0, 1, 1)}>Skip to the content</span>`;
  const list = `<select ${box(40)} data-pb-value="Small"><option selected>Small</option><option>Large</option></select>`;
  const folded = `<details ${box(80)}><summary ${box(80)}>More</summary><p>Inside</p>Loose</details>`;
  assert.deepEqual(
    words(`${closed}${reader}${list}${folded}<button ${box(120)} aria-label="Close">×</button>`),
    {
      text: 'Small More ×',
    },
  );
});

test('a field is read as it shows, and dots are no words', () => {
  const input = (attrs: string) => `<input ${box(0)} ${attrs}>`;
  assert.equal(words(input('data-pb-value="Ada" placeholder="Name"')).text, 'Ada');
  assert.equal(words(input('data-pb-value="" placeholder="Name"')).text, 'Name');
  // A date's field shows parts of the browser's own, and no prompt.
  assert.equal(words(input('type="date" data-pb-value="" placeholder="Pick a day"')).text, '');
  assert.equal(words(input('type="submit" value="Pay now"')).text, 'Pay now');
  assert.equal(words(`<textarea ${box(0)}>Two\nlines</textarea>`).text, 'Two lines');
  for (const type of ['password', 'checkbox', 'range'])
    assert.equal(words(input(`type="${type}" data-pb-value="7" placeholder="Seven"`)).text, '');
  // A password box says what it asks for until something is typed, and a Text is called by that.
  const prompt = 'type="password" placeholder="Your password" data-pb-id="n1"';
  const called = (value: string) => {
    const shown = value ? '' : 'Your password';
    const snap = taken(input(`${prompt} data-pb-value="${value}" data-pb-shown="${shown}"`));
    return [pageWords(snap).text, wordsIn(snap, snap.node('n1')).filter(Boolean)];
  };
  assert.deepEqual(called(''), ['Your password', ['Your password', 'Your password']]);
  assert.deepEqual(called('******'), ['', []]);
  // One whose style draws them so holds what it does, and shows as little.
  const card =
    '<input data-pb-id="n1" data-pb-box="0,0,90,20" data-pb-dots="1" data-pb-value="4111" data-pb-shown="">';
  const snap = taken(card);
  assert.deepEqual([pageWords(snap).text, wordsIn(snap, snap.node('n1')).filter(Boolean)], ['', []]);
});

test("an app's control is read by its name, where a page's label for a screen reader is not", () => {
  const button = `<button ${box(0)} aria-label="Save"></button>`;
  assert.equal(words(button, 'desktop').text, 'Save');
  assert.equal(words(button).text, '');
});

test('a page that was stored says of a place what showed in it, and of a shut part all it holds', () => {
  const s = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html:
      '<section id="o"><h2>Order</h2><div id="h" data-pb-display="none">Payment <b>refused</b></div>' +
      '<details id="d"><summary>More</summary><p>Refund</p>Loose</details>' +
      '<div data-pb-hidden="1">Faded<i data-pb-hidden="0">Lit</i></div><p data-pb-inkless="1">Clear</p></section>' +
      '<details id="l"><summary>More</summary>Loose</details><div id="c">Seen<p data-pb-inkless="1">Clear</p></div>' +
      '<select id="s"><option>Red</option><option data-pb-display="none">Blue</option></select>' +
      '<div role="tablist"><button role="tab" aria-selected="false" aria-controls="t">Two</button></div>' +
      '<div role="tabpanel" id="t" data-pb-display="none"><p id="p">Refund <i data-pb-display="none">not</i> denied</p></div>',
  });
  const text = (id: string) => s.byEl.get(s.doc.getElementById(id)!)?.text;
  assert.equal(text('o'), 'Order More Lit');
  assert.equal(text('d'), 'More');
  assert.equal(text('h'), 'Payment refused');
  // Words right in a shut part, and in no colour, with nothing else out of sight beside them.
  assert.equal(text('l'), 'More');
  assert.equal(text('c'), 'Seen');
  // A list says its options, those that are taken out of it too.
  assert.equal(text('s'), 'Red Blue');
  // What is still to be opened says what shows once it is.
  assert.equal(text('p'), 'Refund denied');
});

test('a list shut says of what it stands in the option it shows', () => {
  const cell = (more: string) =>
    taken(
      `<div role="cell" ${box(0)}><select ${box(0)} ${more}><option>Open</option><option selected>Shut</option></select></div>`,
    ).nodes.find((n) => n.role === 'cell')?.text;
  assert.equal(cell(''), 'Shut');
  assert.equal(cell('data-pb-display="none"'), '');
});

test('a page read as drawn says what nobody sees in nothing round it', () => {
  const file: SnapshotFile = {
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: `<body data-pb-id="b" ${box(0)}><p data-pb-id="p" ${box(0)}>total<i data-pb-id="i" data-pb-clipped="1" ${box(0, 1, 1)}>pounds</i> <b data-pb-id="n" ${box(0)}>12</b></p><div data-pb-id="d" ${box(40)}><i data-pb-id="g" data-pb-display="none">gone</i></div></body>`,
  };
  const drawn = Object.entries({ b: 'TOTAL pounds 12', p: 'TOTAL pounds 12', i: 'pounds', n: '12' });
  const asked: string[][] = [];
  const less = (away: ReadonlySet<string>): [string, string][] => {
    asked.push([...away]);
    return ['b', 'p'].map((ref) => [ref, 'TOTAL 12']);
  };
  holdRead(file, { values: new Map(), drawn: new Map(drawn), less });
  const texts = (s: Snapshot) => ['b', 'p', 'i', 'n', 'd', 'g'].map((ref) => s.node(ref).text);
  const seen = ['TOTAL 12', 'TOTAL 12', 'pounds', '12', '', 'gone'];
  assert.deepEqual(texts(new Snapshot(file)), seen);
  // Asked once, of what is drawn and not seen; the read is let go, and says the same from then on.
  assert.deepEqual(asked, [['i']]);
  assert.equal(heldRead(file)?.less, undefined);
  assert.deepEqual(texts(new Snapshot(file)), seen);
});

test('the words of one element are those that are seen, and without a part of it where one is named', () => {
  const snap = taken(`<label ${box(0)}>Phone<i data-pb-display="none"> hidden help</i>
    <span data-pb-clipped="1" ${box(0, 1, 1)}> (required)</span><b ${box(0)}> at work</b></label>
    <button ${box(40)}>Delete<i data-pb-clipped="1" ${box(40, 1, 1)}> order 5</i></button>`);
  const one = (tag: string) => snap.nodes.find((n) => n.tag === tag) as SNode;
  assert.equal(wordsRead(snap, one('label').el), 'Phone at work');
  assert.equal(wordsRead(snap, one('label').el, 'b'), 'Phone');
  assert.equal(calledWithout(snap, one('button')), 'Delete');
});

test('a placeholder that no person sees calls nothing and is no word of the page', () => {
  const snap = taken(`<input id="a" ${box(0)} placeholder="Unseen" data-pb-words="" data-pb-shown="">
    <input id="b" ${box(40)} placeholder="Seen" data-pb-shown="Seen">
    <input id="c" ${box(80)} placeholder="Past" data-pb-words="">
    <label for="d" ${box(120)}>Kept</label><input id="d" ${box(120)} placeholder="Kept" data-pb-words="" data-pb-shown="Kept">`);
  const found = (name: string) =>
    query(snap, `the "${name}" Textbox`, { mode: 'human' }).map((m) => snap.node(m.ref).el.id);
  assert.deepEqual(found('Unseen'), []);
  assert.deepEqual(found('Seen'), ['b']);
  assert.deepEqual(found('Past'), [], 'a page of the past notes no words shown');
  assert.deepEqual(found('Kept'), ['d'], 'its label says the same');
  assert.equal(pageWords(snap).text, 'Seen Kept');
});

test('a button with nothing on it but words for a screen reader is an Icon Button', () => {
  const snap =
    taken(`<button id="a" ${box(0)} data-pb-shown=""><svg></svg><i data-pb-clipped="1" ${box(0, 1, 1)}>Open menu</i></button>
    <button id="b" ${box(40)} data-pb-shown="Save order 5">Save<i data-pb-clipped="1" ${box(40, 1, 1)}> order 5</i></button>`);
  const found = (q: string) => query(snap, q, { mode: 'human' }).map((m) => snap.node(m.ref).el.id);
  assert.deepEqual(found('the "Open menu" Icon Button'), ['a']);
  assert.deepEqual(found('the "Open menu" Button'), []);
  assert.deepEqual(found('the "Save order 5" Button'), ['b']);
  assert.deepEqual(found('the "Save order 5" Icon Button'), []);
});

test('a control is called by what a person reads on it, less what is said to a screen reader in between', () => {
  const away = `data-pb-clipped="1" ${box(0, 1, 1)}`;
  const snap =
    taken(`<button id="a" ${box(0)} data-pb-shown="Mail 4 unread messages">Mail <b ${box(0)}>4 <i ${away}>unread messages</i></b></button>
    <label for="b" ${box(40)}>I agree to the <a href="#" ${box(40)}>terms<i ${away}> of use</i></a></label>
    <input type="checkbox" id="b" ${box(40)} data-pb-shown="I agree to the terms of use">`);
  const found = (q: string) => query(snap, q, { mode: 'human' }).map((m) => snap.node(m.ref).el.id);
  assert.deepEqual(found('the "Mail 4" Button'), ['a']);
  assert.deepEqual(found('the "Mail 5" Button'), []);
  assert.deepEqual(found('the "I agree to the terms" Checkbox'), ['b']);
});
