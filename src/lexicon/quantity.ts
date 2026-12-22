// The how-many words, defined once. `every` is the word for all of them; a bare count is exact;
// `the only` is a how-many word; `every` on nothing fails in an action and a loop alike; a count can
// stand after `for`; all of them are one kind of word.
//
// One row per word. Everything in the core that says how many reads this table: the reader (what may
// stand where), the writer (the noun's number), a check and a relation's object (holds), an action
// and a loop (take). A loop is an action's scope stretched over nested steps, so it takes what an
// action takes and has no column of its own. To add a how-many word: one row here.

import type { CountWord } from './tree.ts';

interface Quantity {
  /** The word as stored on a thing: its `quant`, or its count's `word` (`exactly` is the bare count). */
  word: string;
  /** wrap: the word wraps what it counts (every Row). count: the word and a number stand in front (at least 3 Rows). */
  shape: 'wrap' | 'count';
  /** The noun after it: one, many, or n (by the number). */
  noun: 'one' | 'many' | 'n';
  /** Offered where a word tests: the subject of a claim, the object of a relation. */
  test: boolean;
  /** Offered where a word acts: the target of an action, a context, a loop. */
  act: boolean;
  /** What a back reference says after it: them (true) or it. */
  many: boolean;
  /** As a test: does it hold, given how many members passed, how many there are, and the number written? */
  holds(passed: number, members: number, n: number): boolean;
  /**
   * As an action or a loop: how many members there must be at least, how many are taken at most (in
   * page order), and whether more than that is a failure. `none` acts on nothing at all.
   */
  take(n: number): { atLeast: number; atMost?: number; noMore?: boolean; none?: boolean };
}

const QUANTITY: readonly Quantity[] = [
  {
    word: 'every',
    shape: 'wrap',
    noun: 'one',
    test: true,
    act: true,
    many: true,
    // On nothing the evaluator applies the emptyEvery setting (fail by default) before it asks here.
    holds: (passed, members) => members > 0 && passed === members,
    take: () => ({ atLeast: 1 }),
  },
  {
    word: 'some',
    shape: 'wrap',
    noun: 'many',
    test: true,
    act: false,
    many: true,
    holds: (passed) => passed > 0,
    take: () => ({ atLeast: 0 }),
  },
  {
    word: 'any',
    shape: 'wrap',
    noun: 'one',
    test: false,
    act: true,
    many: true,
    // A typed `any` in a test is read as `some` (with a hint), so it tallies the same way.
    holds: (passed) => passed > 0,
    take: () => ({ atLeast: 0 }),
  },
  {
    word: 'no',
    shape: 'wrap',
    noun: 'one',
    test: true,
    act: true,
    many: false,
    holds: (passed) => passed === 0,
    take: () => ({ atLeast: 0, none: true }),
  },
  {
    word: 'exactly',
    shape: 'count',
    noun: 'n',
    test: true,
    act: true,
    many: true,
    holds: (passed, _members, n) => passed === n,
    take: (n) => ({ atLeast: n, atMost: n }),
  },
  {
    word: 'at least',
    shape: 'count',
    noun: 'n',
    test: true,
    act: true,
    many: true,
    holds: (passed, _members, n) => passed >= n,
    take: (n) => ({ atLeast: n }),
  },
  {
    word: 'at most',
    shape: 'count',
    noun: 'n',
    test: true,
    act: true,
    many: true,
    holds: (passed, _members, n) => passed <= n,
    take: (n) => ({ atLeast: 0, atMost: n }),
  },
  {
    word: 'more than',
    shape: 'count',
    noun: 'n',
    test: true,
    act: true,
    many: true,
    holds: (passed, _members, n) => passed > n,
    take: (n) => ({ atLeast: n + 1 }),
  },
  {
    word: 'fewer than',
    shape: 'count',
    noun: 'n',
    test: true,
    act: true,
    many: true,
    holds: (passed, _members, n) => passed < n,
    take: (n) => ({ atLeast: 0, atMost: Math.max(0, n - 1) }),
  },
  {
    word: 'the only',
    shape: 'count',
    noun: 'n',
    test: true,
    act: true,
    many: true,
    holds: (passed, members, n) => members === n && passed === n,
    take: (n) => ({ atLeast: n, atMost: n, noMore: true }),
  },
];

export const quantityOf = (word: string | undefined): Quantity | undefined =>
  word === undefined ? undefined : QUANTITY.find((q) => q.word === word);

/** The how-many word an order word is in front of a number of things (`greater than 3 Rows` is more than 3); undefined when it says no count. */
export function countWordOf(order: string): CountWord | undefined {
  const word = { 'greater than': 'more than', 'less than': 'fewer than' }[order] ?? order;
  return quantityOf(word)?.shape === 'count' ? (word as CountWord) : undefined;
}

/** A how-many word as a thing carries it: its row, and a count's number and how far off it may be. */
interface HowMany {
  row: Quantity;
  n?: unknown;
  within?: number;
}

/** The how-many word a thing carries: its wrapping word, else its count; undefined for a plain thing. */
export function quantityIn(th: {
  quant?: string;
  count?: { word: string; n: unknown; within?: number };
}): HowMany | undefined {
  const wrap = quantityOf(th.quant);
  if (wrap) return { row: wrap };
  const count = th.count ? quantityOf(th.count.word) : undefined;
  return count ? { row: count, n: th.count!.n, within: th.count!.within } : undefined;
}

/** Does a how-many word hold, its number (`n`) off by no more than its margin (`exactly 3 Rows within 1`)? */
export function howManyHolds(how: HowMany, passed: number, members: number, n: number): boolean {
  if (!how.within) return how.row.holds(passed, members, n);
  for (let k = n - how.within; k <= n + how.within; k++) if (how.row.holds(passed, members, k)) return true;
  return false;
}

/** What a how-many word takes where it acts: a margin lets there be that many fewer, or more where more would fail. */
export function howManyTaken(how: HowMany, n: number): ReturnType<Quantity['take']> {
  const take = how.row.take(n);
  const off = how.within ?? 0;
  return {
    ...take,
    atLeast: Math.max(0, take.atLeast - off),
    ...(take.noMore && take.atMost !== undefined ? { atMost: take.atMost + off } : {}),
  };
}
