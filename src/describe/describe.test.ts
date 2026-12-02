import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDescription, getCategory, parseDescription, registerCategory } from './index.ts';

test('ordinal, text, category', () => {
  assert.deepEqual(parseDescription('the 2nd "Save" Button'), {
    exact: true,
    states: [],
    context: [],
    ordinal: 2,
    text: 'Save',
    category: 'Button',
  });
  assert.equal(parseDescription('the last "View" Link').ordinal, -1);
  assert.equal(parseDescription('first Link').ordinal, 1);
});

test('states and contains', () => {
  const d = parseDescription('the checked "Remember me" Checkbox');
  assert.deepEqual(d.states, ['checked']);
  const c = parseDescription('the Button containing "Sav"');
  assert.equal(c.exact, false);
  assert.equal(c.text, 'Sav');
});

test('context phrases', () => {
  const d = parseDescription('the last "View" Link in the "Orders" Table near "Total"');
  assert.equal(d.context.length, 2);
  assert.deepEqual(d.context[0], {
    rel: 'in',
    target: { exact: true, states: [], context: [], text: 'Orders', category: 'Table' },
  });
  assert.equal(d.context[1].rel, 'near');
  assert.equal(d.context[1].target.text, 'Total');
  assert.equal(parseDescription('the Textbox right of "Email"').context[0].rel, 'right of');
  assert.equal(parseDescription('the "Pay" Button after "Billing"').context[0].rel, 'after');
});

test('categories: plural, multi-word, custom, unknown', () => {
  assert.deepEqual(getCategory('Buttons')?.roles, ['button']);
  assert.equal(parseDescription('the "Go" menu item').category, 'menu item');
  registerCategory('Card', { roles: [], css: '.card' });
  assert.equal(parseDescription('the "Plan" Card').category, 'Card');
  assert.throws(() => parseDescription('the "x" Gizmo'), /unknown element category "Gizmo"/);
  assert.throws(() => parseDescription('the'), /names no element/);
});

test('round trip', () => {
  for (const s of [
    'the 2nd "Save" Button',
    'the checked "Remember me" Checkbox in the "Login" Form',
    'the Button containing "Sav"',
  ]) {
    assert.equal(formatDescription(parseDescription(s)), s);
  }
});
