// The doers: how each word of the grammar is done, keyed by the word as the binders are
// (`bind.ts`). A doer is written against the surface (`surface.ts`), which knows no word, so the
// same doer runs on a page and on a driver; one file holds each family of words (`input.ts`,
// `page.ts` …).
// A project may replace a shipped doer with `defineDoer` (principle 22).
import { PbError } from '../registry/index.ts';
import { type StepAction, word } from './grammar.ts';
import type { Surface } from './surface.ts';

/** What a doer is given: the surface in force and how values are read there. */
export interface DoKit {
  readonly surface: Surface;
  /** Human mode (what a person can do) or full access. */
  readonly mode: 'human' | 'full';
  /** A value as written, resolved where the phrase uses it; `how` says what it leaves as (typed, selected). */
  text(v: string | undefined, how?: string): string;
  /** A path written in a step: relative to the project, or absolute on this computer. */
  path(p: string): string;
  /** What only a test reaches (its places, its output folder), where the phrase runs in one. */
  readonly test?: TestSide;
}

/** What only a test reaches. */
interface TestSide {
  /** A named App's or Page's address, and what is noted once the browser is there (the app's version). */
  place(kind: 'app' | 'page', name: string): Promise<{ url: string; arrived(): Promise<void> }>;
  /** A file made on the spot in the test's output folder, holding the phrase's value; its path. */
  newFile(name: string, body: string | undefined): string;
}

/** The test side of a kit, or the word's clear refusal where the phrase runs in none. */
export function testSide(k: DoKit, word: string, what: string): TestSide {
  if (k.test) return k.test;
  throw new PbError('E_UNSUPPORTED', `"${word}" ${what} needs a test; this step runs on a live session`, {
    possibleCause:
      "this may be because a test's own data (its apps, pages and output folder) is read only when a test runs",
  });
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
