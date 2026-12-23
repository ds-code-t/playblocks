// What a line said to find a thing, which tells it from the next one of its kind: the words it said of it and of
// each box it looked for it in, none where it said a place or a state alone, and nothing where nobody can tell.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Description, thingReader } from '../element-types/index.ts';
import { phraseIn, query, Snapshot, thingQuery } from '../snapshot/index.ts';
import { saidBy } from './led.ts';
// The project's grammar reads the words.
import './index.ts';

const card = (name: string, price: string) =>
  `<div class="card"><i>In stock</i><b>${name}</b><span class="price">${price}</span><button>OK</button></div>`;
const snap = new Snapshot({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<main><h1>Shop</h1>${card('Pears', '$40')}${card('Plums', '$50')}</main>`,
});
/** What the line said of what it found, and of the boxes round it: `Card: Pears`. */
const said = (words: string, more: Partial<Description> = {}) => {
  const d = { ...thingReader()(words), ...more };
  const n = snap.node(query(snap, thingQuery(d))[0]!.ref);
  return saidBy(snap, n, d, []).map((s) => s.words);
};
const phrase = (of: string, words: string) => {
  const n = snap.node(query(snap, thingQuery(thingReader()(of)))[0]!.ref);
  return phraseIn(snap, n, words)!;
};

test('the words a line says of a thing and of its boxes go with it', () => {
  const pears = phrase('Card containing "Pears"', 'Pears');
  assert.deepEqual(said('Card containing "Pears"'), [[pears]]);
  assert.deepEqual(said('"OK" Button in the Card containing "Pears"'), [
    [phrase('"OK" Button in the Card containing "Pears"', 'OK')],
    [pears],
  ]);
  assert.deepEqual(said('Card', { ordinal: 1 }), [[]], 'a place says none');
  assert.deepEqual(said('Card'), [undefined], 'its type alone says nothing');
});

test('what a text shows now is never what it is called', () => {
  assert.deepEqual(said('"$40" Text'), [undefined]);
  assert.deepEqual(said('Text containing "40"'), [undefined]);
});
