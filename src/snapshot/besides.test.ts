// Which field words name by where they stand, asked of stored trees: with no boxes to go by, in an
// app's window, and in one box of many fields.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { query, Snapshot, type SnapshotFile } from './index.ts';
// A description in words is read by the project's grammar, which the steps module hands in.
import '../steps/index.ts';

const page = (html: string, kind: SnapshotFile['kind'] = 'browser') =>
  new Snapshot({ v: 1, kind, viewport: { width: 800, height: 600 }, html });
/** The elements a description finds, each by its id. */
const ids = (s: Snapshot, q: string) =>
  query(s, q).map((m) => s.node(m.ref).el.getAttribute('id') ?? s.node(m.ref).tag);

test('with no boxes, the order tells which field words name, and a label keeps its field', () => {
  const s = page(
    `<div><label>Name <input id="name"></label><span>Price</span><input id="price"></div><p>Total</p>`,
  );
  assert.deepEqual(ids(s, 'the "Name" Textbox'), ['name']);
  assert.deepEqual(ids(s, 'every "Price" Textbox'), ['price']);
  const labelled = page(
    `<form><label for="a">Name</label><input id="a"><span id="l">Amount</span><input id="b" aria-labelledby="l"></form><p>Total</p>`,
  );
  assert.deepEqual(ids(labelled, 'the "Name" Textbox'), ['a']);
  assert.deepEqual(ids(labelled, 'the "Amount" Textbox'), ['b']);
  assert.deepEqual(ids(labelled, 'every "Total" Textbox'), []);
});

test('a label with nothing to read on it names nothing, so the words beside the field do', () => {
  const s = page(`<div>Pen <label for="pen">*</label><input type="checkbox" id="pen"></div>
    <div>Ink <label><input type="checkbox" id="ink"><i class="material-icons">check</i></label></div>`);
  assert.deepEqual(ids(s, 'the "Pen" Checkbox'), ['pen']);
  assert.deepEqual(ids(s, 'the "Ink" Checkbox'), ['ink']);
  // A number is a label where the page says it is one.
  const years = page('<div>Year <label for="y">2027</label><input type="checkbox" id="y"></div><p>Price</p>');
  assert.deepEqual(ids(years, 'the "2027" Checkbox'), ['y']);
  assert.deepEqual(ids(years, 'every "Year" Checkbox'), []);
});

test("in an app's window a control is called by its name, and one with none by the words beside it", () => {
  const box = (x: number, y: number, w: number) => `data-pb-box="${x},${y},${w},20"`;
  const s = page(
    `<pb-window role="window" aria-label="Orders" data-pb-box="0,0,400,200">
      <pb-text ${box(10, 10, 60)}>Full name</pb-text>
      <pb-edit id="name" role="textbox" aria-label="Full name" ${box(100, 10, 200)}></pb-edit>
      <pb-checkbox id="agree" role="checkbox" aria-label="I agree" ${box(10, 40, 80)}></pb-checkbox>
      <pb-text ${box(10, 70, 60)}>Colour :</pb-text>
      <pb-combobox id="colour" role="combobox" ${box(100, 70, 160)}></pb-combobox>
      <pb-text ${box(10, 100, 60)}>Louder</pb-text>
      <pb-slider id="volume" role="slider" aria-label="Volume" ${box(100, 100, 160)}></pb-slider>
      <pb-text ${box(10, 170, 60)}>Status</pb-text>
    </pb-window>`,
    'desktop',
  );
  assert.deepEqual(ids(s, 'every "Full name" Textbox'), ['name']);
  assert.deepEqual(ids(s, 'the "I agree" Checkbox'), ['agree']);
  assert.deepEqual(ids(s, 'the "Colour" Dropdown'), ['colour']);
  assert.deepEqual(ids(s, 'the "Colour :" Dropdown'), ['colour']);
  assert.deepEqual(ids(s, 'the "Volume" Slider'), ['volume']);
  assert.deepEqual(ids(s, 'every "Louder" Slider'), []);
  for (const other of ['"Status" Textbox', '"Status" Checkbox', '"Status" Dropdown', '"Full name" Dropdown'])
    assert.deepEqual(ids(s, `every ${other}`), [], other);
});

test('one box of a thousand fields is read in proportion to its size', () => {
  const at = (x: number, y: number, w: number) => `data-pb-box="${x},${y},${w},20"`;
  const time = (n: number) => {
    const rows = Array.from(
      { length: n },
      (_, i) => `<span ${at(0, i * 24, 100)}>Pen ${i}</span><input id="f${i}" ${at(110, i * 24, 100)}>`,
    );
    const s = page(`<div data-pb-box="0,0,400,${n * 24}">${rows.join('')}</div>`);
    ids(s, 'the "Pen 1" Textbox');
    const from = performance.now();
    assert.deepEqual(ids(s, `the "Pen ${n - 1}" Textbox`), [`f${n - 1}`]);
    return performance.now() - from;
  };
  time(100);
  const [few, many] = [Math.min(time(250), time(250)), Math.min(time(1000), time(1000))];
  assert.ok(many < few * 16 + 100, `${many.toFixed(0)} ms against ${few.toFixed(0)} ms`);
});
