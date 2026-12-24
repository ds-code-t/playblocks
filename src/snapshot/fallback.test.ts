// A query that falls back: each thing it names is what a person sees of it, numbers counted so, and only of one
// they see nothing of all there is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Description } from '../element-types/index.ts';
import { type LookMode, query, Snapshot, thingQuery } from './index.ts';

const HIDDEN = 'data-pb-display="none"';
let y = 0;
const box = (id: string, x = 0, w = 60) => `data-pb-id="${id}" data-pb-box="${x},${y},${w},20"`;
const button = (id: string, name: string, x: number, more = '') =>
  `<button ${box(id, x)} ${more}>${name}</button>`;
/** A row of the table: its Go, and a Hid no person sees. */
const row = (id: string, more = '') => {
  y += 30;
  return `<tr ${box(id, 0, 700)} ${more}><td ${box(`${id}c`)}>${id}</td><td ${box(`${id}d`, 100, 300)}>${button(`${id}go`, 'Go', 100)}${button(`${id}hid`, 'Hid', 200, HIDDEN)}</td></tr>`;
};
const PAGE = new Snapshot({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<html data-pb-id="n1" data-pb-box="0,0,800,600"><body data-pb-id="n2" data-pb-box="0,0,800,600"><table data-pb-id="t" data-pb-box="0,30,700,120">${row('ada')}${row('bo', HIDDEN)}${row('cy')}</table></body></html>`,
});
const thing = (category: string, more: Partial<Description> = {}): Description => ({
  category,
  exact: true,
  states: [],
  context: [],
  ...more,
});
const named = (text: string, more: Partial<Description> = {}) => thing('Button', { text, ...more });
const inRow = (ordinal: number, more: Partial<Description> = {}): Description['context'] => [
  { rel: 'in', target: thing('Row', { ordinal, ...more }) },
];
const found = (d: Description, mode: LookMode = 'fallback') =>
  query(PAGE, thingQuery(d), { mode }).map((m) => m.ref);

test('what a person sees some of is what they see, and one past its number is none', () => {
  assert.deepEqual(found(named('Go', { every: true })), ['adago', 'cygo']);
  assert.deepEqual(found(named('Go', { ordinal: 2 })), ['cygo']);
  assert.deepEqual(found(named('Go', { ordinal: 3 })), []);
  assert.deepEqual(found(named('Go', { ordinal: 3 }), 'full'), ['bogo']);
  assert.deepEqual(found(named('Go', { ordinal: -1 })), ['cygo']);
  assert.deepEqual(found(thing('Row', { ordinal: 3 })), []);
});

test('what a person sees nothing of is all there is, in the places a person sees and counts', () => {
  assert.deepEqual(found(named('Hid', { every: true })), ['adahid', 'bohid', 'cyhid']);
  assert.deepEqual(found(named('Hid', { ordinal: 3 })), ['cyhid']);
  assert.deepEqual(found(named('Hid', { context: inRow(2) })), ['cyhid']);
  assert.deepEqual(found(named('Hid', { context: inRow(-1) })), ['cyhid']);
  assert.deepEqual(found(named('Hid', { context: inRow(-1) }), 'full'), ['bohid']);
  assert.deepEqual(found(named('Hid', { context: inRow(3) })), []);
  assert.deepEqual(found(named('Go', { context: inRow(3) })), []);
  // Of a place they see nothing of, all there is as well.
  const bo: Description['context'] = [{ rel: 'in', target: thing('Row', { text: 'bo', exact: false }) }];
  assert.deepEqual(found(named('Go', { context: bo })), ['bogo']);
  // In a place given beside it, and where it is looked for in another.
  const scope = { op: 'operand', src: 'ref=t' } as const;
  const within = (d: Description) =>
    query(PAGE, { op: 'within', scope, inner: thingQuery(d) }, { mode: 'fallback' }).map((m) => m.ref);
  assert.deepEqual(within(named('Go', { ordinal: 3 })), []);
  assert.deepEqual(within(named('Hid', { context: inRow(-1) })), ['cyhid']);
  // A thing told by what it holds: a number counts in each.
  const holds = (ordinal: number): Description['context'] => [
    { rel: 'contains', target: named('Go', { ordinal }) },
  ];
  assert.deepEqual(
    found(
      named('Hid', { context: [{ rel: 'in', target: thing('Row', { ordinal: 2, context: holds(1) }) }] }),
    ),
    ['cyhid'],
  );
  assert.deepEqual(found(thing('Row', { every: true, context: holds(2) })), []);
});
