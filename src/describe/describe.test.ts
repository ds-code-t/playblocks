import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDescription, getCategory, parseDescription, registerCategory, setTreeNode } from './index.ts';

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
  assert.equal(parseDescription('the "Go" Menu item').category, 'Menu item');
  // Type names are case-sensitive and capitalised (batch 18, G167): lowercase is refused.
  assert.throws(() => parseDescription('the "Go" menu item'), /is lowercase/);
  // An underscore counts as a space (batch 15, G161).
  assert.equal(parseDescription('the "Go" Menu_item').category, 'Menu_item');
  registerCategory('Card', { roles: [], css: '.card' });
  assert.equal(parseDescription('the "Plan" Card').category, 'Card');
  // An unknown type name goes to the Custom * fallback (lexicon row 9); switched off, it is refused.
  assert.equal(parseDescription('the "x" Gizmo').custom, true);
  setTreeNode('global', { unknownTypes: 'off' });
  try {
    assert.throws(() => parseDescription('the "x" Gizmo'), /unknown element category "Gizmo"/);
  } finally {
    setTreeNode('global', undefined);
  }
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

test('element types: aliases, declared plurals (nothing guessed), references instead of extends (CS 36)', async () => {
  const {
    activeVariants,
    categoryWord,
    getCategory,
    migrateCategory,
    registerCategory,
    removeCategory,
    suggestPlural,
    typeDefinition,
    unregisterCategory,
    categoryQuery,
  } = await import('./categories.ts');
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
  // A close relative: Toggle places the Checkbox reference, and also matches a switch.
  assert.match(categoryQuery(getCategory('Toggle')!)!, /role=checkbox[\s\S]*OR[\s\S]*role=switch/);
  // The reference carries the referenced definition's settings (routes, states, mouse path).
  assert.deepEqual(getCategory('Toggle')!.routes, ['on it', 'linked', 'shared box', 'flat run']);
  registerCategory('Big button', { variants: [{ usual: 'Button', keep: 'css=.big' }] });
  try {
    assert.match(categoryQuery(getCategory('Big buttons')!)!, /\(role=button\) AND \(css=\.big\)/);
    assert.deepEqual(getCategory('Big button')!.routes, ['on it'], 'routes come with the reference');
  } finally {
    unregisterCategory('Big button');
  }
  registerCategory('Slow menu item', { variants: [{ usual: 'Menu item' }] });
  try {
    assert.equal(getCategory('Slow menu item')!.mousePath, 'horizontal', 'the mouse path comes with it');
  } finally {
    unregisterCategory('Slow menu item');
  }
  // The old keywords are refused, with the reference that replaces them.
  assert.throws(
    () => registerCategory('Odd', { extends: 'Button', only: 'css=.x' }),
    /extends, also and only are gone/,
  );
  assert.deepEqual(
    migrateCategory({ roles: [], extends: 'Checkbox', also: 'role=switch' }).variants?.map(
      (v) => v.usual ?? v.query,
    ),
    ['checkbox', 'role=switch'],
  );
  assert.throws(
    () => registerCategory('Odd', { variants: [{ usual: 'Nothing' }] }),
    /refers to "Nothing", which is no element type/,
  );
  assert.throws(() => registerCategory('Odd', { routes: ['sideways' as never] }), /unknown route "sideways"/);
  // Conditionals: use the built-in when a query holds, the project's own otherwise.
  registerCategory('My dropdown', {
    variants: [
      { usual: 'Dropdown', when: 'css=select' },
      { query: 'css=.dd', unless: 'css=select' },
    ],
  });
  try {
    const c = getCategory('My dropdown', (q) => q === 'css=select')!;
    assert.match(categoryQuery(c)!, /combobox/);
    assert.doesNotMatch(categoryQuery(c)!, /\.dd/);
    const d = getCategory('My dropdown', () => false)!;
    assert.equal(categoryQuery(d), 'css=.dd');
    assert.equal(
      activeVariants(getCategory('My dropdown')!).length,
      2,
      'without a page every variant counts',
    );
  } finally {
    unregisterCategory('My dropdown');
  }
  // The catalog is removable and resettable.
  removeCategory('Card');
  assert.equal(getCategory('Card'), undefined);
  unregisterCategory('Card');
  assert.ok(getCategory('Card'));
  // A definition block as listed data.
  const def = typeDefinition('Field')!;
  assert.deepEqual(def.routes, ['linked', 'shared box', 'value beside', 'column band']);
  assert.equal((def.words as Record<string, string>).contains, 'built-in');
});

test('the default catalog: header cells are their own types, look-named buttons, severity types', async () => {
  const { getCategory } = await import('./categories.ts');
  assert.deepEqual(getCategory('Cell')!.roles, ['cell', 'gridcell'], 'Cell is a value cell only');
  assert.deepEqual(getCategory('Column header')!.roles, ['columnheader']);
  assert.deepEqual(getCategory('Row header')!.roles, ['rowheader']);
  for (const t of [
    'Hamburger Button',
    'Kebab',
    'More button',
    'Close button',
    'Expander',
    'Error banner',
    'Toast',
    'Tooltip',
    'Badge',
    'Column',
    'Header filter',
    'Sort control',
    'Pagination',
    'Card',
    'Avatar',
    'Info icon',
    'Password box',
    'Date box',
    'File upload',
  ])
    assert.ok(getCategory(t), t);
  assert.equal(getCategory('Hamburger Button')!.look, 'menu');
  assert.equal(
    getCategory('Hamburger Button')!.hiddenNames,
    true,
    'look-named buttons may read hidden names',
  );
  assert.equal(getCategory('Error banner')!.severity, 'error');
});

test('descriptions: contains as a relation, states as filters after the type', async () => {
  const { formatDescription, parseDescription } = await import('./parse.ts');
  const r = parseDescription('the Row containing the first "Ann" Cell');
  assert.equal(r.context[0].rel, 'contains');
  assert.equal(r.context[0].target.ordinal, 1);
  assert.equal(r.context[0].target.text, 'Ann');
  assert.equal(formatDescription(r), 'the Row containing the 1st "Ann" Cell');
  // with the text, named, which and where "…" are not words of the grammar (2026-12-12).
  for (const s of [
    'the Cell with' + ' the text "Ann"',
    'the Button named' + ' "Save"',
    'the Button where' + ' "css=x"',
  ])
    assert.throws(() => parseDescription(s), s);
  assert.equal(parseDescription('the Section containing the "Total" Text').context[0].rel, 'contains');
  assert.equal(
    parseDescription('the Button containing "Sav"').exact,
    false,
    'a quoted text stays the text filter',
  );
  assert.deepEqual(parseDescription('the Links that are not displayed').states, ['invisible']);
  assert.deepEqual(parseDescription('the displayed Links').states, ['displayed']);
  assert.deepEqual(parseDescription('the Buttons that are visible').states, ['visible']);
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
  // exactly is for numbers only (held 2026-12-12): not a case switch before text.
  assert.throws(() => parseDescription('exactly "Save" Button'));
});

test('what a type name may hold (locked 2026-12-12 01:45)', async () => {
  const { checkTypeName } = await import('./index.ts');
  for (const ok of ['Case ID', 'Column Header Cell', 'Row_Action', 'Date-Picker', 'Item2', 'Big button'])
    checkTypeName(ok);
  for (const bad of ['case', 'Case.ID', 'Case/ID', "Bob's Box", 'I', 'Case  ID', '2nd Box'])
    assert.throws(() => checkTypeName(bad), bad);
});
