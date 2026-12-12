// Investigation 6 (2026-12-11): the two stores in the template module that had no owner and no
// release. A masked text belongs to the test that masked it; the compiled-expression cache is bounded.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMPILED_MAX, compiledCount, compileQuery } from './query.ts';
import {
  asMask,
  dropMaskStore,
  isMaskKey,
  keepMasksOf,
  maskStoreSize,
  resetMaskStore,
  storeMasked,
  useMaskOwner,
} from './tagged.ts';

test("a masked text leaves the store when the test that masked it ends; the run's stay", () => {
  resetMaskStore();
  const testA = {};
  const testB = {};
  let now: object | undefined;
  useMaskOwner(() => now);
  // Masked outside any test: the run's.
  const runKey = storeMasked('run-wide secret');
  now = testA;
  const a1 = storeMasked('secret of A');
  const a2 = storeMasked('another of A');
  const kept = asMask('kept for the run');
  // A value saved for the run keeps the masked texts inside it.
  keepMasksOf({ note: `token ${kept}` });
  now = testB;
  const b1 = storeMasked('secret of B');
  // The same text masked again by another test becomes the run's.
  assert.equal(storeMasked('another of A'), a2);
  assert.deepEqual(maskStoreSize(), { all: 5, owned: 2 });
  dropMaskStore(testA);
  assert.equal(isMaskKey(a1), false, "A's own text is gone");
  assert.equal(isMaskKey(a2), true, "shared with B: the run's");
  assert.equal(isMaskKey(runKey), true);
  assert.equal(isMaskKey(b1), true);
  assert.equal(isMaskKey(/pbm-[a-z0-9]+-[a-f0-9]{8}/.exec(kept)![0]), true, 'saved for the run');
  dropMaskStore(testB);
  assert.equal(isMaskKey(b1), false);
  assert.deepEqual(maskStoreSize(), { all: 3, owned: 0 });
  // A text masked again after its key was dropped gets a new key.
  now = undefined;
  assert.notEqual(storeMasked('secret of A'), a1);
  useMaskOwner(() => undefined);
  resetMaskStore();
});

test('the compiled-expression cache is bounded, and keeps what was used lately', () => {
  const first = compileQuery('1 + 1');
  for (let i = 0; i < COMPILED_MAX + 50; i++) {
    compileQuery(`orders[${i}].id`);
    // Used on every pass: it is never the oldest.
    if (i % 100 === 0) assert.equal(compileQuery('1 + 1'), first);
  }
  assert.ok(compiledCount() <= COMPILED_MAX, `${compiledCount()} kept`);
  assert.equal(compileQuery('1 + 1'), first, 'still the same compiled expression');
});
