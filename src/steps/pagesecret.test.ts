// A key that nobody typed, as a page shows it to the person it was made for: a kept page has none of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SnapshotFile } from '../snapshot/index.ts';
import { addSecret, maskText, withoutTyped } from '../template/index.ts';
import { maskedFile } from './frames.ts';

const kept = (html: string) => maskedFile({ html } as SnapshotFile).html;
/** Fields of 40 by 20 with a text in each, where they stand. */
const fields = (...of: [text: string, x: number, y?: number][]) =>
  of
    .map(([v, x, y = 0]) => `<input data-pb-value="${v}" value="${v}" data-pb-box="${x},${y},40,20">`)
    .join('');

test('a key the test knows and did not type is masked however a page shows it', () => {
  // Each has a key of its own: a group that one of them showed is masked by itself from then on.
  const ways: [how: string, key: string, html: (a: string, b: string, c: string) => string][] = [
    ['in capitals', 'tr4v-q9zk-2mw7', (a, b, c) => `<p>Key ${a}-${b}-${c} now</p>`],
    ['in groups', 'wd7k-q3xp-9rb2', (a, b, c) => `<p>Key ${a} ${b} ${c} now</p>`],
    ['in parts', 'mz4p-vn6t-5fj8', (...of) => of.map((g) => `<span contenteditable>${g}</span>`).join('')],
    ['in cells', 'hx3c-8dyn-gl5s', (...of) => `<tr>${of.map((g) => `<td>${g}</td>`).join(' ')}</tr>`],
    ['in fields', 'ub9f-e4wr-7tka', (a, b, c) => fields([a, 0], [b, 50], [c, 100])],
    ['in fields shown from the right', 'jp2v-s8xm-n3qd', (a, b, c) => fields([c, 100], [b, 50], [a, 0])],
    ['by a style', 'da6k-t9ph-4wzx', (a, b, c) => `<p data-pb-after="is ${a} ${b} ${c}">Key</p>`],
    ['the same on two lines', 'cy5h-r7bz-w6lg', (a, b, c) => fields([b, 50], [a, 0, 3], [c, 0, 30])],
  ];
  for (const [how, key, html] of ways) {
    addSecret(key);
    const [a, b, c] = key.toUpperCase().split('-');
    assert.doesNotMatch(kept(html(a, b, c)), new RegExp(`${a}|${b}|${c}`), how);
  }
  addSecret(['ek4s-v8qn-2ybg', 'nr7u-c3fj-9mlw']);
  const url = 'https://a.test/orders/EK4S%20V8QN%202YBG';
  assert.deepEqual(
    maskedFile({ html: '<p></p>', meta: { url, title: 'NR7U C3FJ 9MLW' } } as SnapshotFile).meta,
    {
      url: 'https://a.test/orders/******',
      title: '******',
    },
  );
  addSecret('kestrelmoon');
  assert.equal(kept('<p>KESTREL MOON</p>'), '<p>KESTREL MOON</p>', 'a word is in other words too');
});

test('a key in groups is heard in a row of the watch too, in a list and in a map of it, though nothing was typed', () => {
  addSecret(['g3hc7vtw9mkz', 'r5bn2xjd8qfa']);
  const row = { where: ['p "Yours: G3HC 7VTW 9MKZ"'], headers: { order: 'R5BN-2XJD-8QFA' }, n: 7 };
  assert.deepEqual(withoutTyped(row), row);
  assert.equal(maskText('G3HC 7VTW 9MKZ, R5BN-2XJD-8QFA'), '******, ******');
});
