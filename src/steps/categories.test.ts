// Element types as definition blocks: the project's own copy of a built-in
// type keeps its short history, a type built on another places the built-in reference, and reset
// brings the built-in one back. (A type is switched off as any word is, through the grammar.)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { tempDir } from '../../scripts/testkit.ts';
import { resetCatalog } from '../data/index.ts';
import { getCategory, unregisterCategory } from '../element-types/index.ts';
import { categoriesResetOp, categoriesSetOp, categoriesShowOp, CATEGORIES_FILE } from './ops.ts';
import { loadSelectorFiles } from './session.ts';

test('categories.set, categories.show and categories.reset', async (t) => {
  assert.deepEqual(
    [categoriesSetOp.name, categoriesShowOp.name, categoriesResetOp.name],
    ['categories.set', 'categories.show', 'categories.reset'],
  );
  const cwd = tempDir(t, 'pb-types-');
  const ctx = { cwd } as never;
  t.after(() => {
    for (const n of ['Big button', 'Card', 'Button']) unregisterCategory(n);
    resetCatalog();
  });
  // A type built on a built-in: the reference, stamped with this version, and a keep.
  await categoriesSetOp.run({ name: 'Big button', usual: 'Button', keep: 'css=.big' }, ctx);
  const file = YAML.parse(readFileSync(join(cwd, CATEGORIES_FILE), 'utf8'));
  assert.equal(file.categories['Big button'].variants[0].usual, 'Button');
  assert.ok(file.categories['Big button'].variants[0].version, 'the reference is stamped with a version');
  const shown = (await categoriesShowOp.run({ name: 'Big button' }, ctx)) as Record<string, unknown>;
  assert.equal(shown.source, 'project');
  assert.deepEqual(shown.routes, ['on it'], 'the routes come with the reference');
  // Editing a built-in makes the project's own copy, with where it was copied from.
  await categoriesSetOp.run({ name: 'Button', query: 'role=button OR css=.btn' }, ctx);
  const copy = YAML.parse(readFileSync(join(cwd, CATEGORIES_FILE), 'utf8')).categories.Button;
  assert.equal(copy.copied.from, 'button');
  assert.equal(
    ((await categoriesShowOp.run({ name: 'Button' }, ctx)) as { source: string }).source,
    'project copy',
  );
  // Reset: the project's copy goes, the built-in one is back.
  await categoriesResetOp.run({ name: 'Button' }, ctx);
  assert.equal(
    ((await categoriesShowOp.run({ name: 'Button' }, ctx)) as { source: string }).source,
    'built-in',
  );
  assert.ok(getCategory('Card'));
  // A type in a file with no way to find it is refused.
  writeFileSync(
    join(cwd, 'bad.selectors.yaml'),
    YAML.stringify({ categories: { Toggle2: { plural: 'Toggles' } } }),
  );
  resetCatalog();
  await assert.rejects(loadSelectorFiles(cwd), /needs a query, roles, a css selector or variants/);
});
