// The doers: how each word of the grammar is done, keyed by the word as the binders are
// (`bind.ts`). A doer is written against the surface (`surface.ts`), which knows no word, so the
// same doer runs on a page and on a driver; one file holds each family of words (`input.ts`,
// `page.ts` …).
// A project may replace a shipped doer with `defineDoer` (principle 22).
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Page } from '@playwright/test';
import { categoryList, typeTags } from '../element-types/index.ts';
import type { ReadAs } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { mapReferences } from '../template/index.ts';
import type { Painted } from './pictured.ts';
import { verbRead } from './core.ts';
import { type StepAction, type Target, word } from './grammar.ts';
import { intoField, lastTypeOf, textReadAs, valueReadAs } from './readas.ts';
import { changeSetting } from './settingline.ts';
import type { Gave } from './itvalue.ts';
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
  /** A value as written, resolved where the phrase uses it; `how` says what it leaves as (typed, selected). */
  text(v: string | undefined, how?: string): string;
  /** A value as written, resolved to what it holds (text, a number, a map, a list); `whole`: an element it names is that element. */
  value(v: string, whole?: boolean): unknown;
  /** A path written in a step: relative to the project, or absolute on this computer. */
  path(p: string): string;
  /** What the phrase before gave, read for this one (`it`). */
  it(): unknown;
  /** What the phrase before gave, before anything is read of it. */
  gave(): Gave | undefined;
  /** What a value written with a type came as, and the type: for the record of one that does not say so itself. */
  came?(v: string): Pick<ReadAs, 'type' | 'original'> | undefined;
  /** Keep a value by the phrase's saving rules: its name, its place, its marks and how it goes in; `read` is what it came as. */
  keep(a: StepAction, v: unknown, read?: Pick<ReadAs, 'type' | 'original'>): void;
  /** What a run is passed: the value or the thing its phrase reads, where that says it is. */
  handed(from: StepAction): Promise<unknown>;
  /** Let a saved value go, by its name. */
  forget(name: string): void;
  /** A line in the run log, at a level. */
  say(level: string, msg: string): void;
  /** Say in a session's reply what a phrase did: a session keeps no log. */
  reply?(msg: string): void;
  /** Run step lines one after another, each with `it` as it is now; what the last one gave. */
  lines(lines: string[], it?: () => unknown): Promise<unknown>;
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
  /** The page the line is on; none where no browser is open. */
  page(): Page | undefined;
  /** Keep a picture with the run, under its caption, as it was painted over. */
  picture(name: string, png: Buffer, was: Painted): Promise<void>;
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

/** The step lines a verb's own way is: one or several, `{{value}}` the value the step gives. */
export const wayLines = (way: string, value: string): string[] =>
  way
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => mapReferences(l, (raw) => (raw === 'value' ? value : undefined)));

/** The verbs of the project's own being done, outermost first: a way may do another verb, or its own on what is inside. */
const doing = new AsyncLocalStorage<string[]>();
/** How deep a verb may do itself: no page is nested so, and one that never ends is stopped here. */
const DEEPEST = 50;

/** A verb of the project's own: the steps its definition says, for each element the phrase names. */
const ownWay: Doer = async (a, k) => {
  const under = [...(doing.getStore() ?? []), a.word];
  if (under.filter((w) => w === a.word).length > DEEPEST)
    throw new PbError(
      'E_CONFIG',
      `the way to ${a.word} never ends: it does ${a.word} again, ${DEEPEST} deep`,
      {
        possibleCause: `this may be because a line of its way says ${a.word}, or a verb whose way does`,
      },
    );
  return doing.run(under, () => ownSteps(a, k));
};

