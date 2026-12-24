// How a check on several elements tallies: one rule for a page and a desktop, so `ensure no Dialog
// is visible` means the same wherever it runs.
import { categoryWord, type Description } from '../element-types/index.ts';
import { isPluralAlone, nounName, notSeveral as severalMeant, type Operand } from '../lexicon/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { currentSettings } from '../settings/index.ts';
import { targetLabel } from './grammar.ts';

/** A description of several elements: every, a plural, any, no, or exactly N. */
export function isMany(d: Description): boolean {
  return !!d.every || !!d.plural || d.quantity !== undefined;
}

/** A plural means more than one, as in plain English: the refusal where `n`, none or one, is there. */
export function notSeveral(d: Description, n: number): PbError {
  const one = categoryWord(d.category ?? '')?.singular ?? 'element';
  return severalMeant(d.category ?? 'elements', targetLabel(d), n, one);
}

/**
 * Whether what a loop or a context goes through is still too few: none, where it needs one, and one of a plural
 * alone (`for the Rows`), which is waited for as the first is.
 */
export const tooFew = (q: unknown, n: number, needed: boolean): boolean =>
  n < (!n && !needed ? 0 : isTree(q) && isPluralAlone(q) ? 2 : 1);

const isTree = (q: unknown): q is Operand => !!q && typeof q === 'object' && 'kind' in q;

/** The refusal of one where a plural alone is gone through; none is the loop's or the context's to say. */
export function refusePluralOfOne(q: unknown, n: number): void {
  if (n && isTree(q) && isPluralAlone(q) && tooFew(q, n, true))
    throw severalMeant(q.kind === 'thing' ? (q.type ?? 'elements') : 'values', nounName(q), n);
}

/** A line that says how many (`click 3 Buttons`) is done on as many, or stops: `done` were, and the others were gone. */
export function refuseFewer(what: string, done: number, least: number): void {
  if (done < least)
    throw new PbError(
      'E_STATE',
      `${what}: ${done} done, and it needs ${least}: the others were gone by their turn`,
      {
        possibleCause:
          'this may be because what was done on one took another away; "any" in place of the number does those that are there at their turn',
      },
    );
}

/** Whether `every` has to find one: with the setting `emptyEvery` otherwise, a step goes on where there is none. */
export const needsOne = (): boolean => (currentSettings().emptyEvery ?? 'fail') === 'fail';

/** `every` of something there is none of, as the line says it: whether the step goes on, which the log says under `warn`. */
export function noneWillDo(written: string): boolean {
  if (currentSettings().emptyEvery === 'warn')
    recordEvent({ type: 'log', level: 'warn', msg: `${written}: none was found` });
  return !needsOne();
}

/**
 * Does a quantified check hold, with `passed` of `found` elements passing the predicate? `every`
 * needs at least one (unless the empty-every setting allows none), `any` one, `no` none, a number
 * exactly that many (give or take its margin), and a plain plural at least two, all passing.
 */
export function quantityHolds(d: Description, found: number, passed: number): boolean {
  if (d.every) return found > 0 ? passed === found : !needsOne();
  if (d.quantity === 'any') return passed > 0;
  if (d.quantity === 'no') return passed === 0;
  if (typeof d.quantity === 'number') return Math.abs(passed - d.quantity) <= (d.within ?? 0);
  return found >= 2 && passed === found;
}
