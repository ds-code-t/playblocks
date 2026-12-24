// `it` as a value: what a phrase gives the one after it (`get the "Total" Text, then enter it into the
// "Amount" Textbox`). A phrase that reads, keeps or runs something gives its value. One that acts on a
// thing, or checks one, gives the thing, which is read when a phrase asks what it says. It goes with the
// line, and with the steps nested under it, so steps that run beside each other each have their own.
import { AsyncLocalStorage } from 'node:async_hooks';
import { data, flowAround, NamedElement, type Scope } from '../data/index.ts';
import { writeNode } from '../backbone/index.ts';
import { type Operand, standsFor } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { hasReference, isKey, referenceRoots, registerName } from '../template/index.ts';
import { stepEngine } from './core.ts';
import { said, type StepAction } from './grammar.ts';

/** What a phrase gave the one after it. */
export interface Gave {
  /** What it gave back, as `pb()` returns it. */
  value?: unknown;
  /** The thing it was on, or each of several, kept as it is when a phrase asks: a phrase on a thing has no value of its own. */
  thing?: () => Promise<unknown>;
  /** The words that find it again, or each of several by its place among them. */
  words?: (many: boolean) => ((k: number) => string) | undefined;
  /** The value says only how a check went, so nothing after it is about that value. */
  check?: true;
  /** The phrase itself, for the one after it to name where it gave nothing. */
  by?: StepAction;
}

/** The name `it` goes by in a template. */
export const IT = 'it';

/** What `it` is at the start of a line, by the scope that runs the line; under a line that holds nested steps it is that line's. */
const its = new WeakMap<Scope, Gave>();
const heads = new WeakSet<Scope>();

/** What a phrase being done was given for `it`, and for what its value slots name (`readName`). */
const asked = new AsyncLocalStorage<{
  by: unknown;
  scope: Scope;
  it?: { value: unknown };
  reads: unknown[];
}>();

/** What `it` and `them` pass over: a value of a type the grammar in force tags `metadata` (a key). */
let passOver: (value: unknown) => boolean = isKey;
export function passOverIt(f: (value: unknown) => boolean): void {
  passOver = f;
}

/** What a phrase gave, for the lines after its own that the same scope runs. */
export function giveTo(scope: Scope, gave: Gave): void {
  if (!heads.has(scope)) its.set(scope, gave);
}

/** What the line that a scope is the step of gives the steps nested under it, each of them the same. */
export function giveUnder(scope: Scope, gave: Gave = {}): void {
  its.set(scope, gave);
  heads.add(scope);
}

/** What `it` is for a line that a scope runs, before its first phrase, and whether the line it is nested under says so. */
export const givenAtStart = (scope: Scope): { gave?: Gave; under: boolean } => ({
  gave: its.get(scope),
  under: heads.has(scope),
});

export function setIt(value: unknown): void {
  if (!passOver(value)) giveTo(data.scope, { value });
}

/** Whether a phrase is on a thing, or checks one: what it gives the next is that thing. */
export const onThing = (a: StepAction): boolean => {
  const about = (o: Operand | undefined): boolean => {
    if (o?.kind === 'of') return about(o.inside);
    return o?.kind === 'list' ? o.items.some(about) : o?.kind === 'thing' || o?.kind === 'it';
  };
  // What a check of the past asks of may be gone.
  return !a.tense && (!!a.target || about(a.lex?.query ?? a.lex?.check?.subject));
};

/**
 * What a phrase gave the one after it: its value where it has one of its own, else the thing it was on
 * (`thing` tells it). A check that failed softly found nothing that holds, so it gives `false`.
 */
export function gaveBy(a: StepAction, value: unknown, check: boolean, thing: () => Gave | undefined): Gave {
  const it = (value === undefined || (check && value === true)) && onThing(a) ? thing() : undefined;
  return { ...it, value, ...(check ? { check: true } : {}), by: a };
}

