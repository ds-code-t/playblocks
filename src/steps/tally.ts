// How a check on several elements tallies: one rule for a page and a desktop, so `ensure no Dialog
// is visible` means the same wherever it runs.
import type { Description } from '../element-types/index.ts';
import { currentSettings } from '../settings/index.ts';

/** A description of several elements: every, a plural, any, no, or exactly N. */
export function isMany(d: Description): boolean {
  return !!d.every || !!d.plural || d.quantity !== undefined;
}

/**
 * Does a quantified check hold, with `passed` of `found` elements passing the predicate? `every`
 * needs at least one (unless the empty-every setting allows none), `any` one, `no` none, a number
 * exactly that many, and a plain plural at least two, all passing.
 */
export function quantityHolds(d: Description, found: number, passed: number): boolean {
  if (d.every)
    return (
      (found > 0 && passed === found) || (found === 0 && (currentSettings().emptyEvery ?? 'fail') !== 'fail')
    );
  if (d.quantity === 'any') return passed > 0;
  if (d.quantity === 'no') return passed === 0;
  if (typeof d.quantity === 'number') return passed === d.quantity;
  return found >= 2 && passed === found;
}
