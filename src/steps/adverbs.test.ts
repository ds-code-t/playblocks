// A comparing adverb names a comparison modifier: the meaning is keyed by the adverb itself, shipped
// or a project's own. An adverb that says when a step looks names none.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modifierNames } from '../lexicon/index.ts';
import { modifierOf } from './adverbs.ts';
import { stepDefinitions } from './core.ts';

test('a comparing adverb names its modifier by its own name; one of timing names none', () => {
  const defs = stepDefinitions();
  for (const word of modifierNames()) assert.equal(modifierOf(word, defs), word);
  assert.equal(modifierOf('immediately', defs), undefined);
  assert.equal(modifierOf(undefined, defs), undefined);
});
