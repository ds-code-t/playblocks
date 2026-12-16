// A comparing adverb names a comparison modifier: the shipped ones by the table, a project's own by
// its own name once the project defines a modifier of that name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineDefinition, resetDefinition } from '../lexicon/index.ts';
import { modifierOf } from './adverbs.ts';

test("a comparing adverb names its modifier: shipped by the table, a project's by its own name", (t) => {
  assert.equal(modifierOf('loosely'), 'ignoring case');
  assert.equal(modifierOf('accent-blindly'), undefined);
  const strip = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');
  defineDefinition('modifier', 'accent-blindly', (have, want) => strip(String(have)) === strip(String(want)));
  t.after(() => resetDefinition('modifier', 'accent-blindly'));
  assert.equal(modifierOf('accent-blindly'), 'accent-blindly');
});
