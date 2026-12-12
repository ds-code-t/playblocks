// The how-many words, defined once (held by Dan on 2026-12-11: every in place of all, 15:56; a bare
// count is exact, 16:05; the only, 16:14; every on nothing fails in an action and a loop alike,
// 17:42; a count after for, 18:25; one kind of word, 18:45). The same rows as QUANT in
// sandbox/grammar/index.html.
//
// One row per word. Everything in the core that says how many reads this table: the reader (what may
// stand where), the writer (the noun's number), a check and a relation's object (holds), an action
// and a loop (take). A loop is an action's scope stretched over nested steps, so it takes what an
// action takes and has no column of its own. To add a how-many word: one row here.

export interface Quantity {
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

export const QUANTITY: readonly Quantity[] = [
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

/** The how-many word a thing carries: its wrapping word, else its count; undefined for a plain thing. */
export function quantityIn(th: {
  quant?: string;
  count?: { word: string; n: unknown };
}): { row: Quantity; n?: unknown } | undefined {
  const wrap = quantityOf(th.quant);
  if (wrap) return { row: wrap };
  const count = th.count ? quantityOf(th.count.word) : undefined;
  return count ? { row: count, n: th.count!.n } : undefined;
}
