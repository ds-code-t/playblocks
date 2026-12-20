// The adverbs the binder reads: a comparing adverb names its comparison modifier, the lexicon's, by
// its own name; a path adverb names the mouse's path. The menus offer each as it is stored.

import { wordsTagged } from '../backbone/index.ts';
import { definitionOf, modifierNames } from '../lexicon/index.ts';
import { stepDefinitions } from './core.ts';

/**
 * The comparison modifier an adverb names: the adverb itself, when a modifier of that name is
 * defined (shipped: loosely, precisely, literally, numerically, alphanumerically; a project's own with
 * `defineDefinition('modifier', 'accent-blindly', …)` in its blocks).
 */
export function modifierOf(adverb: string | undefined): string | undefined {
  if (!adverb) return undefined;
  return definitionOf('modifier', adverb) ? adverb : undefined;
}

/**
 * The compare menu: the comparing adverbs in force, each stored as itself; `(no adverb)` is the
 * default comparison.
 */
export function compareWords(): [string, string][] {
  return [['(no adverb)', 'default'], ...modifierNames().map((w): [string, string] => [w, w])];
}

/** The mouse-path menu: the grammar's path adverbs in force, each stored as itself. */
export function pathWords(cwd?: string): [string, string][] {
  return [
    ['(default path)', 'default'],
    ...wordsTagged(stepDefinitions(cwd), 'path').map((w): [string, string] => [w, w]),
  ];
}
