// Several things found together and done one after the other (`every`, `them`, a loop, a repeat group): each is
// found again at its turn, and what was done on the ones before may have taken it away, for a moment or for
// good. One rule for them all, on a page and in an app: one that is away is waited for as long as a phrase
// waits. Once one did not come back, the next that is away lets those after it go first, as soon as those beside
// it stand and stay as they are. Once the rest are done, one that was away has another turn, those let by with
// one wait for them all, and only then is it gone.
import { AsyncLocalStorage } from 'node:async_hooks';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import type { Snapshot, SNode } from '../snapshot/index.ts';
import type { DriverHost } from './finder.ts';
import type { StepAction } from './grammar.ts';
import { frameOn, HeldNode, wordsOn } from './held.ts';
import type { PageNode } from './lexrun.ts';
import { needsOne } from './tally.ts';

/** One that is not there: on the page still, out of sight, or gone. */
type Away = 'hidden' | 'gone';

/**
 * How a turn is over with none: `later`, it has another; `strange`, one stands that may be it under other words;
 * `all gone`, and so is every other of them; `with its place`, the one that they stand in went, and they with it.
 */
type Over = Away | 'later' | 'strange' | 'all gone' | 'with its place';

/** How a side finds one of them again. */
interface Side<M, T extends object> {
  /** How long one is waited for (ms). */
  timeout: number;
  /** Look at them: `again` where the last look is over, though nothing was done since. */
  look(again: boolean): Promise<unknown>;
  /** One of them in the last look. One that is hidden is given up only when its time is up. */
  stands(m: M): T | Away | Promise<T | Away>;
  /** Whether one stands there that may be the one at this place under other words; `last`: the rest are done. */
  mayStand?(k: number, last: boolean): Promise<boolean>;
}

/** How long between two looks, and how many in a row have to say the same of which of several are there. */
export const GAP = 100;
export const STILL = 3;
/** How many beside one are asked, on each side of it. */
const NEAR = 3;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const isAway = (x: object | Away): x is Away => typeof x === 'string';

/** Whose turn it is where this runs: what goes through several things inside a turn is part of that turn. */
const turnNow = new AsyncLocalStorage<Turns<unknown, object>>();

/** One left out, as a message calls it. */
interface LeftOut {
  called: string;
  look(): Promise<unknown>;
  isThere(): Promise<boolean>;
}

/** Input was given to the page or the app: what is in its turn here was worked, whatever becomes of it. */
export const workedHere = (): void => turnNow.getStore()?.worked();

/** What all that go through things inside one another share. */
interface Line {
  /** One did not come back. */
  missed: boolean;
  /** Those left out because the one they stood in was away. */
  left: LeftOut[];
}

export class Turns<M, T extends object> {
  readonly #all: readonly M[];
  readonly #side: Side<M, T>;
  readonly #around = turnNow.getStore();
  readonly #line: Line;
  /** How many of them have a turn. */
  #first: number;
  /** Those that were not there at the end of a whole wait: they are waited for no more. */
  readonly #lost = new Set<number>();
  /** Those that have another turn, and whether each had its whole wait. */
  readonly #later = new Map<number, boolean>();
  #last = false;
  #turn = 0;
  #done = 0;
  /** Input was given in the turn that is on. */
  #worked = false;

  constructor(all: readonly M[], side: Side<M, T>) {
    this.#all = all;
    this.#side = side;
    this.#first = all.length;
    this.#line = this.#around ? this.#around.#line : { missed: false, left: [] };
  }

