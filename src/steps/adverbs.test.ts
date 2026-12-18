// A comparing adverb names a comparison modifier: the meaning is keyed by the adverb itself, shipped
// or a project's own once the project defines a modifier of that name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineDefinition, resetDefinition } from '../lexicon/index.ts';
import { comparingAdverbs, modifierOf } from './adverbs.ts';

test("a comparing adverb names its modifier by its own name, shipped or a project's", (t) => {
  assert.equal(modifierOf('loosely'), 'loosely');
  assert.deepEqual(comparingAdverbs(), [
    ['loosely', 'ignore-case'],
    ['precisely', 'exact'],
    ['literally', 'exact'],
    ['numerically', 'normal'],
    ['alphanumerically', 'letters'],
    ['alphabetically', 'alphabetical'],
  ]);
  assert.equal(modifierOf('accent-blindly'), undefined);
  const strip = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');
  defineDefinition('modifier', 'accent-blindly', (have, want) => strip(String(have)) === strip(String(want)));
  t.after(() => resetDefinition('modifier', 'accent-blindly'));
  assert.equal(modifierOf('accent-blindly'), 'accent-blindly');
});
