import assert from 'node:assert/strict';
import { test } from 'node:test';
import { failureCopyOf } from './failurecopy.ts';
import { SETTINGS_DEFAULTS } from './settings.ts';

test('failureCopy: on by default with a 3 s budget; off; or a budget and a cut (G38)', () => {
  assert.equal(SETTINGS_DEFAULTS.failureCopy, 'on');
  assert.deepEqual(failureCopyOf('on'), { on: true, budgetMs: 3000, cut: 500 });
  assert.deepEqual(failureCopyOf('off'), { on: false, budgetMs: 0, cut: 0 });
  assert.deepEqual(failureCopyOf({ budgetMs: 800 }), { on: true, budgetMs: 800, cut: 500 });
});

test('composite: the step recipe by default, an ordinary setting', () => {
  assert.equal(SETTINGS_DEFAULTS.composite, 'step');
});
