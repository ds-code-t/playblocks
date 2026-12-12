// What a comparison word reads (held by Dan on 2026-12-11 17:35, not locked): what the element
// holds. The catalog says which types hold a value of their own, apart from what they are called.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCategory, holdsValue, namedApart } from '../describe/index.ts';

test('a Textbox and a Dropdown hold a value of their own; a Button, a Row and a Cell hold their text', () => {
  for (const t of ['Textbox', 'Dropdown', 'Field', 'Combobox'])
    assert.equal(holdsValue(getCategory(t)), true, t);
  for (const t of ['Button', 'Link', 'Row', 'Cell', 'Table', 'Dialog', 'Checkbox', 'Heading'])
    assert.equal(holdsValue(getCategory(t)), false, t);
  assert.equal(holdsValue(undefined), false);
});

test('a Cell is called by its column header, so what it is called is apart from what it holds', () => {
  assert.equal(namedApart(getCategory('Cell')), true);
  assert.equal(namedApart(getCategory('Textbox')), true);
  for (const t of ['Button', 'Link', 'Row', 'Heading']) assert.equal(namedApart(getCategory(t)), false, t);
});
