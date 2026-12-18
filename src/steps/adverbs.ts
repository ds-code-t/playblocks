// The adverbs the binder reads, and what each binds to: the one table the runner, the writer and
// the Workbench's menus read, so a menu offers exactly what the grammar means.

import { definitionOf, modifierNames, storedMode } from '../lexicon/index.ts';

/**
 * The comparison modifier an adverb names: the adverb itself, when a modifier of that name is
 * defined (shipped: loosely, precisely, literally, numerically, alphanumerically; a project's own with
 * `defineDefinition('modifier', 'accent-blindly', …)` in its blocks).
 */
export function modifierOf(adverb: string | undefined): string | undefined {
  if (!adverb) return undefined;
  return definitionOf('modifier', adverb) ? adverb : undefined;
}

/** What each comparing adverb binds to: the value the runner stores (the Workbench menus). */
export function comparingAdverbs(): [
  string,
  'normal' | 'ignore-case' | 'exact' | 'letters' | 'alphabetical',
][] {
  return modifierNames().flatMap(
    (w): [string, 'normal' | 'ignore-case' | 'exact' | 'letters' | 'alphabetical'][] => {
      const m = storedMode(w);
      return m ? [[w, m]] : [];
    },
  );
}

/** The adverb the writers put for each stored way of comparing (the plain one has none). */
export const MODE_ADVERB: Readonly<Record<string, string | undefined>> = {
  'ignore-case': 'loosely',
  exact: 'literally',
  letters: 'alphanumerically',
  alphabetical: 'alphabetically',
};

/** What each path adverb binds to (the mouse path on hover and move). */
export const PATH_ADVERBS: [string, 'straight' | 'horizontal' | 'vertical'][] = [
  ['straight', 'straight'],
  ['horizontally', 'horizontal'],
  ['vertically', 'vertical'],
];
