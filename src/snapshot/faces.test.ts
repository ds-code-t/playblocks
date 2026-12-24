// What a page draws over an input it leaves in sight: the input's own drawing, or something that covers it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pressOn, Snapshot, type SnapshotFile, unreached } from './index.ts';

const file = (body: string): SnapshotFile => ({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<html data-pb-id="n1" data-pb-box="0,0,800,600"><body data-pb-id="n2" data-pb-box="0,0,800,600">${body}</body></html>`,
});
const box = (id: string, at = '20,10,16,16') => `data-pb-id="${id}" data-pb-box="${at}"`;
/** A box over which something lies: `by`, in full, and `more` of what the read says. */
const input = (by: string, more = 'data-pb-hit="0"') =>
  `<input type="checkbox" ${box('in')} ${more} data-pb-veil="1" data-pb-cover="${by}">`;
/** How the input stands, and where a press on it goes. */
const told = (body: string) => {
  const snap = new Snapshot(file(body));
  const { level, cover, taker } = snap.node('in');
  const { ref, spot } = pressOn(snap, snap.node('in'));
  return [level, cover ?? taker, ref, ...(spot ? [spot.x, spot.y] : [])];
};

test('what is drawn over an input in its label, or takes its click, is the input', () => {
  const label = (inside: string, more = 'data-pb-hit="5" data-pb-veil="0"') =>
    `<label ${box('lab', '10,5,100,30')} ${more}>${inside}Agree</label>`;
  const drawn = `<i ${box('i')}></i>`;
  assert.deepEqual(told(label(input('i') + drawn)), ['visible', undefined, 'i']);
  // The whole of a picture, not the line of it that lies there.
  const picture = `<span ${box('all')}><svg ${box('svg')}><path ${box('line')} d="M0 0h9"></path></svg></span>`;
  assert.deepEqual(told(label(input('line') + picture)), ['visible', undefined, 'all']);
  // By the style of the label, or of what has no size: the label, where the input stands.
  assert.deepEqual(told(label(input('lab'))), ['visible', undefined, 'lab', 18, 13]);
  assert.deepEqual(told(label(`${input('i')}<i data-pb-id="i"></i>`)), ['visible', undefined, 'lab', 18, 13]);
  // One the pointer goes through leaves the press to the input.
  assert.deepEqual(told(label(input('i', 'data-pb-hit="5"') + drawn)), ['visible', undefined, 'in']);
  // With no label, what is clicked itself.
  const beside = (more = '') => `<p ${box('p', '0,0,200,40')}>${input('i')}<i ${box('i')} ${more}></i></p>`;
  assert.deepEqual(told(beside('data-pb-click="1"')), ['visible', undefined, 'i']);
  assert.deepEqual(told(beside()), ['reachable', 'i', 'in']);
});

test('what lies over an input and is none of it covers it, and so does a sheet over its drawing', () => {
  const words = (more: string) =>
    `<div ${box('sheet', '0,0,800,600')}></div><label ${box('lab', '10,5,100,30')} ${more}>`;
  const seen = 'data-pb-hit="5" data-pb-veil="0"';
  // A small square of the page, beside the label.
  const square = `<b ${box('b')}></b>`;
  assert.deepEqual(told(`${words(seen)}${input('b')}Agree</label>${square}`), ['reachable', 'b', 'in']);
  // A sheet over the drawing: one that dims the words dims it, a clear one takes the click alone.
  const under = input('i', 'data-pb-hit="0" data-pb-taker="sheet"');
  const dimmed = 'data-pb-hit="0" data-pb-veil="0.7" data-pb-cover="sheet"';
  const drawn = `<i ${box('i')}></i>Agree</label>`;
  assert.deepEqual(told(words(dimmed) + under + drawn), ['reachable', 'sheet', 'i']);
  assert.deepEqual(told(words(seen) + under + drawn), ['visible', 'sheet', 'i']);
  // The same where the label stands somewhere else, and the drawing takes the click itself.
  const apart = (more: string) =>
    `<div ${box('sheet', '0,0,800,600')}></div><p ${box('p', '0,0,200,40')}>${under.replace('type', 'id="c" type')}<i ${box('i')} data-pb-click="1"></i></p><label for="c" ${box('lab', '300,5,100,30')} ${more}>Agree</label>`;
  assert.deepEqual(told(apart(dimmed)), ['reachable', 'sheet', 'i']);
  assert.deepEqual(told(apart(seen)), ['visible', 'sheet', 'i']);
  // A link in the label goes its own way.
  const link = `<a href="#t" ${box('a', '15,5,90,30')}>Terms</a>`;
  assert.deepEqual(told(`${words(seen)}${input('a')}${link}</label>`), ['reachable', 'a', 'in']);
});

/** Where on a row of these cells, 200 wide, a press goes; nothing for its middle. */
const onRow = (cells: string) => {
  const snap = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 400, height: 200 },
    html: `<body data-pb-box="0,0,400,200"><table data-pb-box="0,0,400,20"><tr data-pb-id="r" data-pb-box="40,2,200,20">${cells}</tr></table></body>`,
  } as SnapshotFile);
  return pressOn(snap, snap.node('r')).spot;
};

test('a row whose middle falls between two of its cells is pressed on the one nearest to it', () => {
  const apart = '<td data-pb-box="40,2,20,20">A</td><td data-pb-box="160,2,80,20">Milk</td>';
  assert.deepEqual(onRow(apart), { x: 160, y: 10 });
  // Where a cell stands there, a press goes to the middle, as on anything else.
  assert.equal(
    onRow('<td data-pb-box="40,2,20,20">A</td><td data-pb-box="100,2,140,20">Milk</td>'),
    undefined,
  );
});

test('a row is pressed where nothing that stands in it takes the press', () => {
  const cell = (at: string, inside: string, more = '') => `<td data-pb-box="${at}" ${more}>${inside}</td>`;
  const go = (at: string, tag = 'button') => `<${tag} data-pb-box="${at}">Delete</${tag}>`;
  // Two cells as near as each other, a button in the middle of the first.
  const halves = (first: string, more = '') =>
    onRow(cell('40,2,99,20', first, more) + cell('141,2,99,20', 'Ada'));
  assert.deepEqual(halves('A-1'), { x: 49.5, y: 10 });
  assert.deepEqual(halves(go('70,4,39,16')), { x: 150.5, y: 10 });
  assert.deepEqual(
    halves('A-1', 'data-pb-click="1"'),
    { x: 150.5, y: 10 },
    'the cell takes the click itself',
  );
  assert.deepEqual(
    halves(go('42,4,20,16')),
    { x: 49.5, y: 10 },
    'the button is beside the middle of the cell',
  );
  // The middle of the row on a button in the cell there.
  const thirds = (...inside: string[]) =>
    onRow(inside.map((x, i) => cell(`${40 + i * 67},2,66,20`, x)).join(''));
  assert.deepEqual(thirds('Ada', go('120,4,40,16'), 'Rome'), { x: 33, y: 10 });
  assert.equal(thirds('Ada', go('108,4,20,16'), 'Rome'), undefined);
  // A press on something in each: it goes where it would.
  const all = [go('42,2,62,20', 'a href="#"'), go('109,2,62,20'), go('176,2,62,20')];
  assert.equal(thirds(...all), undefined);
  // A checkbox the page draws itself takes the press on what is drawn for it.
  const drawn =
    '<label data-pb-box="70,4,39,16"><input type="checkbox" data-pb-box="70,4,0,0" data-pb-hidden="opacity"><i data-pb-box="80,4,16,16"></i></label>';
  assert.deepEqual(halves(drawn), { x: 150.5, y: 10 });
  // A label hands the press to its field, and a frame or a player with keys keeps it; one of no field does not.
  const on = (tag: string, more = '', inside = '') =>
    `<${tag} ${more} data-pb-box="70,4,39,16">${inside}</${tag.split(' ')[0]}>`;
  for (const [taker, why] of [
    [on('label', '', '<input type="checkbox" data-pb-box="70,4,9,9">Active'), 'a label round its box'],
    [on('label', 'for="b"', 'Active'), 'a label beside its box'],
    [on('iframe'), 'a frame'],
    [on('video', 'controls'), 'a player'],
  ])
    assert.deepEqual(halves(taker!), { x: 150.5, y: 10 }, why);
  for (const nothing of [on('label', '', 'Active'), on('video')])
    assert.deepEqual(halves(nothing), { x: 49.5, y: 10 });
  // A button that begins right at the middle of a cell has it: boxes are told to the pixel.
  assert.deepEqual(halves(go('90,4,20,16')), { x: 150.5, y: 10 });
});

test('a row of a grid drawn with no table is pressed as one of a table is', () => {
  const grid = (...cells: string[]) => {
    const snap = new Snapshot(
      file(
        `<div role="grid"><div role="row" data-pb-id="r" data-pb-box="40,2,210,20">${cells
          .map((x, i) => `<div><div role="gridcell" data-pb-box="${40 + i * 70},2,60,20">${x}</div></div>`)
          .join('')}</div></div>`,
      ),
    );
    return pressOn(snap, snap.node('r')).spot;
  };
  const go = (at: string) => `<button data-pb-box="${at}">Delete</button>`;
  assert.equal(grid('Ada', 'Admin', 'Rome'), undefined);
  assert.deepEqual(grid('Ada', go('120,4,50,16'), 'Rome'), { x: 170, y: 10 });
  assert.deepEqual(grid('Ada', go('120,4,50,16'), go('185,4,50,16')), { x: 30, y: 10 });
  // The row itself takes a press between two of its cells.
  assert.equal(grid('Ada', 'Admin'), undefined);
  // Something takes it in each.
  assert.equal(grid(go('45,4,50,16'), go('115,4,60,16'), go('185,4,50,16')), undefined);
});

test('no pointer gets to what is not drawn, cut away or off the page; to what only looks like nothing one does', () => {
  const why = (more: string, at = '20,10,80,20') =>
    unreached(
      new Snapshot(file(`<div><button data-pb-id="b" data-pb-box="${at}" ${more}>Go</button></div>`)).node(
        'b',
      ),
    );
  assert.equal(why(''), undefined);
  assert.equal(why('data-pb-display="none"'), 'display none');
  assert.equal(why('data-pb-hidden="1"'), 'visibility hidden');
  assert.equal(why('data-pb-clipped="1"'), 'clipped to nothing');
  assert.equal(why('', '20,10,0,0'), 'no size');
  assert.equal(why('', '-900,10,80,20'), 'off the page');
  assert.equal(why('data-pb-opacity="0"'), undefined);
  // See-through as well, it is where it is.
  assert.equal(why('data-pb-opacity="0" data-pb-clipped="1"'), 'clipped to nothing');
  assert.equal(why('data-pb-opacity="0"', '20,10,0,0'), 'no size');
  assert.equal(why('data-pb-opacity="0"', '-900,10,80,20'), 'off the page');
});
