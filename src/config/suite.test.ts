import assert from 'node:assert/strict';
import { test } from 'node:test';
import { suiteGrep } from './suite.ts';

test('a suite picks tests by title, tag or folder, in one grep', () => {
  const re = new RegExp(suiteGrep({ tests: ['buy (fast)'], tags: ['smoke'], folders: ['checkout/'] }));
  assert.ok(re.test('chromium a.spec.ts buy (fast) now'));
  assert.ok(re.test('chromium a.spec.ts x @smoke'));
  assert.ok(!re.test('chromium a.spec.ts x @smoker'));
  assert.ok(re.test('chromium checkout/pay.spec.ts x'));
  assert.ok(re.test('chromium checkout\\pay.spec.ts x'));
  assert.ok(!re.test('chromium mycheckout/pay.spec.ts x'));
});
