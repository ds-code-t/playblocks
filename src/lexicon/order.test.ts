// Order and length (Dan, 2026-12-18): the order words need values that come in an order (numbers,
// or values of an ordered value type), or text when alphabetically; the length words need text or a
// list. A value without it fails the comparison, saying so.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareValues, orderHolds, valueTypeTags } from './index.ts';

test('the order words: numbers, ordered value types, and text only alphabetically', () => {
  assert.equal(orderHolds('greater than', '12', '3'), true);
  assert.equal(orderHolds('at most', 3, 3), true);
  // Two values of one ordered type, by its definition.
  assert.equal(orderHolds('greater than', '$40', '$30'), true);
  assert.equal(orderHolds('less than', '2 MB', '3 MB'), true);
  // Text has no order: the comparison fails, naming the adverb that gives it one.
  assert.throws(() => orderHolds('greater than', 'Bob', 'Al'), /"Bob" has none[\s\S]*/);
  assert.throws(
    () => orderHolds('greater than', 'Bob', 'Al'),
    (e: { possibleCause?: string }) => /alphabetically/.test(e.possibleCause ?? ''),
  );
  assert.equal(orderHolds('greater than', 'Bob', 'al', true), true);
  assert.equal(compareValues('greater than', 'bob', 'Al', { modifier: 'alphabetically' }), true);
});

test('the length words: text by its characters, a list by its items', () => {
  assert.equal(orderHolds('longer than', 'Robert', 'Bob'), true);
  assert.equal(orderHolds('shorter than', 'Bob', '4'), true);
  assert.equal(orderHolds('longer than', ['a', 'b'], 1), true);
  assert.throws(() => orderHolds('longer than', 5, 3), /has none/);
});

test('the shipped value types carry their tags; a variant keeps its parent’s', () => {
  for (const n of [
    'number',
    'money',
    'date',
    'time',
    'duration',
    'size',
    'length',
    'percentage',
    'dollar-sign',
    'megabyte',
  ])
    assert.deepEqual(valueTypeTags(n), ['orderable'], n);
  for (const n of ['email', 'url', 'path', 'phone', 'zip-code', 'address', 'uuid'])
    assert.deepEqual(valueTypeTags(n), ['sized'], n);
  assert.deepEqual(valueTypeTags('color'), []);
});
