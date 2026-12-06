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

test('recipes choose their sources through the picker; slow pages step down (Dan, 2026-12-06 00:22)', async () => {
  const { sourcesFor, LIGHTER, RECIPES } = await import('./recipes.ts');
  const step = sourcesFor(RECIPES.step, { surface: 'browser', engine: 'chromium', tier: 'page' });
  assert.ok(step.use.includes('dom'));
  assert.ok(step.use.includes('ax-browser') && step.use.includes('devtools-closed'));
  assert.deepEqual(step.parts, { axNames: true, closedRoots: true, picture: false });
  // Firefox has no DevTools closed roots or accessibility names: the parts the recipe asks for drop out.
  const ff = sourcesFor(RECIPES.step, { surface: 'browser', engine: 'firefox', tier: 'page' });
  assert.deepEqual(ff.parts, { axNames: false, closedRoots: false, picture: false });
  assert.equal(
    sourcesFor(RECIPES.agent, { surface: 'browser', engine: 'chromium', tier: 'page' }).parts.picture,
    true,
  );
  assert.equal(LIGHTER.step, 'big-page');
  assert.equal(LIGHTER['big-page'], 'light');
  assert.ok((RECIPES.step.budgetMs ?? 0) > 0);
});
