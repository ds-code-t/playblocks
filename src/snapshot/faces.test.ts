// What a page draws over an input it leaves in sight: the input's own drawing, or something that covers it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pressOn, Snapshot, type SnapshotFile } from './index.ts';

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

test('a row whose middle falls between two of its cells is pressed on the one nearest to it', () => {
  const row = (cells: string) =>
    new Snapshot({
      v: 1,
      kind: 'browser',
      viewport: { width: 400, height: 200 },
      html: `<body data-pb-box="0,0,400,200"><table data-pb-box="0,0,400,20"><tr data-pb-id="r" data-pb-box="40,2,200,20">${cells}</tr></table></body>`,
    } as SnapshotFile);
  const on = (cells: string) => {
    const snap = row(cells);
    return pressOn(snap, snap.node('r')).spot;
  };
  const apart = '<td data-pb-box="40,2,20,20">A</td><td data-pb-box="160,2,80,20">Milk</td>';
  assert.deepEqual(on(apart), { x: 160, y: 10 });
  // Where a cell stands there, a press goes to the middle, as on anything else.
  assert.equal(on('<td data-pb-box="40,2,20,20">A</td><td data-pb-box="100,2,140,20">Milk</td>'), undefined);
});
