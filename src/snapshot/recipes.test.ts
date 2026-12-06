import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RECIPES, recipeOf } from './recipes.ts';

test('composite recipes: a name, or a name with parts changed (K5)', () => {
  assert.equal(recipeOf(undefined).name, 'step');
  assert.equal(recipeOf('light').axNames, false);
  assert.deepEqual(recipeOf({ recipe: 'light', picture: true }), {
    ...RECIPES.light,
    picture: true,
    name: 'light+',
  });
  assert.equal(recipeOf({ hits: 50 }).hits, 50);
  assert.throws(() => recipeOf('huge'), /no composite recipe "huge"/);
});
