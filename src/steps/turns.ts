// Several things found together and done one after the other (`every`, a loop, a repeat group): each is found
// again at its turn, and what was done on the ones before may have taken it away, for a moment or for good. One
// rule for them all, on a page and in an app: one that is away is waited for as long as a phrase waits. Once one
// did not come back, the next that is away is given up as soon as those beside it stand and stay as they are,
// since the page is not at work on them then.
import { AsyncLocalStorage } from 'node:async_hooks';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import type { SNode } from '../snapshot/index.ts';
import type { DriverHost } from './finder.ts';
import { frameOn, type HeldNode, wordsOn } from './held.ts';
import type { PageNode } from './lexrun.ts';

/** One that is not there: on the page still, out of sight, or gone. */
type Away = 'hidden' | 'gone';

/** How a side finds one of them again. */
interface Side<M, T extends object> {
  /** How long one is waited for (ms). */
  timeout: number;
  /** Look at them: `again` where the last look is over, though nothing was done since. */
  look?(again: boolean): Promise<unknown>;
  /** One of them in the last look. One that is hidden is given up only when its time is up. */
  stands(m: M): Promise<T | Away>;
}

/** How long between two looks, and how many in a row have to say the same of those beside one. */
const GAP = 100;
const STILL = 3;
/** How many beside one are asked, on each side of it. */
const NEAR = 3;

const isAway = (x: object | Away): x is Away => typeof x === 'string';

/** Whose turn it is where this runs: what goes through several things inside a turn is part of that turn. */
const turnNow = new AsyncLocalStorage<Turns<unknown, object>>();

export class Turns<M, T extends object> {
  readonly #all: readonly M[];
  readonly #side: Side<M, T>;
  readonly #around = turnNow.getStore();
  /** Whether one did not come back, for all that go through things inside one another. */
  readonly #line: { missed: boolean };
  /** Those that were not there at the end of a whole wait: they are waited for no more. */
  readonly #lost = new Set<number>();
  #turn = 0;

  constructor(all: readonly M[], side: Side<M, T>) {
    this.#all = all;
    this.#side = side;
    this.#line = this.#around ? this.#around.#line : { missed: false };
  }

  /** The one at a place among them, at its turn, or how it is away once it is given up; `looked` where a look just was. */
  async at(k: number, looked = false): Promise<T | Away> {
    const side = this.#side;
    this.#turn = k;
    if (!looked) await side.look?.(false);
    let beside: string | undefined;
    let same = 0;
    for (const end = Date.now() + side.timeout; ; ) {
      const now = await side.stands(this.#all[k]!);
      if (!isAway(now) || this.#lost.has(k)) return now;
      if (this.#line.missed && now === 'gone') {
        const was = beside;
        beside = await this.#beside(k);
        same = beside !== undefined && beside === was ? same + 1 : 1;
        if (beside !== undefined && same >= STILL) return now;
      }
      const left = end - Date.now();
      if (left <= 0) {
        this.#line.missed = true;
        for (let i = k; i < this.#all.length; i++)
          if (i === k || isAway(await side.stands(this.#all[i]!))) this.#lost.add(i);
        return now;
      }
      await new Promise((r) => setTimeout(r, Math.min(GAP, left)));
      await side.look?.(true);
    }
  }

  /** Those beside one that are there, in the last look. */
  async others(k: number): Promise<T[]> {
    const there: T[] = [];
    for (const [i, m] of this.#all.entries()) {
      const at = i === k ? 'gone' : await this.#side.stands(m);
      if (!isAway(at)) there.push(at);
    }
    return there;
  }

  /** How many there are. */
  get count(): number {
    return this.#all.length;
  }

  /** Do what a turn does: what goes through several things in it knows whose turn it is. */
  during<R>(fn: () => R): R {
    return turnNow.run(this as unknown as Turns<unknown, object>, fn);
  }

  /**
   * Which of those beside one are there, in the same look. Undefined where that does not tell that the page is
   * done drawing: none is there, or none of those that come after it. Where the one whose turn it is around them
   * went with them, those beside that one tell it.
   */
  async #beside(k: number): Promise<string | undefined> {
    const there: number[] = [];
    let after = false;
    for (const step of [1, -1]) {
      for (let i = k + step, asked = 0; asked < NEAR && this.#all[i] !== undefined; i += step) {
        if (this.#lost.has(i)) continue;
        asked++;
        after ||= step === 1;
        if (!isAway(await this.#side.stands(this.#all[i]!))) there.push(i);
      }
      if (after && !there.length) break;
    }
    if (there.length) return there.join();
    const up = this.#around;
    if (!up) return undefined;
    await up.#side.look?.(true);
    return isAway(await up.#side.stands(up.#all[up.#turn]!)) ? up.#beside(up.#turn) : undefined;
  }
}

/** How a line goes on where one of several stayed away at its turn. */
interface Goes {
  /** What a message calls one of them, and how the log says that it is gone. */
  what: string;
  level: 'info' | 'warn';
  /** Each as it was found. */
  found: readonly SNode[];
  /** What the words that found them name now; none for things kept, which no words name. */
  now?: () => Promise<readonly SNode[]>;
  /** The turn begins in the look that found them. */
  looked?: boolean;
}

/**
 * One of several at its turn, for a line that does something on each. Undefined where it is gone, which the log
 * says. Out of sight, or gone where one stands that may be it, it stops the line.
 */
export async function inTurn<M, T extends { node: SNode }>(
  turns: Turns<M, T>,
  k: number,
  { what, level, found, now, looked }: Goes,
): Promise<T | undefined> {
  const at = await turns.at(k, looked);
  if (typeof at === 'object') return at;
  const which = `${what} ${k + 1} of ${turns.count}`;
  if (at === 'hidden')
    throw new PbError('E_STATE', `${which} is out of sight`, {
      possibleCause:
        'this may be because what was done on the ones before had the page hide it; a line that names the ones meant leaves it out',
    });
  // Where the place they stood in is gone, none is there.
  const there = (await now?.().catch(() => undefined)) ?? [];
  if (there.length && mayBeAmong(found[k]!, there, await turns.others(k)))
    throw new PbError('E_AMBIGUOUS', `${which} cannot be told apart since the page changed`, {
      possibleCause:
        'this may be because the page drew its elements again with nothing that tells them apart (no id, no row key, no text of their own); a step that names each one (by its text, its row or its place) finds it',
    });
  recordEvent({ type: 'log', level, msg: `${which} is gone; skipped` });
  return undefined;
}

/**
 * Whether one that is not told any more may be among those its words name now: one there is none of the
 * `others`, and is called as it was, or none of the others is told either.
 */
function mayBeAmong(was: SNode, now: readonly SNode[], others: readonly { node: SNode }[]): boolean {
  const told = new Set(others.map((x) => x.node.ref));
  const strange = now.filter((n) => !told.has(n.ref));
  return strange.length > 0 && (!told.size || strange.some((n) => wordsOn(n) === wordsOn(was)));
}

/** Elements held in an app or a session, gone through in turn: each as it is in the frame of its turn. */
export const heldTurns = (
  h: DriverHost,
  held: readonly HeldNode[],
  timeout: number,
): Turns<HeldNode, PageNode & { held: HeldNode }> =>
  new Turns(held, {
    timeout,
    look: () => h.snap(),
    async stands(x) {
      const snap = frameOn(h, h.last!);
      const [node] = x.in(snap);
      if (node) return { snap, node, held: x };
      return x.hides(snap) ? 'hidden' : 'gone';
    },
  });
