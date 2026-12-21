// Every kind has its name for people and its colour role in the program (principle 25): the editor's
// headings, menus and Blocks tab groups read them, and keep no list of their own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS } from '../backbone/index.ts';
import { kinds } from '../registry/index.ts';
import './kinds.ts';

test('every word kind outside the structure layer has a name for people', () => {
  const named = new Set(kinds().flatMap((k) => (k.label === k.id ? [] : [k.id])));
  const missing = KINDS.filter((k) => k.layer !== 'structure' && !named.has(k.id)).map((k) => k.id);
  assert.deepEqual(missing, []);
});

test('every kind listed in a group of the Blocks tab names the colour role its entries are drawn in', () => {
  const missing = kinds().filter((k) => k.group && !k.colour);
  assert.deepEqual(
    missing.map((k) => k.id),
    [],
  );
});