const ownSteps: Doer = async (a, k) => {
  const lines = wayLines(a.way!, a.value === undefined ? '' : k.text(a.value));
  k.say('info', `${a.word} runs "${lines.join('; ')}" (its own definition)`);
  if (!a.target) return k.lines(lines);
  // Found first, then done: looking for a thing tries again, and a step of the way is never done twice.
  const hits: unknown[] = [];
  await k.surface.each({ ...a, turn: undefined }, a.target, async (hit) => {
    hits.push(hit);
  });
  let last: unknown;
  const on: unknown[] = [];
  const one = async (hit: unknown) => {
    on.push(hit);
    // `it` is the element on every line of the way.
    last = await k.lines(lines, () => k.surface.them([hit]));
  };
  if (hits.length > 1) {
    // Each by its turn, as a phrase on `them` has it: what was done on one may take the next away.
    const them: StepAction['target'] = { it: true };
    await k.surface.them(hits);
    await k.surface.each({ ...a, target: them }, them, one);
  } else for (const hit of hits) await one(hit);
  if (on.length) await k.surface.them(on);
  // What it did it to is what it gives, unless its definition says that it gives something else.
  const { gives } = verbRead(a.word) ?? {};
  return gives && gives.shape !== 'the element' ? last : undefined;
};

/** The doer of a phrase's word, if it has one for what the phrase acts on. */
export function doerOf(a: StepAction): Doer | undefined {
  const x =
    a.way !== undefined
      ? { d: ownWay, takes: undefined }
      : a.setting !== undefined
        ? { d: changeSetting, takes: undefined }
        : doers.get(a.word);
  if (!x || (x.takes && !x.takes(a))) return undefined;
  const need = bareNeed(a);
  return (p, k) => {
    const kit = p.readAs ? readingAs(k, p) : k;
    return x.d(p, need ? needing(kit, p, need) : kit);
  };
}

/** The kit reading each slot of the phrase through the value types it is written with. */
function readingAs(k: DoKit, a: StepAction): DoKit {
  const came = new Map<string, Pick<ReadAs, 'type' | 'original'>>();
  return Object.create(k, {
    text: {
      value: (v: string | undefined, how?: string) =>
        textReadAs(a, v, { text: () => k.text(v, how), value: () => k.value(v ?? '') }, intoField(how)),
    },
    value: {
      value(v: string) {
        const original = k.value(v);
        const type = lastTypeOf(a, v, original);
        if (type) came.set(v, { type, original });
        return valueReadAs(a, v, original);
      },
    },
    came: { value: (v: string) => came.get(v) },
  });
}

/**
 * The tag a word needs of its thing, where the thing is a bare reference (`it`, a stored thing):
 * its type is known only when it resolves, so the need is asked then (principle 24). A thing
 * named with its type was checked when the line was read.
 */
function bareNeed(a: StepAction): string | undefined {
  if (!a.target || !('it' in a.target)) return undefined;
  const needs = verbRead(a.word)?.needs;
  return typeof needs === 'string' ? needs : needs?.thing;
}

/** The kit with its surface asking a word's need of the element a bare reference resolves to, once. */
function needing(k: DoKit, a: StepAction, need: string): DoKit {
  let asked = false;
  const ask = async (hit: unknown) => {
    if (asked) return;
    asked = true;
    const types = categoryList()
      .map((c) => c.name)
      .filter((t) => typeTags(t).includes(need));
    if (types.length && (await k.surface.isA(hit, types))) return;
    throw new PbError('E_INPUT', `"${a.word}" needs the tag ${need}, which what "it" is does not carry`, {
      possibleCause: types.length
        ? `this may be because "it" is none of the types that carry ${need} (${types.slice(0, 6).join(', ')})`
        : `this may be because no type in force carries ${need}`,
    });
  };
  return Object.create(k, {
    surface: {
      get() {
        const s = k.surface;
        return {
          ...s,
          each: (p: StepAction, thing: Target, visit: (hit: unknown) => Promise<unknown>) =>
            s.each(p, thing, async (hit) => {
              await ask(hit);
              return visit(hit);
            }),
          async now(p: StepAction, thing: Target, mode?: 'human' | 'full') {
            const hits = await s.now(p, thing, mode);
            if (hits[0] !== undefined) await ask(hits[0]);
            return hits;
          },
        };
      },
    },
  });
}

/** The words that have a doer, for the test that holds binders and doers in step. */
export function doerWords(): string[] {
  return [...doers.keys()];
}
