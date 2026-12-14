import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  findInImage,
  flat,
  matcherOf,
  matchesInImage,
  range,
  searchSequence,
  searchText,
  searchTree,
} from './index.ts';

test('the flat view and the quote styles', () => {
  assert.equal(flat('  Café — TimeoutError: “waiting” '), 'cafe timeouterror waiting');
  assert.equal(matcherOf('error')('TimeoutError: waited 30 s'), 'error');
  assert.equal(matcherOf('cafe')('Le Café'), 'cafe');
  assert.equal(matcherOf('"Save"')('save'), undefined);
  assert.equal(matcherOf("'SAVE'")('Save it'), 'Save');
  assert.equal(matcherOf('/\\d{3}-\\d{4}/')('call 555-1234'), '555-1234');
});

test('text, tree and sequence: pointers, a few words, repeats folded', () => {
  const r = searchText(
    [
      { ptr: 'a/e1', text: 'heartbeat ok' },
      { ptr: 'a/e2', text: 'heartbeat ok' },
      { ptr: 'a/e3', text: 'Something went wrong here', kind: 'screen' },
    ],
    'heartbeat',
  );
  assert.deepEqual(r.hits, [{ ptr: 'a/e1', kind: 'text', ctx: 'heartbeat ok', n: 2 }]);
  const tree = {
    ptr: 'n0',
    children: [
      { ptr: 'n1', text: 'Billing', children: [{ ptr: 'n2', text: 'City', attrs: { name: 'city' } }] },
      { ptr: 'n3', text: 'Shipping', children: [{ ptr: 'n4', text: 'City' }] },
    ],
  };
  assert.equal(searchTree(tree, 'city').hits.length, 2);
  assert.deepEqual(
    searchTree(tree, 'city', 'n3').hits.map((h) => h.ptr),
    ['n4'],
  );
  const seq = [
    { ptr: 's/e1', t: 0, text: 'start' },
    { ptr: 's/e2', t: 1000, text: 'Pay clicked', id: 2 },
    { ptr: 's/e3', t: 5000, text: 'Pay failed', id: 3 },
  ];
  assert.equal(range(seq, { from: 500, to: 2000 }).length, 1);
  assert.deepEqual(
    searchSequence(seq, 'pay', { from: 2000 }).hits.map((h) => h.ptr),
    ['s/e3'],
  );
});

test('an image: a template found only in the given regions', () => {
  const img = { width: 40, height: 20, data: new Uint8Array(40 * 20 * 4).fill(255) };
  const t = { width: 4, height: 4, data: new Uint8Array(64).fill(255) };
  for (let i = 0; i < 16; i++) if (i % 5 === 0) t.data.set([0, 0, 0, 255], i * 4);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++)
      img.data.set(t.data.subarray((y * 4 + x) * 4, (y * 4 + x) * 4 + 4), ((y + 8) * 40 + x + 30) * 4);
  assert.deepEqual(findInImage(img, t, [[24, 0, 16, 20]])?.box, [30, 8, 4, 4]);
  assert.equal(findInImage(img, t, [[0, 0, 20, 20]]), undefined);
});

test('a closer template scores higher, and a miss is absent', () => {
  const img = { width: 32, height: 8, data: new Uint8Array(32 * 8 * 4).fill(255) };
  const exact = { width: 4, height: 4, data: new Uint8Array(64).fill(255) };
  for (let i = 0; i < 16; i++) if (i % 2 === 0) exact.data.set([0, 0, 0, 255], i * 4);
  const noisy = {
    width: 4,
    height: 4,
    data: Uint8Array.from(exact.data),
  };
  noisy.data[0] = 255;
  noisy.data[1] = 255;
  noisy.data[2] = 255;
  const paint = (src: Uint8Array, ox: number) => {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++)
        img.data.set(src.subarray((y * 4 + x) * 4, (y * 4 + x) * 4 + 4), (y * 32 + x + ox) * 4);
  };
  paint(exact.data, 2);
  paint(noisy.data, 20);
  const hits = matchesInImage(img, exact, undefined, 0.5);
  assert.ok(hits.length >= 2);
  assert.ok(hits[0]!.score > hits[1]!.score);
  assert.equal(findInImage(img, exact, [[0, 0, 4, 4]]), undefined);
});