/** Whether a phrase only says where to look, or what a name stands for, and gives nothing: `it` is what it was before it. */
export const onlyPlaces = (a: StepAction): boolean =>
  a.word === 'in' || a.word === 'opener.hood' || !!a.define || !!a.given;

/** What a phrase gave, unless it is of a type that `it` passes over: then what was given before it stands. */
export const gaveOr = (gave: Gave, before: Gave | undefined): Gave =>
  passOver(gave.value) ? (before ?? {}) : gave;

/** `{{it}}`: in a phrase, what was read for it; in a test's code, what the last line gave back, in a flow's the last of its own. */
export function currentIt(): unknown {
  const now = asked.getStore();
  if (now?.it && now.scope === data.scope) return now.it.value;
  const flow = flowAround(data.scope);
  for (let s: Scope | undefined = data.scope; s; s = s === flow ? undefined : s.parent)
    if (its.has(s)) return its.get(s)!.value;
  return undefined;
}
registerName(IT, currentIt);

/** Whether what was given is a value that a claim about `it` compares: no element, and not how a check went. */
export function saidValue(gave: Gave | undefined): { value: unknown } | undefined {
  if (!gave || gave.thing || gave.check || gave.value === undefined) return undefined;
  const { value } = gave;
  return elementsIn(value).length ? undefined : { value };
}

/** The elements a value is, one or several and nothing else; none for any other value. */
export function elementsIn(value: unknown): NamedElement[] {
  const all = Array.isArray(value) ? value : [value];
  return all.every((v) => v instanceof NamedElement) ? all : [];
}

/**
 * The elements a phrase gave that is on none of its own: what a run handed back, or a kept one it read; and of
 * several that a `get` names, each that is one, found there or kept. They are `it` after it.
 */
export function elementsGiven(a: StepAction, value: unknown): NamedElement[] {
  if (!a.whole || !a.lex) return onThing(a) ? [] : elementsIn(value);
  return (Array.isArray(value) ? value : [value]).filter((v) => v instanceof NamedElement);
}

/** What an action on an element gives a test's code is a short reference; the element it stands for, kept when it is asked for. */
const refersTo = new WeakMap<object, NonNullable<Gave['thing']>>();
export function referenceTo<T extends object>(reference: T, thing: Gave['thing']): T {
  if (thing) refersTo.set(reference, thing);
  return reference;
}

/**
 * What steps that ran gave back, for the phrase that ran them: an element their last action was on is that element,
 * and so is each of a list of such.
 */
export async function handedBack(value: unknown): Promise<unknown> {
  const thing = (v: unknown) => (v && typeof v === 'object' ? refersTo.get(v) : undefined);
  if (!Array.isArray(value)) return (await thing(value)?.()) ?? value;
  if (!value.some(thing)) return value;
  const each = await Promise.all(value.map(async (v) => (await thing(v)?.()) ?? v));
  // An action that was on several stands for each of them, in a list of things alone.
  return each.every((v) => elementsIn(v).length) ? each.flat() : each;
}

const reads = new Set<string>();
/** The name a phrase's value slot refers to what it reads by, by its place among the phrase's `reads`. */
export function readName(k: number): string {
  const name = `__read${k}`;
  if (!reads.has(name)) {
    reads.add(name);
    registerName(name, () => asked.getStore()?.reads[k]);
  }
  return name;
}

/** A text of a phrase as its line writes it: what a slot reads stands in the line's own words. */
export const asWritten = (a: StepAction, text: string): string =>
  (a.reads ?? []).reduce(
    (t, { reading }, k) => t.replaceAll(`{{${readName(k)}}}`, writeNode(stepEngine(), reading)),
    text,
  );

/** Whether an object is only its fields: what a phrase and a file of data are made of, and no thing kept. */
export const isPlain = (x: object): boolean => {
  const proto = Object.getPrototypeOf(x) as unknown;
  return proto === Object.prototype || proto === null;
};

/**
 * Every text a phrase holds that has a template in it: its values, inputs, nested descriptions, however deep
 * one stands (a name in a place in a thing in a list).
 */
