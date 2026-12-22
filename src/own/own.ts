// What PlayBlocks itself costs a test, counted where the work is done: `own('read', fn)` times a
// piece of its work and hands back its result. The time goes on the account the work belongs to: the
// phrase that caused it, the bell's work after it too, so two flows at once are told apart; work
// outside every phrase (the test's start and end) goes on the test's. A moment in which several
// pieces ran counts once. Nothing in a step waits for a count or reads one.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Cost, Heap, OwnPart, PhraseCost } from './cost.ts';
import { heapSoFar, heapStarts, STRETCH_PHRASES, stretchEnds } from './heap.ts';

/** A clock that runs while anything it times is under way. */
class Clock {
  #running = 0;
  #since = 0;
  #ms = 0;
  start(now: number): void {
    if (this.#running++ === 0) this.#since = now;
  }
  stop(now: number): void {
    if (--this.#running === 0) this.#ms += now - this.#since;
  }
  read(now: number): number {
    return this.#ms + (this.#running ? now - this.#since : 0);
  }
}

/** One phrase's account, or the test's. */
export class Account {
  readonly all = new Clock();
  readonly #parts = new Map<OwnPart, Clock>();
  calls = 0;
  /** Its number in the test, where a record entry asked for it (`told`). */
  n?: number;
  /** The page the phrase ran on (its address, no query), and whether the phrase before it ran there too. */
  page?: string;
  #moved = false;
  /** What the step may take of PlayBlocks' own work (ms). */
  #budget?: number;
  #told = '';

  part(p: OwnPart): Clock {
    let c = this.#parts.get(p);
    if (!c) this.#parts.set(p, (c = new Clock()));
    return c;
  }

  cost(): Cost {
    const now = performance.now();
    const parts: Cost['parts'] = {};
    const each = [...this.#parts].map(([p, c]) => [p, Math.round(c.read(now))] as const);
    for (const [p, ms] of each.sort((a, b) => b[1] - a[1])) if (ms) parts[p] = ms;
    const ms = Math.round(this.all.read(now));
    return {
      ms,
      parts,
      calls: this.calls,
      ...(this.#budget && ms > this.#budget ? { over: this.#budget } : {}),
      ...(this.#moved ? { page: this.page } : {}),
    };
  }

  /**
   * What it came to so far, for the phrase's entry, with the step's budget and the page it ran on;
   * work that comes later is told at the test's end (`endTest`).
   */
  told(on: { budget?: number; page?: string } = {}): Cost & { n: number } {
    if (this.n === undefined) {
      this.#budget = on.budget;
      this.page = on.page ?? accounts.at(-1)?.page;
      this.#moved = this.page !== accounts.at(-1)?.page;
      this.n = accounts.push(this);
      if (this.n % STRETCH_PHRASES === 0) stretchEnds();
    }
    const cost = this.cost();
    this.#told = JSON.stringify(cost);
    return { n: this.n, ...cost };
  }

  /** What it came to, when that is more than its entry said. */
  late(): (Cost & { n: number }) | undefined {
    const cost = this.cost();
    return JSON.stringify(cost) === this.#told ? undefined : { n: this.n!, ...cost };
  }
}

/** A piece of work under way: an inner piece of another part takes its time from the outer one. */
interface Piece {
  part: OwnPart;
  /** Everything inside it is its own, whatever part it names. */
  whole: boolean;
  inner: number;
  done: boolean;
}

const here = new AsyncLocalStorage<{ account: Account; piece?: Piece }>();
/** The test's own account: what no phrase caused. */
let rest = new Account();
/** The accounts the test's entries name, by their number less one. */
let accounts: Account[] = [];
/** The whole test's own work, whichever account it goes on. */
let every = new Clock();

/** A test starts: its accounts are empty, and its first stretch of memory starts. */
export function beginTest(): void {
  rest = new Account();
  accounts = [];
  every = new Clock();
  heapStarts();
}

/** What a test's own work came to, for the test's entry. */
export interface TestCost extends Partial<Heap> {
  /** Outside every phrase. */
  test: Cost;
  /** In the whole test (ms), a moment counted once whichever phrases' work ran in it. */
  all: number;
  /** The phrases whose work went on after their entry was written (the bell's), with what they came to. */
  late: (Cost & { n: number })[];
}

/** The test ends: what it cost, and its last stretch of memory. */
export function endTest(): TestCost {
  stretchEnds();
  const { heap, before } = heapSoFar();
  return {
    test: rest.cost(),
    all: Math.round(every.read(performance.now())),
    late: accounts.map((a) => a.late()).filter((c): c is Cost & { n: number } => !!c),
    ...(heap.length ? { heap, ...(before.length ? { before } : {}) } : {}),
  };
}

/** What the running test's phrases have cost so far, and its memory: what a signal is asked live. */
export const costsNow = (): { phrases: PhraseCost[] } & Heap => ({
  phrases: accounts.map((a) => ({ own: a.cost(), page: a.page })),
  ...heapSoFar(),
});

/** Run a phrase on an account of its own: everything it does and starts goes on it. */
export function counted<T>(fn: (account: Account) => T): T {
  const account = new Account();
  return here.run({ account }, () => fn(account));
}

/** The account the work under way goes on. */
export const accountHere = (): Account => here.getStore()?.account ?? rest;

/**
 * Time a piece of PlayBlocks' own work, sync or async, and hand back its result. Inside another
 * piece its time is its own part's, not the outer one's; with `whole`, what is inside is this part's.
 */
export function own<T>(part: OwnPart, fn: () => T, whole = false): T {
  const at = here.getStore();
  const around = at?.piece && !at.piece.done ? at.piece : undefined;
  if (around?.whole) {
    part = around.part;
    whole = true;
  }
  // A piece of its own part beside it: the outer one's time runs on.
  const outer = around?.part === part ? undefined : around;
  const account = at?.account ?? rest;
  const piece: Piece = { part, whole, inner: 0, done: false };
  const t0 = performance.now();
  const test = every;
  test.start(t0);
  account.all.start(t0);
  account.part(part).start(t0);
  if (outer && outer.inner++ === 0) account.part(outer.part).stop(t0);
  const end = () => {
    const t = performance.now();
    piece.done = true;
    // Its own part stands still while something inside it runs on.
    if (!piece.inner) account.part(part).stop(t);
    if (outer && --outer.inner === 0 && !outer.done) account.part(outer.part).start(t);
    account.all.stop(t);
    test.stop(t);
  };
  let got: T;
  try {
    got = here.run({ account, piece }, fn);
  } catch (e) {
    end();
    throw e;
  }
  if (typeof (got as { then?: unknown } | undefined)?.then !== 'function') {
    end();
    return got;
  }
  return (got as unknown as Promise<unknown>).then(
    (v) => {
      end();
      return v;
    },
    (e) => {
      end();
      throw e;
    },
  ) as T;
}
