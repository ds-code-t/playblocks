// How a block's failure counts, and how a code condition is read as true (principle 25: the one
// table of each). The library acts on them, the spec reader and writer read and write them, and the
// editor draws them with these words.

/** What a block's failure does to its test: stop it (the default), keep going marked failed, or ignore it. */
export const IF_IT_FAILS = [
  { mode: 'stop', words: 'stop the test' },
  { mode: 'soft', words: 'keep going, marked failed' },
  { mode: 'ignore', words: 'ignore it (true or false)' },
] as const;
export type IfItFails = (typeof IF_IT_FAILS)[number]['mode'];

/**
 * The helpers that say when a code condition is true, each with its words: a call around the value
 * (`isTrue(x)`), or, for `works`, an awaited call around a function (`await works(() => x)`).
 */
export const TRUE_WHEN = [
  { helper: 'isTrue', words: 'is true', form: 'call' },
  { helper: 'hasValue', words: 'has a value', form: 'call' },
  { helper: 'hasNoValue', words: 'has no value', form: 'call' },
  { helper: 'works', words: 'it works', form: 'await' },
] as const;