export function phraseStrings(phrase: unknown): string[] {
  const out: string[] = [];
  const met = new Set<object>();
  const walk = (x: unknown): void => {
    if (typeof x === 'string') {
      if (hasReference(x)) out.push(x);
      return;
    }
    if (!x || typeof x !== 'object' || met.has(x)) return;
    met.add(x);
    const list = Array.isArray(x);
    if (!list && !isPlain(x)) return;
    // A value the evaluator reads holds its reference without the braces.
    const { quote, text } = x as { quote?: unknown; text?: unknown };
    if (quote === 'template' && typeof text === 'string') out.push(`{{${text}}}`);
    for (const v of list ? x : Object.values(x)) walk(v);
  };
  walk(phrase);
  return out;
}

/** The same of a phrase without the reading it was bound from, which says them once more. */
const phraseTexts = ({ reading: _, ...rest }: StepAction): string[] => phraseStrings(rest);

const readingOf = (a: StepAction): unknown => a.reading ?? a;

/** Whether a phrase uses a value that is read before its word is done: `it`, or what a value slot names. */
export function asksValues(a: StepAction): boolean {
  if (asked.getStore()?.by === readingOf(a)) return false;
  if (a.reads || a.fromIt) return true;
  return phraseTexts(a).some((t) => referenceRoots(t).includes(IT));
}

/** Where a phrase that asks for values runs. */
export interface Asking {
  /** The phrase as a failure says it. */
  said: string;
  /** A check compares what is not there as any other value; every other phrase needs it. */
  check: boolean;
  /** What the phrase before gave; undefined where there is none. */
  gave(): Gave | undefined;
  /** What a value slot names, read as a save reads it. */
  read(slot: NonNullable<StepAction['reads']>[number]): Promise<unknown>;
}

/** Whether a phrase cannot be done without what `it` is: a slot of it holds nothing else. */
const needsIt = (a: StepAction, texts: string[], check: boolean): boolean =>
  !!a.fromIt || (!check && texts.some((t) => t.trim() === `{{${IT}}}`));

/** What a reference that finds nothing gives (`null`) is as little a value as what a phrase that gives nothing gives. */
const isNothing = (v: unknown): v is null | undefined => v === undefined || v === null;

const whyNothing = (value: unknown): string => {
  if (value === null) return 'nothing was saved under the name it reads, or what was saved there is null';
  return value === undefined
    ? '"it" is what the phrase just before gave; a name reaches further (get the "Total" Text as "t", then …, then enter {{t}} into …)'
    : 'it is a thing with nothing in it or on it (a picture)';
};

/** The refusal of a phrase that needs `it` where the one before gave nothing, or a thing with no value. */
export const gaveNothing = (value: unknown, gave: Gave | undefined, phrase = ''): PbError =>
  new PbError(
    'E_INPUT',
    isNothing(value)
      ? `${phrase}the phrase before${gave?.by ? ` (${said(gave.by)})` : ''} returned nothing, so there is no "it" here`
      : `${phrase}what "it" is holds no value`,
    { possibleCause: `this may be because ${whyNothing(value)}` },
  );

/** Do a phrase with what it asks for read first, from left to right: `it`, then what its value slots name. */
export async function withValues<T>(a: StepAction, p: Asking, run: () => Promise<T>): Promise<T> {
  const texts = phraseTexts(a);
  const wants = a.fromIt || texts.some((t) => referenceRoots(t).includes(IT));
  const gave = wants ? p.gave() : undefined;
  const value = gave?.thing ? await gave.thing() : gave?.value;
  // A thing with no value is kept as the thing it is, and has nothing to type or to compare.
  if (needsIt(a, texts, p.check) && isNothing(a.fromIt ? value : standsFor(value)))
    throw gaveNothing(value, gave, `${p.said}: `);
  const slots: unknown[] = [];
  const now = { by: readingOf(a), scope: data.scope, ...(wants ? { it: { value } } : {}), reads: slots };
  return asked.run(now, async () => {
    for (const x of a.reads ?? []) slots.push(await p.read(x));
    return run();
  });
}
