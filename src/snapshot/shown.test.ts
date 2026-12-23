// The words a person reads on a page: what is drawn, in the window and by scrolling, with what fields
// hold; nothing of a closed dialog, a closed list's options or what only a screen reader says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calledWithout, pageWords, type SNode, Snapshot, wordsRead } from './index.ts';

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
  assert.equal(words(input('type="submit" value="Pay now"')).text, 'Pay now');
  assert.equal(words(`<textarea ${box(0)}>Two\nlines</textarea>`).text, 'Two lines');
  for (const type of ['password', 'checkbox', 'range'])
    assert.equal(words(input(`type="${type}" data-pb-value="7"`)).text, '');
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
      '<div data-pb-hidden="1">Faded<i data-pb-hidden="0">Lit</i></div><p data-pb-inkless="1">Clear</p></section>',
  });
  const text = (id: string) => s.byEl.get(s.doc.getElementById(id)!)?.text;
  assert.equal(text('o'), 'Order More Lit');
  assert.equal(text('d'), 'More');
  assert.equal(text('h'), 'Payment refused');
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
