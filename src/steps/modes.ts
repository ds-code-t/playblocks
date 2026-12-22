// How a block's failure counts, how a code condition is read as true, and the forms the condition,
// log and repeat blocks take (principle 25: the one table of each). The spec reader and writer read
// and write them, and the editor draws them with these words. What a step's failure does is the
// meaning of the mode word in front of it (`src/lexicon/definitions.ts`), so a project may add one.
import type { Engine } from '../backbone/index.ts';
import { definitionOf, FAILURE_WAYS, type IfItFails } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { profilesInForce } from './core.ts';

export type { IfItFails };

/** What a step's failure does by the mode word in front of it, by its meaning in force; nothing when it has none. */
export function failureOf(word: string): IfItFails | undefined {
  return definitionOf('mode', word, { profiles: profilesInForce() })?.def.ifItFails;
}

/** The first of the grammar's mode words whose meaning is a way of failing, when one is. */
function wordFor(how: IfItFails, engine: Engine): string | undefined {
  return engine.defs.words.find((x) => x.kind === 'mode' && failureOf(x.key) === how)?.key;
}

/** The mode word that says a way of failing: the first of the grammar's mode words whose meaning it is. */
export function modeWordFor(how: IfItFails, engine: Engine): string {
  const w = wordFor(how, engine);
  if (!w)
    throw new PbError('E_CONFIG', `no mode word in force says "${FAILURE_WAYS[how]}"`, {
      possibleCause: `this may be because a profile gave every mode word that said it another meaning ("mode:<word>": { "ifItFails": "${how}" } gives one back)`,
    });
  return w;
}

/**
 * Each way a step's failure can count that a mode word in force says, with that word and the
 * editor's words for it.
 */
export function failureWays(engine: Engine): { mode: IfItFails; word: string; words: string }[] {
  return (Object.keys(FAILURE_WAYS) as IfItFails[]).flatMap((mode) => {
    const word = wordFor(mode, engine);
    return word ? [{ mode, word, words: FAILURE_WAYS[mode] }] : [];
  });
}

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
 * a key; `rows`: the rows of a table). A slot over items may make the current item the context. Its
 * example is what the slot holds when the editor has just made it, as code writes it.
 */
export const REPEAT_SLOTS = [
  { slot: 'times', option: 'times', words: 'times', example: '3' },
  { slot: 'while', option: 'while', words: 'while', example: `'the "Next" Button is enabled'` },
  { slot: 'until', option: 'until', words: 'until', example: `'the "Next" Button is enabled'` },
  { slot: 'every', option: 'forEvery', words: 'for every', over: 'items', example: `'the "Order" Rows'` },
  { slot: 'any', option: 'forAny', words: 'for any', over: 'items', example: "'{{orders}}'" },
  { slot: 'rows', option: 'forEveryRow', words: 'for every row of', over: 'rows', example: "'shoppers'" },
] as const;
