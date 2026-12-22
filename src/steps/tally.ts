// How a check on several elements tallies: one rule for a page and a desktop, so `ensure no Dialog
// is visible` means the same wherever it runs.
import { categoryWord, type Description } from '../element-types/index.ts';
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
  return new PbError(
    'E_NOT_FOUND',
    `"${d.category ?? 'elements'}" means more than one; ${n} found: ${targetLabel(d)}`,
    {
      possibleCause: n
        ? `this may be because a plural asks for more than one, and only one is here (the ${one}, or any ${one}, takes one)`
        : undefined,
    },
  );
}

/**
 * Does a quantified check hold, with `passed` of `found` elements passing the predicate? `every`
 * needs at least one (unless the empty-every setting allows none), `any` one, `no` none, a number
 * exactly that many (give or take its margin), and a plain plural at least two, all passing.
 */
export function quantityHolds(d: Description, found: number, passed: number): boolean {
  if (d.every)
    return (
      (found > 0 && passed === found) || (found === 0 && (currentSettings().emptyEvery ?? 'fail') !== 'fail')
    );
  if (d.quantity === 'any') return passed > 0;
  if (d.quantity === 'no') return passed === 0;
  if (typeof d.quantity === 'number') return Math.abs(passed - d.quantity) <= (d.within ?? 0);
  return found >= 2 && passed === found;
}
