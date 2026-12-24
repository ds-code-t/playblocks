// What the markup keeps of an attribute and of what a field holds, for every reader of a page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADDRESS_ATTRIBUTE, attributeKept, valueMarks, WHOLE_ATTRIBUTE } from './index.ts';

const kept = attributeKept(WHOLE_ATTRIBUTE, ADDRESS_ATTRIBUTE, 500, (v) => v.trim().slice(0, 5));
const LONG = 'x'.repeat(600);

test('words, names and addresses are kept whole, a file written as an address by its kind, any other by its beginning', () => {
  for (const name of ['id', 'for', 'part', 'class', 'title', 'label', 'placeholder', 'alt', 'aria-label'])
    for (const value of [LONG, `data: first ${LONG}`]) assert.equal(kept(name, value), value, name);
  for (const name of ['href', 'src']) assert.equal(kept(name, `/orders/${LONG}`), `/orders/${LONG}`, name);
  assert.equal(kept('href', `data:text/csv,${LONG}`), 'data:text/csv…');
  assert.equal(kept('href', 'data:text/csv,Ada'), 'data:text/csv,Ada');
  assert.equal(kept('src', 'data:image/gif;base64,R0lG'), 'data:image/gif;base64…');
  // One that says no kind, or what is no kind, is told as a file alone.
  for (const odd of ['data:,Ada', `data:${LONG}`, `data:${LONG},Ada`, 'data:text/plain;name="Ada",x'])
    assert.equal(kept('src', odd), 'data:…', odd.slice(0, 40));
  // What a drawing needs is whole too: a style or a path cut in two draws another thing.
  const pattern = /\(\?:(.*)\)/.exec(WHOLE_ATTRIBUTE.source)![1]!;
  const names = pattern.split('|').map((name) => name.replace(/\[.*/, 'label'));
  assert.ok(names.includes('style') && names.includes('viewbox') && names.includes('aria-label'));
  for (const name of names) assert.equal(kept(name, LONG), LONG, name);
  assert.equal(kept('data-note', LONG), 'xxxxx');
  assert.equal(kept('data-note', 'short'), 'short');
  // The white space in front is how it begins.
  assert.equal(kept('data-note', `  ${LONG}`), '  xxxxx');
  assert.equal(kept('data-note', `${' '.repeat(600)}x`), '…');
  // What a button says is its words.
  assert.equal(kept('value', `data: first ${LONG}`, true), `data: first ${LONG}`);
  assert.equal(kept('value', LONG), 'xxxxx');
});

test('a long value says how long it is, and what tells it from another as long', () => {
  assert.deepEqual(valueMarks('Ada'), [['data-pb-value', 'Ada']]);
  const [a, b] = ['a', 'b'].map((end) => valueMarks(`${'word '.repeat(200)}${end}`));
  assert.deepEqual(a!.slice(0, 2), b!.slice(0, 2));
  // It says that it goes on, so that a mask looks for a secret that begins in front of the cut.
  assert.match(a![0]![1], /^(?:word ){99}word…$/);
  assert.deepEqual(a![1], ['data-pb-value-length', '1001']);
  assert.notDeepEqual(a![2], b![2]);
});
