// How a block's failure counts, how a code condition is read as true, and the forms the condition,
// log and repeat blocks take (principle 25: the one table of each). The spec reader and writer read
// and write them, and the editor draws them with these words.

/**
 * What a block's failure does to its test: stop it (the default), keep going marked failed, or
 * ignore it; `word` is the grammar's mode word that says it in front of a step.
 */
export const IF_IT_FAILS = [
  { mode: 'stop', word: 'ensure', words: 'stop the test' },
  { mode: 'soft', word: 'verify', words: 'keep going, marked failed' },
  { mode: 'ignore', word: 'try', words: 'ignore it (true or false)' },
] as const;

/** How a step's failure counts, by the mode word in front of it; nothing for `ensure`, the default. */
export function failureOf(word: string | undefined): 'soft' | 'ignore' | undefined {
  const m = IF_IT_FAILS.find((x) => x.word === word)?.mode;
  return m === 'soft' || m === 'ignore' ? m : undefined;
}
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

/**
 * The forms of the one condition block. `if` asks a condition. The others ask whether the steps of
 * their question work, through a helper of the library (`await attempt('…', async () => { … })`),
 * and are named by the grammar's mode word for what a no does there (`try`: it goes on quietly).
 * `word` is a word of the grammar: the block shows the form by it.
 */
export const IF_FORMS = [
  { form: 'if', word: 'if' },
  { form: 'try', word: 'try', helper: 'attempt' },
  { form: 'verify', word: 'verify', helper: 'verify' },
] as const;

/**
 * What a log block is, each with the words the editor shows for it: a log at a level or a plain
 * container (the `type` option of `log()`), or the container a helper of the library makes
 * (`ensure(…)`: a failure inside stops the test; `verify(…)`: it is a soft failure).
 */
export const LOG_TYPES = [
  { type: 'log', words: 'log' },
  { type: 'container', words: 'container' },
  { type: 'ensure', words: 'ensure', helper: 'ensure' },
  { type: 'verify', words: 'verify', helper: 'verify' },
  { type: 'trace', words: 'trace' },
  { type: 'debug', words: 'debug' },
  { type: 'info', words: 'info' },
  { type: 'warn', words: 'warning' },
  { type: 'error', words: 'error' },
] as const;

/**
 * What a repeat block's slot may be: the option of `repeat()` that holds it, the words the editor
 * shows for it, and, when it goes through a list, what the list is (`items`: elements, a saved list,
 * a key; `rows`: the rows of a table). A slot over items may make the current item the context.
 */
export const REPEAT_SLOTS = [
  { slot: 'times', option: 'times', words: 'times' },
  { slot: 'while', option: 'while', words: 'while' },
  { slot: 'until', option: 'until', words: 'until' },
  { slot: 'every', option: 'forEvery', words: 'for every', over: 'items' },
  { slot: 'any', option: 'forAny', words: 'for any', over: 'items' },
  { slot: 'rows', option: 'forEveryRow', words: 'for every row of', over: 'rows' },
] as const;
