// The doers: how each word of the grammar is done, keyed by the word as the binders are
// (`bind.ts`). A doer is written against the surface (`surface.ts`), which knows no word, so the
// same doer runs on a page and on a driver; one file holds each family of words (`input.ts`,
// `page.ts` …).
// A project may replace a shipped doer with `defineDoer` (principle 22).
import { PbError } from '../registry/index.ts';
import { type StepAction, type Target, word } from './grammar.ts';
import type { Surface } from './surface.ts';

/** What a doer is given: the surface in force and how values are read there. */
export interface DoKit {
  readonly surface: Surface;
  /** Human mode (what a person can do) or full access. */
  readonly mode: 'human' | 'full';
  /** How long the phrase waits and looks (ms). */
  readonly timeout: number;
  /** Whether a failure of this phrase is soft here (its word's definition), and if so record it. */
  failSoftly(a: StepAction, err: Error): boolean;
  /** Does a condition hold now (the one rule of the loop, on this surface)? */
  holds(a: StepAction): Promise<boolean>;
  /** The templates a text leaves unfilled. */
  unfilled(v: string): string[];
  /** A past or new check (`was visible`, `has appeared`), where the surface keeps a timeline. */
  past?(a: StepAction): Promise<void>;
  /** A value as written, resolved where the phrase uses it; `how` says what it leaves as (typed, selected). */
  text(v: string | undefined, how?: string): string;
  /** A value as written, resolved to what it holds (text, a number, a map, a list). */
  value(v: string): unknown;
  /** A path written in a step: relative to the project, or absolute on this computer. */
  path(p: string): string;
  /** What the phrase before gave (`it`). */
  it(): unknown;
  /** Keep a value by the phrase's saving rules: its name, its place, its marks and how it goes in. */
  keep(a: StepAction, v: unknown): void;
  /** Let a saved value go, by its name. */
  forget(name: string): void;
  /** A line in the run log, at a level. */
  say(level: string, msg: string): void;
  /** Frozen copies of the elements a thing names (what each showed, its attributes), where the surface has a page. */
  copies?(thing: Target): Promise<unknown[]>;
  /** What only a test reaches (its places, its output folder), where the phrase runs in one. */
  readonly test?: TestSide;
}

/** What only a test reaches. */
export interface TestSide {
  /** A named App's or Page's address, and what is noted once the browser is there (the app's version). */
  place(kind: 'app' | 'page', name: string): Promise<{ url: string; arrived(): Promise<void> }>;
  /** A file made on the spot in the test's output folder, holding the phrase's value; its path. */
  newFile(name: string, body: string | undefined): string;
  /** The values of the step this phrase is nested in (`passing the current context`). */
  parent(): Record<string, unknown>;
  /** A named step of the test, by its name, ready to run on this page. */
  named(name: string): (() => Promise<unknown>) | undefined;
  /** The names of the test's named steps, for a refusal's candidates. */
  namedKeys(): string[];
  /** The running test's title. */
  title(): string | undefined;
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

const doers = new Map<string, { d: Doer; takes?: (a: StepAction) => boolean }>();

/**
 * How a word is done, keyed by the word's key; a key the grammar lacks fails at once. `takes` says
 * what of the word the doer does where the word has several things it acts on (`close` an element
 * here; a browser, a tab or an app is the side's own).
 */
export function defineDoer(key: string, d: Doer, takes?: (a: StepAction) => boolean): void {
  doers.set(word(key), { d, ...(takes ? { takes } : {}) });
}

/** The doer of a phrase's word, if it has one for what the phrase acts on. */
export function doerOf(a: StepAction): Doer | undefined {
  const x = doers.get(a.word);
  return x && (!x.takes || x.takes(a)) ? x.d : undefined;
}

/** The words that have a doer, for the test that holds binders and doers in step. */
export function doerWords(): string[] {
  return [...doers.keys()];
}
