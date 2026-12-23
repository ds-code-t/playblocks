// `them`, the several things the phrase before was on, as a phrase that does something goes through them: one
// way on a page and in an app. One that has left by its turn is left out, and the log says so. One that is out
// of sight is waited for, as `it` alone is.
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { goneSaid, WHY_GONE } from '../lexicon/index.ts';
import { said, type StepAction } from './grammar.ts';

/** `it` is the element the step before acted on: never found again by position or likeness. */
export const itRemoved = (a: StepAction): PbError =>
  new PbError('E_STALE_REF', `${said(a)}: ${goneSaid(1, 1)}`, { possibleCause: WHY_GONE });

/**
 * What has no answer for a thing the page drew anew beside others just like it: whether it is there. `n`: of how
 * many it could be any.
 */
export const untold = (what: string, n: number, way: string): PbError =>
  new PbError(
    'E_AMBIGUOUS',
    `nobody can tell whether ${what} is there: ${n > 1 ? `it could be any of ${n} elements` : 'what is there may be it, or another one like it'}`,
    {
      possibleCause: `this may be because the page drew it anew with nothing that tells it from others like it (no id, no row key, no words of its own); ${way}`,
    },
  );
export const itUntold = (n: number): PbError =>
  untold('it', n, 'a step that names the ones meant, or counts them, finds them');

/** How one of them stands now: there, with what tells it from the others, still on the page out of sight, or gone. */
export type Stands<H> = { at: H; key: unknown } | 'hidden' | 'gone';

/** How a side looks at them. */
interface Looks<M, H> {
  /** How long a phrase waits (ms). */
  timeout: number;
  /** A look begins: `again` where the last one is asked anew, though nothing was done since. */
  look(again: boolean): Promise<void>;
  /** One of them in that look. */
  stands(m: M): Promise<Stands<H>>;
}

const GAP = 100;

/** Do something on each of them, one named twice once; it gives back those it was done on. */
export async function eachOfThem<M, H>(
  a: StepAction,
  them: readonly M[],
  side: Looks<M, H>,
  visit: (at: H) => Promise<unknown>,
): Promise<M[]> {
  const waitUntil = async <T>(ask: () => Promise<{ done: boolean; got: T }>): Promise<T> => {
    for (const end = Date.now() + side.timeout; ; ) {
      const { done, got } = await ask();
      const left = end - Date.now();
      if (done || left <= 0) return got;
      await new Promise((r) => setTimeout(r, Math.min(GAP, left)));
      await side.look(true);
    }
  };
  const outOfSight = (n: number): PbError =>
    new PbError('E_STATE', `${said(a)}: ${n} of them ${n > 1 ? 'are' : 'is'} out of sight`, {
      possibleCause:
        'this may be because the page hid it, or something covers it; a line that names the ones meant leaves it out',
    });
  await side.look(false);
  // While none is there the page may be drawing them again.
  const { turns, hidden, gone } = await waitUntil(async () => {
    const there = new Map<unknown, M>();
    const not = { hidden: 0, gone: 0 };
    for (const m of them) {
      const s = await side.stands(m);
      if (typeof s === 'string') not[s]++;
      else if (!there.has(s.key)) there.set(s.key, m);
    }
    return { done: there.size > 0 && !not.hidden, got: { turns: [...there.values()], ...not } };
  });
  if (hidden) throw outOfSight(hidden);
  const on: M[] = [];
  let left = gone;
  for (const [i, m] of turns.entries()) {
    if (i) await side.look(false);
    // What was done on the ones before may have the page draw it again. Once one did not come back, the
    // others that are gone are not waited for.
    const s = await waitUntil(async () => {
      const got = await side.stands(m);
      return { done: typeof got !== 'string' || (got === 'gone' && left > gone), got };
    });
    if (s === 'hidden') throw outOfSight(1);
    if (s === 'gone') {
      left++;
      continue;
    }
    on.push(m);
    await visit(s.at);
  }
  if (!on.length) throw itRemoved(a);
  if (left)
    recordEvent({
      type: 'log',
      level: 'info',
      msg: `${said(a)}: ${left} of them ${left > 1 ? 'are' : 'is'} gone; left out`,
    });
  return on;
}
