// Element types as definition blocks (batch 5, G106 to G108): the project's own copy of a built-in
// type keeps its short history, a type built on another places the built-in reference, a built-in
// type can be removed and reset, and the old extends/also/only keywords are refused with the
// reference that replaces them.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { tempDir } from '../../scripts/testkit.ts';
import { resetCatalog } from '../data/index.ts';
import { getCategory, unregisterCategory } from '../describe/index.ts';
import {
  categoriesRemoveOp,
  categoriesResetOp,
  categoriesSetOp,
  categoriesShowOp,
  CATEGORIES_FILE,
} from './ops.ts';
import { loadSelectorFiles } from './session.ts';

test('categories.set, categories.show, categories.remove and categories.reset (batch 5)', async (t) => {
  assert.deepEqual(
    [categoriesSetOp.name, categoriesShowOp.name, categoriesRemoveOp.name, categoriesResetOp.name],
    ['categories.set', 'categories.show', 'categories.remove', 'categories.reset'],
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
  // Removable and resettable.
  await categoriesRemoveOp.run({ name: 'Card' }, ctx);
  assert.equal(getCategory('Card'), undefined);
  await categoriesResetOp.run({ name: 'Card' }, ctx);
  assert.ok(getCategory('Card'));
  // The old keywords in a file are refused, with the reference that replaces them.
  writeFileSync(
    join(cwd, 'old.selectors.yaml'),
    YAML.stringify({ categories: { Toggle2: { extends: 'Checkbox', also: 'role=switch' } } }),
  );
  resetCatalog();
  await assert.rejects(loadSelectorFiles(cwd), /extends, also or only, which are gone[\s\S]*/);
  await assert.rejects(
    loadSelectorFiles(cwd).catch((e: { possibleCause?: string }) => {
      throw new Error(e.possibleCause);
    }),
    /"usual":"checkbox"/,
  );
});
