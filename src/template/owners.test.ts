// The two stores of the template module have an owner and a release: a masked text belongs to the
// test that masked it; the compiled-expression cache is bounded.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMPILED_MAX, compiledCount, compileQuery } from './query.ts';
import {
  asMask,
  dropMaskStore,
  keepMasksOf,
  knowMasked,
  maskedIn,
  maskStoreSize,
  resetMaskStore,
  sealMasks,
  storeMasked,
  unwrapped,
  useMaskOwner,
} from './tagged.ts';

const isKnown = (key: string): boolean => key in maskedIn(key);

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
  assert.equal(isKnown(a1), false, "A's own text is gone");
  assert.equal(isKnown(a2), true, "shared with B: the run's");
  assert.equal(isKnown(runKey), true);
  assert.equal(isKnown(b1), true);
  assert.equal(isKnown(/pbm-[a-z0-9]+-[a-f0-9]{8}/.exec(kept)![0]), true, 'saved for the run');
  dropMaskStore(testB);
  assert.equal(isKnown(b1), false);
  assert.deepEqual(maskStoreSize(), { all: 3, owned: 0 });
  // A text masked again after its key was dropped gets a new key.
  now = undefined;
  assert.notEqual(storeMasked('secret of A'), a1);
  useMaskOwner(() => undefined);
  resetMaskStore();
});

test('a key stands for its text in another worker once it is told of it, and never for itself', () => {
  resetMaskStore();
  const kept = { note: `token ${asMask('hush-55')}` };
  const masked = maskedIn(kept);
  assert.deepEqual(Object.values(masked), ['hush-55']);
  // Another worker: it knows none of them.
  resetMaskStore();
  assert.deepEqual(sealMasks(kept), kept, 'a key is no text to mask');
  assert.throws(() => unwrapped(kept), /masked value pbm-\S+ is not known in this process/);
  for (const [key, text] of Object.entries(masked)) knowMasked(key, text);
  assert.deepEqual(unwrapped(kept), { note: 'token hush-55' });
  assert.equal(`[~mask: ${storeMasked('hush-55')}~]`, kept.note.slice(6), 'the same text keeps its key');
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