  /** Whose turn it is, one after the other: the first so many, and then those of them that have another. */
  async *order(first = this.#all.length): AsyncGenerator<number> {
    this.#first = first;
    for (let k = 0; k < first; k++) yield k;
    this.#last = true;
    // Those that were let by come first, since they may still be waited for; the others are looked at once more.
    const later = [...this.#later].sort(([, a], [, b]) => Number(a) - Number(b));
    for (const [k] of later) yield k;
    if (!this.#around) await this.#noneBack();
  }

  /** The one at a place among them, at its turn, or how that is over with none; `looked` where a look just was. */
  async at(k: number, looked = false): Promise<T | Over> {
    const at = await this.#wait(k, looked);
    if (typeof at === 'object' || at === 'hidden' || at === 'with its place') return at;
    // One that had its whole wait at its first turn was asked for then.
    if (at !== 'later' && !this.#later.get(k) && (await this.#side.mayStand?.(k, this.#last)))
      return 'strange';
    if (this.#last || at === 'all gone') return at;
    this.#later.set(k, at === 'gone');
    return 'later';
  }

  /** How many there are, and how many were done. */
  get count(): number {
    return this.#all.length;
  }
  get done(): number {
    return this.#done;
  }

  /** Do what a turn does: what goes through several things in it knows whose turn it is. */
  during<R>(fn: () => R): R {
    this.#done++;
    return turnNow.run(this as unknown as Turns<unknown, object>, fn);
  }

  worked(): void {
    this.#worked = true;
    this.#around?.worked();
  }

  /**
   * The same for a phrase on one alone. False where the page took that one away while the phrase waited to work it:
   * nothing was done to it, so it is as one that went before its turn, which is still to come, and no Dialog of its
   * is waited for (`a`: the phrase).
   */
  async tried(k: number, fn: () => Promise<unknown>, a?: Pick<StepAction, 'turn'>): Promise<boolean> {
    this.#worked = false;
    try {
      await this.during(fn);
      return true;
    } catch (e) {
      const { code } = e as PbError;
      if (this.#worked || (code !== 'E_STALE_REF' && code !== 'E_NOT_FOUND')) throw e;
      await this.#side.look(true);
      if (await this.#isThere(k)) throw e;
      this.#done--;
      if (a?.turn) a.turn.did = false;
      // It was waited for as long as a phrase waits.
      this.#line.missed = true;
      return false;
    }
  }

  /** The line goes on without one that went with its place: it is looked for once more at the line's end. */
  leaveOut(k: number, called: string): void {
    const look = () => this.#side.look(true);
    this.#line.left.push({ called, look, isThere: () => this.#isThere(k) });
  }

  async #isThere(k: number): Promise<boolean> {
    return !isAway(await this.#side.stands(this.#all[k]!));
  }

  async #wait(k: number, looked: boolean): Promise<T | Over> {
    const side = this.#side;
    this.#turn = k;
    if (!looked) await side.look(false);
    let beside: string | undefined;
    let same = 0;
    for (const end = Date.now() + side.timeout; ; ) {
      const now = await side.stands(this.#all[k]!);
      if (!isAway(now) || this.#lost.has(k)) return now;
      if (this.#line.missed && now === 'gone') {
        const was = beside;
        const { there, around } = (await this.#beside(k)) ?? {};
        beside = there;
        same = beside !== undefined && beside === was ? same + 1 : 1;
        if (beside !== undefined && same >= STILL) {
          if (around) return 'with its place';
          // Where one stands that may be it (a row that says `…` while it loads), it has its whole wait here.
          if (!this.#last && !(await side.mayStand?.(k, false))) return 'later';
        }
      }
      const left = end - Date.now();
      if (left <= 0) {
        this.#line.missed = true;
        for (let i = k; i < this.#all.length; i++) if (!(await this.#isThere(i))) this.#lost.add(i);
        return now === 'gone' && !this.#last && this.#done && (await this.#allGone()) ? 'all gone' : now;
      }
      await sleep(Math.min(GAP, left));
      await side.look(true);
    }
  }

  /**
   * Which of those beside one are there, in the same look. Undefined where that does not tell that the page is
   * done drawing: none is there, or none of those that come after it. Where the one whose turn it is around them
   * went with them, those beside that one tell it (`around`).
   */
  async #beside(k: number): Promise<{ there: string; around?: true } | undefined> {
    const there: number[] = [];
    let after = false;
    for (const step of [1, -1]) {
      for (let i = k + step, asked = 0; asked < NEAR && this.#all[i] !== undefined; i += step) {
        if (this.#lost.has(i)) continue;
        asked++;
        after ||= step === 1;
        if (await this.#isThere(i)) there.push(i);
      }
      if (after && !there.length) break;
    }
    if (there.length) return { there: there.join() };
    const up = this.#around;
    if (!up) return undefined;
    await up.#side.look(true);
    const beside = (await up.#isThere(up.#turn)) ? undefined : await up.#beside(up.#turn);
    return beside && { there: `around ${beside.there}`, around: true };
  }

  /**
   * Whether none of them is on the page any more, those done included: the list is away, or was cleared. Not
   * where they went with the one they stand in: that is the list only where those still to come went too.
   */
  async #allGone(): Promise<boolean> {
    for (const m of this.#all) if ((await this.#side.stands(m)) !== 'gone') return false;
    const up = this.#around;
    if (!up) return true;
    await up.#side.look(true);
    if ((await up.#side.stands(up.#all[up.#turn]!)) !== 'gone') return true;
    return !up.#last && up.#turn + 1 < up.#first && up.#allGone();
  }

  /** Those left out with the one they stood in stay away; one that is back had no turn, which stops the line. */
  async #noneBack(): Promise<void> {
    const { left } = this.#line;
    for (const end = Date.now() + this.#side.timeout; left.length; await sleep(GAP)) {
      for (const one of left) {
        await one.look();
        if (await one.isThere())
          throw new PbError('E_STATE', `${one.called} came back once the line was past it`, {
            possibleCause:
              'this may be because what was done in the one it stands in had the page draw that one again, slower than the others; a step that waits for it there does it at its turn',
          });
      }
      if (Date.now() >= end) return;
    }
  }
}

/** How a line goes on where one of several stayed away at its turn. */
interface Goes {
  /** What a message calls one of them. */
  what: string;
  /** Those that are there at their turn will do, however few (`any`). */
  any: boolean;
  /** The turn begins in the look that found them. */
  looked?: boolean;
}

/**
 * One of several at its turn, for a line that does something on each. Undefined where it is not there, or not
 * yet: once it is gone the log says so. Out of sight, or away where one stands that may be it, it stops the line,
 * and so it does where every other went with it.
 */
export async function inTurn<M, T extends object>(
  turns: Turns<M, T>,
  k: number,
  { what, any, looked }: Goes,
): Promise<T | undefined> {
  const at = await turns.at(k, looked);
  if (typeof at === 'object') return at;
  if (at === 'later') return undefined;
  const which = `${what} ${k + 1} of ${turns.count}`;
  if (at === 'hidden')
    throw new PbError('E_STATE', `${which} is out of sight`, {
      possibleCause:
        'this may be because what was done on the ones before had the page hide it; a line that names the ones meant leaves it out',
    });
  if (at === 'strange')
    throw new PbError('E_AMBIGUOUS', `${which} cannot be told apart since the page changed`, {
      possibleCause:
        'this may be because the page drew its elements again with nothing that tells them apart (no id, no row key, no text of their own), or calls this one something else by now; a step that names each one (by its text, its row or its place) finds it',
    });
  if (at === 'all gone' && !any && needsOne())
    throw new PbError('E_STATE', `${which} is gone, and every other with it: ${turns.done} done`, {
      possibleCause:
        'this may be because the page takes longer to draw them again than the step waits, or because what was done on one took them all away; "any" in place of "every" does those that are there at their turn',
    });
  if (at === 'with its place' && !any) turns.leaveOut(k, which);
  recordEvent({ type: 'log', level: any ? 'info' : 'warn', msg: `${which} is gone; skipped` });
  return undefined;
}

/**
 * Elements held in an app, a session or a page, gone through in turn: each as it is in the frame of its turn.
 * `named` is what the words that found them name now; things kept have none.
 */
export function heldTurns(
  h: DriverHost,
  held: readonly HeldNode[],
  timeout: number,
  named?: () => Promise<readonly PageNode[]>,
): Turns<HeldNode, PageNode & { held: HeldNode }> {
  return new Turns(held, {
    timeout,
    look: () => h.snap(),
    stands(x) {
      const snap = frameOn(h, h.last!);
      const [node] = x.in(snap);
      if (node) return { snap, node, held: x };
      return x.hides(snap) ? 'hidden' : 'gone';
    },
    async mayStand(k, last) {
      // There are several like it, and nothing tells which it is.
      if (held[k]!.mayBe(frameOn(h, h.last!))) return true;
      // Where the place they stood in is gone, none is there.
      const now = (await named?.().catch(() => undefined)) ?? [];
      return [...new Set(now.map((x) => x.snap))].some((snap) =>
        mayBeAmong(
          held,
          k,
          { snap, nodes: new Set(now.filter((x) => x.snap === snap).map((x) => x.node)) },
          last,
        ),
      );
    },
  });
}

/** The same of elements just found, each held as itself from here on. */
export const turnsOn = (
  h: DriverHost,
  nodes: readonly PageNode[],
  timeout: number,
  named?: () => Promise<readonly PageNode[]>,
): ReturnType<typeof heldTurns> =>
  heldTurns(
    h,
    nodes.map((n) => new HeldNode(h, n.snap, n.node)),
    timeout,
    named,
  );

/**
 * Whether one that is not told any more may be among those its words name in a frame: one that is none of the
 * others, and is called as it was, or stands where it stood, between those that were beside it. The others are
 * looked for in that very frame: in the next one, a list drawn again is all strangers.
 */
function mayBeAmong(
  all: readonly HeldNode[],
  k: number,
  now: { snap: Snapshot; nodes: ReadonlySet<SNode> },
  last: boolean,
): boolean {
  const told = new Map(all.flatMap((x, i) => x.in(now.snap).map((n) => [n, i] as const)));
  let before = -1;
  let may = false;
  for (const n of now.snap.nodes) {
    const i = told.get(n);
    if (i !== undefined) {
      if (may && k < i) return true;
      [before, may] = [i, false];
    } else if (now.nodes.has(n)) {
      if (wordsOn(n) === all[k]!.words) return true;
      may ||= before < k;
    }
  }
  // Once the rest are done and have left, what stands there by itself says nothing of one that was away.
  return may && (told.size > 0 || !last);
}
