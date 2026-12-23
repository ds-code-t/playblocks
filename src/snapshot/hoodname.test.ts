// What names an element for an agent: a name only a screen reader hears is told as one, in the outline
// and in a refusal, and the words of a message, a dialog and a field are told whole and to the right one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutName, outlineLines, queryOne, Snapshot, thingQuery } from './index.ts';
import '../steps/index.ts';

const page = (html: string) =>
  new Snapshot({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html });
const lines = (s: Snapshot, mode?: 'human' | 'full') =>
  outlineLines(s, { fp: false, ...(mode ? { mode } : {}) });

test('a name a person does not read is told after what is read there, and a refusal by it says so', () => {
  const s =
    page(`<button data-pb-id="n1" aria-label="Close" data-pb-shown="×" data-pb-box="0,0,20,20">×</button>
    <a data-pb-id="n2" href="#" aria-label="Read more about bikes" data-pb-shown="Read more" data-pb-box="30,0,80,20">Read more</a>
    <input data-pb-id="n3" aria-label="Quantity" data-pb-shown="" data-pb-box="120,0,80,20">
    <button data-pb-id="n4" aria-label="Save" data-pb-shown="\uE161 Save" data-pb-box="210,0,60,20">Save</button>
    <a data-pb-id="n7" href="#" data-pb-shown="Read as drawn" data-pb-box="0,70,60,40">Read <b>as
      drawn</b></a>
    <button data-pb-id="n8" data-pb-shown="" data-pb-box="0,120,20,20"><i></i><span class="away">Bin</span></button>
    <label data-pb-id="n9" for="q" data-pb-clipped="1" data-pb-box="0,150,1,1">Find</label>
    <input data-pb-id="n10" id="q" data-pb-shown="" data-pb-box="0,150,80,20">
    <label data-pb-id="n5" data-pb-box="0,40,40,20">Town <input data-pb-id="n6" aria-label="Town" data-pb-shown="Town" data-pb-box="50,40,80,20"></label>`);
  assert.deepEqual(lines(s), [
    'n1 button "×" (named "Close" under the hood)',
    'n2 link "Read more" (named "Read more about bikes" under the hood)',
    'n3 textbox "Quantity" (under the hood)',
    'n4 button "Save"',
    'n7 link "Read as drawn"',
    'n8 button "Bin" (under the hood)',
    'n10 textbox "Find" (under the hood)',
    'n5 text "Town"',
    'n6 textbox "Town"',
  ]);
  // With full access the name is one like any other.
  assert.equal(lines(s, 'full')[0], 'n1 button "Close"');
  assert.throws(
    () => queryOne(s, 'the "Close" Button'),
    (e: { possibleCause?: string }) => /only an aria-label .*; n1 shows "×"$/.test(e.possibleCause ?? ''),
  );
  assert.equal(queryOne(s, 'the "×" Button').ref, 'n1');
  // A desktop's capture notes no words shown: its names are what is there.
  const app = new Snapshot({
    v: 1,
    kind: 'desktop',
    viewport: { width: 800, height: 600 },
    html: '<pb-window data-pb-box="0,0,800,600"><button data-pb-id="n1" aria-label="Close" data-pb-box="0,0,20,20"></button></pb-window>',
  });
  assert.ok(lines(app).includes('n1 button "Close"'));
});

test('an alert has its words, and so has a part called something else', () => {
  const s = page(`<p data-pb-id="n1" role="alert" data-pb-box="0,0,200,20">Not saved: quota</p>
    <div data-pb-id="n2" role="dialog" aria-label="Sure" data-pb-box="0,30,200,60">Really delete it?
      <button data-pb-id="n3" data-pb-shown="Yes" data-pb-box="0,60,40,20">Yes</button></div>`);
  assert.deepEqual(lines(s), [
    'n1 alert "Not saved: quota"',
    'n2 dialog "Sure" says "Really delete it?"',
    '# Sure',
    'n3 button "Yes"',
  ]);
});

test('a label that says whose it is names no field beside that one', () => {
  const s = page(`<label data-pb-id="n1" for="city" data-pb-box="0,0,40,20">City</label>
    <input data-pb-id="n2" id="city" data-pb-shown="City" data-pb-box="45,0,60,20">
    <input data-pb-id="n3" placeholder="ZIP code" data-pb-shown="ZIP code" data-pb-box="110,0,60,20">
    <label data-pb-id="n4" for="native" data-pb-box="0,40,60,20">Country</label>
    <select id="native" data-pb-display="none"></select>
    <div data-pb-id="n5" role="combobox" data-pb-shown="" data-pb-box="65,40,80,20"></div>`);
  assert.deepEqual(lines(s).slice(1, 3), ['n2 textbox "City"', 'n3 textbox "ZIP code"']);
  // One of a field nobody sees names the list drawn for it.
  assert.match(lines(s).at(-1)!, /^n5 combobox "Country" /);
});

test('a name too long for its line ends with …, and a refusal by it gives the whole one', () => {
  const long =
    'Trains in the north stand still for a third day as the snow keeps falling, and roads are closed';
  const s = page(`<a data-pb-id="n1" href="#" data-pb-shown="${long}" data-pb-box="0,0,600,20">${long}</a>
    <a data-pb-id="n2" href="#" data-pb-shown="Trains…" data-pb-box="0,30,80,20">Trains…</a>`);
  const [line, short] = lines(s);
  assert.equal(line, `n1 link "${long.slice(0, 80)}…"`);
  assert.equal(short, 'n2 link "Trains…"', "a page's own dots stay as they are");
  const cut = /^the name is cut short: the page has "Trains in .* roads are closed"$/;
  for (const name of [`${long.slice(0, 80)}…`, long.slice(0, 80)])
    assert.throws(
      () => queryOne(s, `the "${name}" Link`),
      (e: { possibleCause?: string }) => cut.test(e.possibleCause ?? ''),
      name,
    );
  assert.equal(queryOne(s, `the "${long}" Link`).ref, 'n1');
  assert.equal(queryOne(s, 'the "Trains…" Link').ref, 'n2');
});

test('a name the page cuts itself is whole, and one nobody reads is told as that', () => {
  const words =
    'Trains in the north stand still for a third day as the snow keeps falling, and roads are closed';
  const cut = `${words.slice(0, 78)}…`;
  const asks = (html: string) =>
    cutName(
      page(html),
      thingQuery({ category: 'Text', text: cut, exact: true, states: [], context: [] }),
      true,
    );
  const whole = `<h2 data-pb-id="n1" data-pb-box="0,0,600,20">${words}</h2>`;
  assert.match(asks(whole) ?? '', /^the name is cut short: the page has "Trains/);
  assert.equal(asks(`${whole}<p data-pb-id="n2" data-pb-box="0,30,600,20">${cut}</p>`), undefined);
  assert.match(
    asks(
      `<a data-pb-id="n1" href="#" aria-label="${words}" data-pb-shown="" data-pb-box="0,0,20,20"><svg></svg></a>`,
    ) ?? '',
    /^the name is cut short, and the whole of it is read by nobody: .*aria-label/,
  );
});
