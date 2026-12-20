// The doers: how each word of the grammar is done, keyed by the word as the binders are
// (`bind.ts`). A doer is written against the surface (`surface.ts`), which knows no word, so the
// same doer runs on a page and on a driver; one file holds each family of words (`input.ts` …).
// A project may replace a shipped doer with `defineDoer` (principle 22).
import { type StepAction, word } from './grammar.ts';
import type { Surface } from './surface.ts';

/** What a doer is given: the surface in force and how values are read there. */
export interface DoKit {
  readonly surface: Surface;
  /** Human mode (what a person can do) or full access. */
  readonly mode: 'human' | 'full';
  /** A value as written, resolved where the phrase uses it; `how` says what it leaves as (typed, selected). */
  text(v: string | undefined, how?: string): string;
}

/** How one word is done; what it gives back is `it` for the phrase after it. */
type Doer = (a: StepAction, k: DoKit) => Promise<unknown>;

const doers = new Map<string, Doer>();

/** How a word is done, keyed by the word's key; a key the grammar lacks fails at once. */
export function defineDoer(key: string, d: Doer): void {
  doers.set(word(key), d);
}

/** The doer of a phrase's word, if it has one. */
export function doerOf(a: StepAction): Doer | undefined {
  return doers.get(a.word);
}

/** The words that have a doer, for the test that holds binders and doers in step. */
export function doerWords(): string[] {
  return [...doers.keys()];
}
