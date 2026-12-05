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

test('element types: aliases, declared plurals (nothing guessed), extends with also and only', async () => {
  const { categoryWord, getCategory, registerCategory, suggestPlural, unregisterCategory, categoryQuery } =
    await import('./categories.ts');
  assert.equal(suggestPlural('Checkbox'), 'Checkboxes');
  assert.equal(suggestPlural('Entry'), 'Entries');
  assert.equal(suggestPlural('Menu item'), 'Menu items');
  assert.deepEqual(getCategory('Text box'), getCategory('Textbox'), 'an alias is the same type');
  assert.equal(categoryWord('Textboxes')?.plural, true);
  assert.equal(categoryWord('Text boxes')?.singular, 'text box');
  // Nothing is guessed: a plural only counts when declared (or suggested at definition).
  registerCategory('Mouse', { css: '.mouse', plural: 'Mice' });
  try {
    assert.ok(getCategory('Mice'));
    assert.equal(getCategory('Mouses'), undefined);
  } finally {
    unregisterCategory('Mouse');
  }
  // A close relative: Toggle is found as a Checkbox is, and also as a switch.
  assert.match(categoryQuery(getCategory('Toggle')!)!, /role=checkbox[\s\S]*OR[\s\S]*role=switch/);
  registerCategory('Big button', { extends: 'Button', only: 'css=.big' });
  try {
    assert.match(categoryQuery(getCategory('Big buttons')!)!, /\(role=button\) AND \(css=\.big\)/);
  } finally {
    unregisterCategory('Big button');
  }
  assert.throws(
    () => registerCategory('Odd', { extends: 'Nothing' }),
    /extends "Nothing", which is no element type/,
  );
});

test('quantities in descriptions read and write back by their grammar', async () => {
  const { formatDescription, parseDescription } = await import('./parse.ts');
  const back = (s: string) => formatDescription(parseDescription(s));
  assert.equal(back('all Button'), 'all Buttons');
  assert.equal(back('every Buttons'), 'every Button');
  assert.equal(back('any Buttons'), 'any Button');
  assert.equal(back('no Button'), 'no Buttons');
  assert.equal(back('exactly 1 Buttons'), 'exactly 1 Button');
  assert.equal(back('exactly 3 Button'), 'exactly 3 Buttons');
  assert.equal(back('Text boxes'), 'Text boxes');
  assert.deepEqual(
    [parseDescription('Buttons').plural, parseDescription('the Button').plural],
    [true, undefined],
  );
  assert.equal(
    parseDescription('exactly "Save" Button').caseSensitive,
    true,
    '"exactly" before text keeps its meaning',
  );
});
