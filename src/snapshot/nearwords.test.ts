// What a control that nothing names is called by the words near it, asked of stored trees: whose the words
// are, which of several a person says first, and what calls nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outline, Snapshot, type SnapshotFile } from './index.ts';

const page = (html: string, kind: SnapshotFile['kind'] = 'browser') =>
  new Snapshot({ v: 1, kind, viewport: { width: 800, height: 600 }, html });
/** What each control with an id is called. */
const names = (s: Snapshot) =>
  Object.fromEntries(
    s.nodes.filter((n) => n.el.hasAttribute('id')).map((n) => [n.el.getAttribute('id')!, n.name]),
  );
const at = (x: number, y: number, w: number, h = 20) => `data-pb-box="${x},${y},${w},${h}"`;
const tick = (id: string, x: number, y: number) => `<input type="checkbox" id="${id}" ${at(x, y, 16, 16)}>`;
const text = (words: string, x: number, y: number, w = 90) => `<span ${at(x, y, w)}>${words}</span>`;
const field = (id: string, x: number, y: number, more = '') => `<input id="${id}" ${at(x, y, 120)} ${more}>`;

test('of two boxes with their words behind them, each is called by its own', () => {
  const s = page(
    `<div ${at(0, 0, 400)}>${tick('terms', 0, 2)}${text('Accept terms', 20, 0)}${tick('news', 120, 2)}${text('Send news', 140, 0)}</div>`,
  );
  assert.deepEqual(names(s), { terms: 'Accept terms', news: 'Send news' });
  assert.match(outline(s), /checkbox "Send news" \[unchecked\] \(label n\d+\)/);
  // Words in front of their boxes: those behind the first are the second's.
  const front = page(
    `<div ${at(0, 0, 400)}>${text('Ann', 0, 0, 30)}${tick('ann', 40, 2)}${text('Bob', 70, 0, 30)}${tick('bob', 110, 2)}</div>`,
  );
  assert.deepEqual(names(front), { ann: 'Ann', bob: 'Bob' });
  // With no boxes, by the order of the page; and bare words in the box of the field.
  const bare = page('<div><input type="checkbox" id="a"> Tea <input type="checkbox" id="b"> Milk</div>');
  assert.deepEqual(names(bare), { a: 'Tea', b: 'Milk' });
  assert.deepEqual(names(page('<form>Name: <input id="n"><br>Town: <input id="t"></form>')), {
    n: 'Name',
    t: 'Town',
  });
});

test("a field is called by its column's title, else the words in front of it, else those over it", () => {
  const cell = (x: number, y: number, inside: string, tag = 'td') =>
    `<${tag} ${at(x, y, 200, 24)}>${inside}</${tag}>`;
  const table = page(`<table ${at(0, 0, 600, 72)}>
    <tr ${at(0, 0, 600, 24)}>${cell(0, 0, 'Item', 'th')}${cell(200, 0, 'Price', 'th')}${cell(400, 0, '', 'th')}</tr>
    <tr ${at(0, 24, 600, 24)}>${cell(0, 24, 'Pen')}${cell(200, 24, field('p1', 205, 26))}${cell(400, 24, tick('t1', 405, 28))}</tr>
    <tr ${at(0, 48, 600, 24)}>${cell(0, 48, 'Ink')}${cell(200, 48, field('p2', 205, 50))}${cell(400, 48, tick('t2', 405, 52))}</tr>
  </table>`);
  assert.deepEqual(names(table), { p1: 'Price', t1: 'Pen', p2: 'Price', t2: 'Ink' });
  const form = page(`<form ${at(0, 0, 600, 200)}>
    <div ${at(0, 0, 600, 20)}>${text('Town', 0, 0)}${field('town', 100, 0)}${text('no district', 230, 0)}</div>
    <div ${at(0, 40, 600, 44)}><div ${at(0, 40, 600)}>Street</div>${field('street', 0, 62)}</div>
    <div ${at(0, 100, 600, 44)}>${field('code', 0, 100)}<div ${at(0, 122, 600)}>Needed</div></div>
  </form>`);
  // Words under a box to type in are a hint or an error.
  assert.deepEqual(names(form), { town: 'Town', street: 'Street', code: '' });
});

test('words call one control, and none where they are the words of another or say how a box stands', () => {
  const row = (y: number, inside: string) => `<div ${at(0, y, 700)}>${inside}</div>`;
  const s = page(`<main ${at(0, 0, 700, 400)}>
    ${row(0, `${text('Colour', 0, 0)}<select id="colour" ${at(100, 0, 90)}><option>Red</option></select><input type="range" id="shade" ${at(200, 0, 90)}>`)}
    ${row(40, `<a href="#" ${at(0, 40, 90)}>Forgot it?</a>${field('pin', 100, 40)}`)}
    ${row(80, `${text('Dark mode', 0, 80)}${tick('dark', 100, 82)}${text('On', 120, 80, 20)}`)}
    ${row(120, `${tick('y6', 0, 122)}${text('2026', 20, 120, 40)}${tick('y7', 80, 122)}${text('2027', 100, 120, 40)}`)}
    ${row(160, `${text('*', 0, 160, 8)}${field('star', 100, 160)}`)}
  </main>`);
  const got = names(s);
  assert.deepEqual(got, {
    colour: 'Colour',
    shade: '',
    pin: '',
    dark: 'Dark mode',
    y6: '2026',
    y7: '2027',
    star: '',
  });
});

test('words far from a control do not call it, and a list drawn in place of one has its label', () => {
  const far = page(
    `<main ${at(0, 0, 700, 900)}><p ${at(0, 0, 600)}>All about us</p><div ${at(0, 400, 600)}>${field('find', 0, 400)}</div></main>`,
  );
  assert.deepEqual(names(far), { find: '' });
  const drawn = page(`<label for="own" ${at(0, 0, 60)}>Country</label>
    <select id="own" data-pb-display="none"></select><div id="drawn" role="combobox" ${at(65, 0, 80)}></div>`);
  assert.equal(names(drawn).drawn, 'Country');
});

test('a label that names a box says it of the control in the box, and of no control beside it', () => {
  const rail = (id: string, y: number, thumbs: string[]) =>
    `<label for="${id}-rail" ${at(0, y, 60)}>${id}</label><div id="${id}-rail" ${at(80, y, 200)}>${thumbs
      .map((t, i) => `<div role="slider" id="${t}" ${at(100 + i * 60, y, 12, 12)}></div>`)
      .join('')}</div>`;
  const s = page(`<main ${at(0, 0, 700, 400)}>
    <div ${at(0, 0, 700)}>${rail('Volume', 0, ['loud'])}<div role="slider" id="other" ${at(400, 0, 12, 12)}></div></div>
    <div ${at(0, 60, 700)}>${rail('Range', 60, ['low', 'high'])}</div></main>`);
  const { loud, other, low, high } = names(s);
  assert.deepEqual([loud, other, low, high], ['Volume', '', 'Range', 'Range']);
});
