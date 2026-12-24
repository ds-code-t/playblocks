// `them`, the several things the phrase before was on, as a phrase that does something goes through them: one
// way on a page and in an app. One that has left by its turn is left out, and the log says so. One that is out
// of sight is waited for, as `it` alone is.
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { goneSaid, WHY_GONE } from '../lexicon/index.ts';
import { said, type StepAction } from './grammar.ts';
import type { LoopNodes, PageNode } from './lexrun.ts';
import { GAP, STILL, Turns } from './turns.ts';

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

/**
 * How one of them stands now: there, with what tells it from the others (and, where something is over it that the
 * phrase has to wait for, what says so), still on the page out of sight, or gone.
 */
export type Stands<H> = { at: H; key: unknown; covered?: PbError } | 'hidden' | 'gone';

/** How a side looks at them. */
interface Looks<M, H> {
  /** How long a phrase waits (ms). */
  timeout: number;
  /** A look begins: `again` where the last one is asked anew, though nothing was done since. */
  look(again: boolean): Promise<void>;
  /** One of them in that look. */
  stands(m: M): Promise<Stands<H>>;
  /** Of how many there one that is gone could be any, where nothing tells which. */
  mayBe?(m: M): Promise<number>;
}

/** What a look at several things found. */
interface SeveralSeen<T> {
  there: T[];
  /** How many are not there. */
  gone: number;
  /** What stops the line, if it stays so. */
  stops?: PbError;
}

/**
 * Several things looked for one by one, by one rule wherever that is done (`them`, what a name keeps): while they are
 * asked the page may be drawing them again, one part after the other, so that some are gone is so once a few looks
 * in a row (`STILL`) say how many. `noneYet`: where none is there, they are waited for; else that is told at once, to
 * who waits for them.
 */
export async function onceSettled<T>(
  { timeout, noneYet }: { timeout: number; noneYet: boolean },
  look: (again: boolean) => Promise<SeveralSeen<T>>,
): Promise<SeveralSeen<T>> {
  const end = Date.now() + timeout;
  for (let gone = -1, same = 0; ; ) {
    const now = await look(gone >= 0);
    same = now.gone === gone ? same + 1 : 1;
    gone = now.gone;
    const wait = end - Date.now();
    if (wait <= 0 || (!now.stops && (now.there.length ? !gone || same >= STILL : !noneYet))) return now;
    await new Promise((r) => setTimeout(r, Math.min(GAP, wait)));
  }
}

/** Some of them are on the page and out of sight; `what`: the phrase or the loop on them, as a message says it. */
const outOfSight = (what: string, n: number): PbError =>
  new PbError('E_STATE', `${what}: ${n} of them ${n > 1 ? 'are' : 'is'} out of sight`, {
    possibleCause:
      'this may be because the page hid it, or shows it only after something else is done; a line that names the ones meant leaves it out',
  });

/**
 * Those of them that are there as a phrase or a loop on them begins, one named twice once, and how many have left.
 * One that is out of sight, covered, or not told from others like it is waited for and then stops it, before
 * anything is done.
 */
async function thoseThere<M, H>(
  what: string,
  them: readonly M[],
  side: Looks<M, H>,
): Promise<{ there: { m: M; at: H }[]; gone: number }> {
  const { there, gone, stops } = await onceSettled(
    { timeout: side.timeout, noneYet: true },
    async (again) => {
      await side.look(again);
      const seen = new Map<unknown, { m: M; at: H }>();
      const not = { hidden: 0, gone: 0 };
      let stopped: PbError | undefined;
      for (const m of them) {
        const s = await side.stands(m);
        if (typeof s === 'string') {
          not[s]++;
          const may = s === 'gone' && ((await side.mayBe?.(m)) ?? 0);
          if (may) stopped ??= itUntold(may);
          continue;
        }
        stopped ??= s.covered;
        if (!seen.has(s.key)) seen.set(s.key, { m, at: s.at });
      }
      const why = not.hidden ? outOfSight(what, not.hidden) : stopped;
      return { there: [...seen.values()], gone: not.gone, ...(why ? { stops: why } : {}) };
    },
  );
  if (stops) throw stops;
  return { there, gone };
}

/** Those of them a loop goes through: each has its turn there (`heldTurns`). */
export async function themInLoop<M>(them: readonly M[], side: Looks<M, PageNode>): Promise<LoopNodes> {
  const { there, gone } = await thoseThere('repeat', them, side);
  if (gone && there.length)
    recordEvent({
      type: 'log',
      level: 'warn',
      msg: `repeat: ${gone} of them ${gone > 1 ? 'are' : 'is'} gone; skipped`,
    });
  return { nodes: there.map((x) => x.at), gone };
}

/** Do something on each of them; it gives back those it was done on. */
export async function eachOfThem<M, H>(
  a: StepAction,
  them: readonly M[],
  side: Looks<M, H>,
  visit: (at: H) => Promise<unknown>,
): Promise<M[]> {
  const { there, gone } = await thoseThere(said(a), them, side);
  let left = gone;
  const turns = there.map((x) => x.m);
  const on: M[] = [];
  const mayBe = async (k: number) => (await side.mayBe?.(turns[k]!)) ?? 0;
  const inOrder = new Turns(turns, { ...side, mayStand: async (k) => !!(await mayBe(k)) });
  for await (const i of inOrder.order()) {
    await a.turn?.next();
    for (let looked = !i, end = Date.now() + side.timeout; ; looked = true) {
      const s = await inOrder.at(i, looked);
      if (s === 'hidden') throw outOfSight(said(a), 1);
      if (s === 'strange') throw itUntold(await mayBe(i));
      if (typeof s === 'object') {
        if (!s.covered) {
          if (!(await inOrder.tried(i, () => visit(s.at), a))) continue;
          on.push(turns[i]!);
          break;
        }
        // Something came over it since.
        if (Date.now() >= end) throw s.covered;
        await new Promise((r) => setTimeout(r, GAP));
        await side.look(true);
        continue;
      }
      if (s !== 'later') {
        if (s === 'with its place') inOrder.leaveOut(i, `${said(a)}: one of them`);
        left++;
      }
      break;
    }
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
