// Order and length: the order words need values that come in an order (numbers, or values of an
// ordered value type), or text when alphabetically; the length words need text or a list. A value
// without it fails the comparison, saying so.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, wayThat } from './index.ts';

test('the order words: numbers, ordered value types, and text only alphabetically', () => {
  assert.equal(compare('greater than', '12', '3'), true);
  assert.equal(compare('at most', 3, 3), true);
  // Two values of one ordered type, by its definition.
  assert.equal(compare('greater than', '$40', '$30'), true);
  assert.equal(compare('less than', '2 MB', '3 MB'), true);
  // Text has no order: the comparison fails, naming the adverb that gives it one.
  assert.throws(() => compare('greater than', 'Bob', 'Al'), /"Bob" has none[\s\S]*/);
  assert.throws(
    () => compare('greater than', 'Bob', 'Al'),
    (e: { possibleCause?: string }) => /alphabetically/.test(e.possibleCause ?? ''),
  );
  assert.equal(compare('greater than', 'Bob', 'al', { adverb: 'alphabetically' }), true);
  assert.equal(compare('greater than', 'bob', 'Al', { adverb: 'alphabetically' }), true);
});

test('about a value goes by the type both are written as, dates and times too', () => {
  for (const [have, want] of [
    ['62 minutes', '1 hour'],
    ['2026-01-01', '2026-01-02'],
    ['10:03 AM', '10:00 AM'],
  ])
    assert.equal(compare('is', have, want, { about: true }), true, have);
  for (const [have, want] of [
    ['2 MB', '2 GB'],
    ['2026-12-30', '2026-01-01'],
    ['10:59 PM', '10:00 AM'],
  ])
    assert.equal(compare('is', have, want, { about: true }), false, have);
});

test('the length words: text by its characters, a list by its items', () => {
  assert.equal(compare('longer than', 'Robert', 'Bob'), true);
  assert.equal(compare('shorter than', 'Bob', 4), true);
  // A text that looks like a number is a text, two characters long.
  assert.equal(compare('shorter than', 'Bob', '10'), false);
  assert.equal(compare('longer than', ['a', 'b'], 1), true);
  assert.throws(() => compare('longer than', 5, 3), /has none/);
});

test('of several ways a thing is read, one that a comparison holds of is enough, and the first says why none can be made', () => {
  const over5 = (...ways: string[]) => wayThat(ways, (have) => compare('greater than', have, 5));
  assert.deepEqual(over5('Loading', '7'), { have: '7' });
  assert.deepEqual(over5('7', 'Loading'), { have: '7' });
  assert.equal(over5('3', 'Loading'), undefined);
  assert.throws(() => over5('Loading', '3'), /"Loading" has none/);
});
