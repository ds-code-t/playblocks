// The adverbs the binder reads: a comparing adverb names its comparison modifier, the lexicon's, by
// its own name; a path adverb names the mouse's path. The menus offer each as it is stored.

import { type Definitions, wordsTagged } from '../backbone/index.ts';
import { modifierNames } from '../lexicon/index.ts';
import { nearBy, PbError } from '../registry/index.ts';
import { stepDefinitions } from './core.ts';

/**
 * The comparison modifier an adverb in front of a comparing word names: the adverb itself (shipped:
 * tidily, numerically, loosely, precisely, literally, alphanumerically, alphabetically; a project's
 * own by the modifier of its name), unless it says when the step looks (tagged `timing`), not how it
 * compares. An adverb that nothing defines never comes here: the line is refused as it is read
 * (meaning.ts).
 */
export function modifierOf(adverb: string | undefined, defs: Definitions): string | undefined {
  return adverb && !saysWhen(adverb, defs) ? adverb : undefined;
}

/** Whether an adverb says when a step looks (tagged `timing`: `immediately`): once, now, without waiting. */
export const saysWhen = (adverb: string, defs: Definitions): boolean =>
  wordsTagged(defs, 'timing').includes(adverb);

/**
 * The compare menu: the comparing adverbs in force, each stored as itself; `(no adverb)` is the
 * default comparison.
 */
export function compareWords(): [string, string][] {
  return [['(no adverb)', 'default'], ...modifierNames().map((w): [string, string] => [w, w])];
}

/** Refuse a comparison by a name no adverb has here; `where`: what names it. */
export function needModifier(name: string, where = ''): void {
  // One a profile defines is there by its definition, though its code is read only once a line needs it.
  const defs = stepDefinitions();
  const defined = defs.words.filter(
    (w) => w.kind === 'adverb' && 'comparison' in (w.appliesTo ?? {}) && !saysWhen(w.key, defs),
  );
  const candidates = [...new Set([...modifierNames(), ...defined.map((w) => w.key)])];
  if (candidates.includes(name)) return;
  const near = candidates.find((n) => nearBy(name, n) !== undefined);
  throw new PbError(
    'E_INPUT',
    `${where}no comparison is called "${name}"${near ? `; did you mean "${near}"?` : ''}`,
    {
      possibleCause: `this may be because a profile that is not in force defines it (here: ${candidates.join(', ')})`,
      candidates,
    },
  );
}

/** The mouse-path menu: the grammar's path adverbs in force, each stored as itself. */
export function pathWords(cwd?: string): [string, string][] {
  return [
    ['(default path)', 'default'],
    ...wordsTagged(stepDefinitions(cwd), 'path').map((w): [string, string] => [w, w]),
  ];
}
