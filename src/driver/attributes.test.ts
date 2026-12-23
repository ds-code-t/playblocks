// What the markup keeps of an attribute and of what a field holds, for every reader of a page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADDRESS_ATTRIBUTE, attributeKept, valueMarks, WHOLE_ATTRIBUTE } from './index.ts';

const kept = attributeKept(WHOLE_ATTRIBUTE, ADDRESS_ATTRIBUTE, (v) => v.slice(0, 5));
const LONG = 'x'.repeat(600);

test('words, names and addresses are kept whole, a file written as an address by its kind, any other by its beginning', () => {
  for (const name of ['id', 'for', 'part', 'class', 'title', 'label', 'placeholder', 'alt', 'aria-label'])
    for (const value of [LONG, `data: first ${LONG}`]) assert.equal(kept(name, value), value, name);
  for (const name of ['href', 'src']) assert.equal(kept(name, `/orders/${LONG}`), `/orders/${LONG}`, name);
  assert.equal(kept('href', `data:text/csv,${LONG}`), 'data:…');
  assert.equal(kept('href', 'data:text/csv,Ada'), 'data:text/csv,Ada');
  assert.equal(kept('src', 'data:image/gif;base64,R0lG'), 'data:…');
  assert.equal(kept('data-note', LONG), 'xxxxx');
  assert.equal(kept('data-note', 'short'), 'short');
  // What a button says is its words.
  assert.equal(kept('value', `data: first ${LONG}`, true), `data: first ${LONG}`);
  assert.equal(kept('value', LONG), 'xxxxx');
});

test('a long value says how long it is, and what tells it from another as long', () => {
  assert.deepEqual(valueMarks('Ada'), [['data-pb-value', 'Ada']]);
  const [a, b] = ['a', 'b'].map((end) => valueMarks(`${'word '.repeat(200)}${end}`));
  assert.deepEqual(a!.slice(0, 2), b!.slice(0, 2));
  assert.deepEqual(a![1], ['data-pb-value-length', '1001']);
  assert.notDeepEqual(a![2], b![2]);
});
