import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCategory, registerCategory } from './index.ts';

test('categories: plural, project types', () => {
  assert.deepEqual(getCategory('Buttons')?.roles, ['button']);
  registerCategory('Card', { roles: [], css: '.card' });
  assert.deepEqual(getCategory('Card')?.css, '.card');
});

test('element types: aliases, declared plurals (nothing guessed), references to other types', async () => {
  const {
    activeVariants,
    categoryWord,
    getCategory,
    registerCategory,
    setProfileRemoved,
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
    assert.equal(getCategory('Slow menu item')!.mousePath, 'horizontally', 'the mouse path comes with it');
  } finally {
    unregisterCategory('Slow menu item');
  }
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
  // A profile in force takes a type out (its grammar's remove): not there until it is put back.
  setProfileRemoved(['Card']);
  assert.equal(getCategory('Card'), undefined);
  setProfileRemoved([]);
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

test('what a type name may hold', async () => {
  const { checkTypeName } = await import('./index.ts');
  for (const ok of ['Case ID', 'Column Header Cell', 'Row_Action', 'Date-Picker', 'Item2', 'Big button'])
    checkTypeName(ok);
  for (const bad of ['case', 'Case.ID', 'Case/ID', "Bob's Box", 'I', 'Case  ID', '2nd Box'])
    assert.throws(() => checkTypeName(bad), bad);
});
