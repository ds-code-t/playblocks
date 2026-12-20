// The comparing adverbs the binder reads: each names its comparison modifier, the lexicon's, by
// its own name.

import { definitionOf } from '../lexicon/index.ts';

/**
 * The comparison modifier an adverb names: the adverb itself, when a modifier of that name is
 * defined (shipped: loosely, precisely, literally, numerically, alphanumerically; a project's own with
 * `defineDefinition('modifier', 'accent-blindly', …)` in its blocks).
 */
export function modifierOf(adverb: string | undefined): string | undefined {
  if (!adverb) return undefined;
  return definitionOf('modifier', adverb) ? adverb : undefined;
}
