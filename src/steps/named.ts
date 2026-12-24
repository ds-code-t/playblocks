// Named elements on a page: what the step grammar calls when a loop names its member
// (`for every Row as "order":`) or a step saves an element, and when a step's target is
// `{{order.live}}` or `{{order.query}}`. The data module keeps the named element (its description, its
// identity, what it held) and gives its value; this file reads them off a page, or off an app's
// frame, and finds them again: one way, on a page and in an app.
import type { Locator, Page } from '@playwright/test';
import {
  asTheyStand,
  currentScope,
  findNamed,
  keptTogether,
  NamedElement,
  namedElement,
  nameElement,
  onNamedFallback,
  parsePath,
  pathHead,
  type Scope,
  testAround,
  thingKept,
  undefine,
  useNamedFallback,
} from '../data/index.ts';
import { categoryWord, type Description, thingReader, titled } from '../element-types/index.ts';
import {
  isPlural,
  notEachAThing,
  type Operand,
  placesThing,
  referencesToThings,
  type Value,
} from '../lexicon/index.ts';
import { PbError, toldShort } from '../registry/index.ts';
import { flagStep, recordEvent } from '../records/index.ts';
import { currentSettings } from '../settings/index.ts';
import { onlyReference, reference, referenceRoots, references, resolve } from '../template/index.ts';
import type { DriverHost, DriverState } from './finder.ts';
import { listOf, type StepAction, type Target, word } from './grammar.ts';
import { frameOn, HeldNode, heldThing, heldThings, placesOf } from './held.ts';
import { lexMembers, type PageNode, readsValue } from './lexrun.ts';
import { KeptOnPage, nodeNow, whenFound } from './pagefind.ts';
import { nameElement as thingOfNode } from './naming.ts';
import { onceSettled, untold } from './them.ts';
import { elementHeld } from './seen.ts';

useNamedFallback(() => {
  const v = (currentSettings() as { namedFallback?: string }).namedFallback;
  return v === 'error' || v === 'silent' ? v : 'warn';
});
onNamedFallback((why) => {
  recordEvent({ type: 'note', kind: 'named-fallback', message: why });
  flagStep('named-fallback', why);
});

/** A loop's member: the set the loop went through, and its place in it, from 0. */
export interface Member {
  of: Operand;
  k: number;
}

/**
 * Where a kept element was looked for, for its description to be looked for there again; `what` is the
 * thing itself, or a member of a set, where its words alone do not say it.
 */
interface LookedIn {
  state: DriverState;
  what?: Member | Target;
}

/**
 * Whether words say which it is by how things stand: by a place in an order or beside another thing, or a state,
 * of the thing itself or of what it is in or holds (`the last Row`, `the Row below the Row containing "Di"`,
 * `the checked Checkbox`, `the "Pick" Button in the 2nd Row`), or as one of a set (`every Row`). Once it is gone
 * they are true of another one.
 */
function toldAsItStood(what: Member | Target): boolean {
  const says = (x: unknown): boolean =>
    !!x &&
    typeof x === 'object' &&
    Object.entries(x).some(
      ([k, v]) =>
        v !== undefined &&
        (ORDERS.has(k) ||
          (k === 'states' && (v as unknown[]).length > 0) ||
          (k === 'kind' && (v === 'state' || v === 'valued')) ||
          ((k === 'rel' || k === 'word') && isBeside(v as string)) ||
          (k !== 'held' && says(v))),
    );
  if (!('k' in what)) return says(what);
  return isPlural(what.of) || !!(what.of as { quant?: string }).quant || says(what.of);
}
/** Whether a word puts a thing beside another (`below`, `near`, `between`), and not inside it. */
const isBeside = (word: string): boolean => placesThing(word, true) && word !== 'in' && word !== 'of';
/** What a description and the evaluator's tree say a place in an order by. */
const ORDERS = new Set(['ordinal', 'position', 'nth', 'pick']);

/**
 * The place a phrase looks in, kept with the element it found: the elements that say where stay held for as
 * long as that is, and are those very elements, so once `the last Row` is gone no other row is looked in.
 */
export function keepPlace(at: DriverState, what?: LookedIn['what']): LookedIn {
  for (const place of placesOf(at)) {
    place.stay();
    place.settle();
  }
  const { scope, with: placed, apart } = at;
  return { state: { scope, with: placed, apart }, ...(what ? { what } : {}) };
}

/** Where the thing a phrase names was looked for: a context's own thing, before the place it made. */
export const lookedFrom = (a: StepAction, now: DriverState): DriverState =>
  (a.word === word('in') && now.from) || now;

/**
 * How a named element is found again: itself, held by its identity, and its description where it was
 * looked for. One that was not there as it was named is held by nothing, and is what its description finds.
 * It shows nothing of itself to what walks a saved value (the log, the masks).
 */
class NamedBy<H> {
  readonly #held: H | undefined;
  readonly #from: LookedIn;
  readonly #of = testAround();
  readonly #asKept: ReturnType<typeof asTheyStand>;

  constructor(held: H | undefined, from: LookedIn, asKept: ReturnType<typeof asTheyStand>) {
    this.#held = held;
    this.#from = from;
    this.#asKept = asKept;
  }
  get held(): H | undefined {
    return this.#held;
  }
  get from(): LookedIn {
    return this.#from;
  }
  /** Run what reads its words, with the names in them as they stood when it was kept. */
  asKept<T>(fn: () => T): T {
    return this.#asKept(fn);
  }
  /** The page or the app it is in; itself where it was not there as it was named. */
  get where(): object {
    const held: unknown = this.#held;
    return held instanceof KeptOnPage ? held.page : held instanceof HeldNode ? held.app : this;
  }
  /** The test that kept it. */
  get of(): ReturnType<typeof testAround> {
    return this.#of;
  }
}

/** A reference that is a phrase's whole target and names an element: {{order}}, {{order.live}}, {{order.query}}. */
export interface NamedTarget {
  $named: string;
  /** The layers its reference is pinned to ({{run: order}}). */
  layers?: readonly string[];
  via: 'live' | 'query';
  /** The element itself, where it is known: one of those a name keeps together. */
  el?: NamedElement;
}

/** The element a reference names, read from where the line stands. */
const elementOf = (ref: NamedTarget): NamedElement | undefined =>
  ref.el ?? namedElement(ref.$named, undefined, ref.layers);

/** The one reference that a thing is, and nothing more. */
export function referenceOf(t?: Target): string | undefined {
  if (!t || 'it' in t) return undefined;
  const d = t as Description;
  if (d.category || d.text === undefined || d.context.length || d.held) return undefined;
  return onlyReference(d.text);
}
export const namedTarget = (t?: Target): NamedTarget | undefined => namedIn(referenceOf(t));
const togetherIn = (t?: Target): NamedTarget[] | undefined => namedTogether(referenceOf(t));

/** Whether a reference is a name alone, or a path to a part of what it holds (`order.buyer`, `rows[1]`). */
function isName(ref: string): boolean {
  if (/[(){}'"]|^\s*$/.test(ref.replace(/`[^`]+`/g, 'x'))) return false;
  try {
    return typeof parsePath(ref)[0] === 'string';
  } catch {
    return false;
  }
}

/** The element a reference's own words name (`order`, `order.live`, `rows[1]`, `order.buyer`), when they name one. */
export function namedIn(ref: string | undefined): NamedTarget | undefined {
  const { layers, source, rest } = reference.readHead(ref ?? '');
  if (source) return undefined;
  // One of all that was saved under a name is that name's, by its place (`$all(rows)[1]`).
  const said = rest.replace(/^\$all\((`[^`]+`|[^()`]+)\)(?=\[)/, '$1');
  const [, name = '', way = 'live'] = /^(.*?)(?:\.(live|query))?$/s.exec(said)!;
  if (!isName(name)) return undefined;
  const named: NamedTarget = { $named: name, via: way as NamedTarget['via'], ...(layers ? { layers } : {}) };
  return elementOf(named) && named;
}

/** What the name a reference is keeps together (`save every Row as "rows"`, a list); undefined for any other reference. */
function underName(ref: string | undefined): ReturnType<typeof keptTogether> {
  const { layers, source, rest } = reference.readHead(ref ?? '');
  return !source && isName(rest) ? keptTogether(rest, undefined, layers) : undefined;
}

/** Each of what a reference's name keeps together, by a reference of its own. */
export function eachKept(v: Value): Value[] | undefined {
  if (v.quote !== 'template' || v.filled || v.vtype || v.slot) return undefined;
  const all = underName(v.text);
  return all?.values.map((value, k) => ({
    kind: 'value',
    quote: 'template',
    text: `${v.text}[${all.from + k}]`,
    filled: { value },
  }));
}

/** Each of all that was ever saved under a name (`$all(rows)`), as `eachKept` gives them. */
export function everyKept(v: Value): Value[] | undefined {
  if (v.quote !== 'template' || v.filled) return undefined;
  if (!/^\$all\((?:`[^`]+`|[^()`]+)\)$/.test(reference.readHead(v.text).rest)) return undefined;
  const all = resolve(`{{${v.text}}}`);
  return Array.isArray(all)
    ? all.map((value, k) => ({ ...v, text: `${v.text}[${k}]`, filled: { value } }))
    : undefined;
}

/** The element a reference names, as the evaluator reads one: by its words, or the very one it is filled with. */
export function namedBy(v: Value): NamedTarget | undefined {
  if (v.quote !== 'template') return undefined;
  if (!v.filled) return namedIn(v.text);
  const { value } = v.filled;
  return value instanceof NamedElement ? { $named: v.text, via: 'live', el: value } : undefined;
}

/** The kept elements a reference stands for on its own, where it holds a list of them; of those saved one by one it is the last. */
export function thingsHeld(v: Value): Value[] | undefined {
  const each = namedBy(v) ? undefined : eachKept(v);
  return each?.length && each.every(namedBy) ? each : undefined;
}

/** The elements a reference's words keep together; undefined for one that keeps one by itself, or values. */
function namedTogether(ref: string | undefined): NamedTarget[] | undefined {
  if (ref === undefined) return undefined;
  const each = eachKept({ kind: 'value', quote: 'template', text: ref.trim() })?.map(namedBy) ?? [];
  return each.length && each.every((x) => x !== undefined) ? each : undefined;
}

/** How a side finds the elements that names keep. */
export interface FindsKept {
  /** How long they are waited for (ms). */
  timeout: number;
  /** One of them, held; waited for as long as `wait` says, else as a phrase waits. */
  named(ref: NamedTarget, wait?: number): Promise<HeldNode>;
}

/** The same, to look in: undefined for a name that keeps one by itself, or values. Values beside things are no place. */
export function togetherToLookIn(ref: string | undefined): NamedTarget[] | undefined {
  const each = namedTogether(ref);
  const all = each ? [] : (underName(ref)?.values ?? []);
  if (all.length > 1 && all.some((x) => x instanceof NamedElement)) throw notEachAThing(ref!.trim());
  return each;
}

/**
 * Those of several kept elements that are there, held, each with its type. Where none is they are waited for, as one
 * kept by itself is, and the first says why it is not there.
 */
export async function thoseThere(
  refs: readonly NamedTarget[],
  { timeout, named }: FindsKept,
): Promise<{ held: HeldNode; type: string }[]> {
  const there = async (ref: NamedTarget) => ({ held: await named(ref, 1), type: typeOfNamed(ref) });
  const seen = await onceSettled({ timeout, noneYet: true }, async () => {
    const out: Awaited<ReturnType<typeof there>>[] = [];
    for (const ref of refs)
      try {
        out.push(await there(ref));
      } catch (e) {
        if ((e as PbError).code !== 'E_NOT_FOUND') throw e;
      }
    return { there: out, gone: refs.length - out.length };
  });
  return seen.there.length ? seen.there : [await there(refs[0]!)];
}

/**
 * A thing with every kept element it is told by ({{order}} after `in`, `near`, `with` …) held as itself, and
 * what it is in as all that the name keeps together; the same thing back where it is told by none.
 */
export async function atKept<T extends Target>(t: T, find: FindsKept): Promise<T> {
  if ('it' in t) return t;
  const d = t as Description;
  let any = false;
  const context: Description['context'] = [];
  for (const c of d.context) {
    const each = c.rel === 'in' ? togetherToLookIn(referenceOf(c.target)) : undefined;
    const ref = each ? undefined : namedTarget(c.target);
    const there = each && (await thoseThere(each, find));
    const target = there
      ? heldThings(
          there.map((x) => x.held),
          there[0]!.type,
        )
      : ref
        ? heldThing(await find.named(ref), typeOfNamed(ref))
        : await atKept(c.target, find);
    any ||= target !== c.target;
    context.push(any ? { ...c, target } : c);
  }
  return any ? { ...t, context } : t;
}

/** A description read back from its text (a named element's stored description), as a step reads it. */
function readTarget(desc: string): Target {
  return thingReader()(desc);
}

/** The type a description names, by its word (`Row`), as a kept element says it; `known` where the step has it. */
function typeNamed(what: string, known?: string): string {
  let type = known;
  try {
    type ??= thingReader()(what).category;
  } catch {
    type = undefined;
  }
  return titled(type ? (categoryWord(type)?.singular ?? type) : 'element');
}

/** The names that what is kept is told by (`the "Pick" Button in {{r}}`), as they stand now. */
const namesSaid = (words: string | undefined) =>
  asTheyStand([
    ...new Set(references(words ?? '').flatMap(({ raw }) => [...referenceRoots(`{{${raw}}}`), headOf(raw)])),
  ]);
/** The name a reference starts with, whatever it is written in; one that is no path has none of its own. */
const headOf = (raw: string): string => {
  try {
    return pathHead(reference.readHead(raw).rest);
  } catch {
    return raw;
  }
};

/** An element that no words say. */
const ELEMENT = 'the Element';

/**
 * An element found in an app, kept with the words it was found by (those a step names it by, where none
 * found it): held by its identity in the app's frame.
 */
export function keptNode(
  h: DriverHost,
  n: PageNode,
  said: string | undefined,
  from: LookedIn,
  known?: string,
): NamedElement {
  const words = said ?? thingOfNode(n.snap, n.node).thing ?? ELEMENT;
  const type = typeNamed(words, known);
  const key = new NamedBy(new HeldNode(h, n.snap, n.node).settle(), from, namesSaid(said));
  return new NamedElement({ type, description: words, key, ...elementHeld(n.snap, n.node, type) });
}

/**
 * An element found on a page, kept as `keptNode` keeps one of an app: with what it holds in the frame now,
 * after what the step did to it, or what it held when the step found it where that took it away (its page
 * left, its row deleted).
 */
export async function keptLocator(
  loc: Locator,
  said: string | undefined,
  from: LookedIn,
  known?: string,
): Promise<NamedElement> {
  const asKept = namesSaid(said);
  const now = await nodeNow(loc).catch(() => undefined);
  const words = said ?? (now && thingOfNode(now.snap, now.node).thing) ?? ELEMENT;
  const type = typeNamed(words, known);
  const has = (now ? elementHeld(now.snap, now.node, type) : whenFound(loc, type)) ?? {
    value: undefined,
    parts: {},
  };
  return new NamedElement({
    type,
    description: words,
    key: new NamedBy(new KeptOnPage(loc, now), from, asKept),
    ...has,
  });
}

/**
 * Where a line's own names go when they outlast it: on a live session each stays for the lines after it, over
 * what was saved under it, which stands as it was.
 */
const outlasting = new WeakMap<Scope, Scope>();
/** A line on a live session: a scope that ends with it, in the one that holds the names its lines gave. */
export function lineOnSession(session: Scope, title: string): Scope {
  const names = outlasting.get(session) ?? session.child('step', 'the names given here');
  outlasting.set(session, names);
  // A given name is worked out in the scope that holds it, and what it says is saved over the given line.
  outlasting.set(names, names);
  const line = names.child('step', title);
  outlasting.set(line, names);
  return line;
}

/** Where a name that a phrase gives goes (`as "row"`, `given "row" …`): the line's, which ends with it, or the session's. */
export const namesHere = (): Scope => outlasting.get(currentScope()) ?? currentScope();

/**
 * Save a value under a name, or in a part of what has it: a name a session's line gave before goes, and what
 * is saved is changed and read. It stays where nothing is saved.
 */
export function savingOver(path: string, save: () => void): void {
  const names = outlasting.get(currentScope());
  if (!names) {
    save();
    return;
  }
  const name = pathHead(path);
  const was = names.map.entries(name);
  names.map.forget(name);
  const putBack = undefine(name, names);
  try {
    save();
  } catch (e) {
    if (was) names.map.keep(name, [...was]);
    putBack();
    throw e;
  }
}

/**
 * Give a name to a thing that is not there yet, in its written words: a line that uses the name looks for it anew,
 * with the names in them as they stand by then.
 */
export function notThereYet(name: string, words: string, what: Member | Target, start: DriverState): void {
  const key = new NamedBy(undefined, keepPlace(start, what), (fn) => fn());
  nameKept(
    name,
    new NamedElement({ type: typeNamed(words), description: words, key, value: undefined, parts: {} }),
  );
}

/** Whether what a name holds was not there as it was named (`notThereYet`). */
export function isAwaited(held: unknown): boolean {
  const key = held instanceof NamedElement ? thingKept(held).key : undefined;
  return key instanceof NamedBy && key.held === undefined;
}

/** Give a kept element its name, for the step that found it and the steps inside. */
export const nameKept = (name: string, el: NamedElement): NamedElement => nameElement(name, el, namesHere());

/** The type a kept element was found as. */
export const typeOfNamed = (ref: NamedTarget): string => thingKept(elementOf(ref)!).type;

/** What a kept element is found again by; undefined for one of another process, and for a name nothing has. */
function keyOfNamed(ref: NamedTarget): NamedBy<unknown> | undefined {
  const el = elementOf(ref);
  return el && keyOf(el);
}
function keyOf(el: NamedElement): NamedBy<unknown> | undefined {
  const { key } = thingKept(el);
  return key instanceof NamedBy ? key : undefined;
}

/** Kept elements as a phrase on a page holds them; those of an app, or of another worker, are none of them. */
export const heldOnPage = (all: NamedElement[]): Promise<Locator[]> =>
  Promise.all(
    all.flatMap((el) => {
      const held = keyOf(el)?.held;
      return held instanceof KeptOnPage ? [held.held()] : [];
    }),
  );

/** The same in an app. */
export const heldInApp = (all: NamedElement[], h: DriverHost): HeldNode[] =>
  all.flatMap((el) => {
    const held = keyOf(el)?.held;
    return held instanceof HeldNode && held.isIn(h) ? [held] : [];
  });

/** The kept elements that values read off a thing are read by (`the 1st Cell text in {{order}}`). */
export const keptBy = (values: Operand[]): NamedTarget[] =>
  namesOf(values.flatMap((query) => referencesToThings({ query, read: true, names: namesKept })));

/** Whether a reference names a kept element. */
export const namesKept = (v: Value): boolean => !!namedIn(v.text);
const namesOf = (refs: Value[]): NamedTarget[] =>
  refs.flatMap((v) => namedTogether(v.text) ?? namedIn(v.text) ?? []);

/**
 * The elements a phrase is on by their names: its thing, what that is placed by, and what the evaluator
 * reads as a thing. Not those it only reads a value of, nor those the values it is held against (`apart`)
 * are read by.
 */
export function keptIn(a: StepAction, apart: Operand[] = []): NamedTarget[] {
  const out: NamedTarget[] = [];
  const thing = (t: Target | undefined): void => {
    if (!t || 'it' in t) return;
    const l = listOf(t);
    if (l) {
      for (const x of l.items) thing(x);
      return;
    }
    const ref = namedTarget(t);
    if (ref) out.push(ref);
    for (const c of (t as Description).context) {
      const each = c.rel === 'in' ? togetherIn(c.target) : undefined;
      if (each) out.push(...each);
      else thing(c.target);
    }
  };
  thing(a.target);
  for (const c of a.contexts?.items ?? []) out.push(...keptIn(c, apart));
  if (a.lex) {
    const not = new Set(
      apart.flatMap((query) => referencesToThings({ query, read: true, names: namesKept })),
    );
    out.push(
      ...namesOf(
        referencesToThings({ ...a.lex, read: readsValue(a), names: namesKept }).filter((v) => !not.has(v)),
      ),
    );
  }
  return out;
}

/** Which app a named element is in; undefined for one named on a test's page. */
export function namedInApp(ref: NamedTarget): HeldNode | undefined {
  const held = keyOfNamed(ref)?.held;
  return held instanceof HeldNode ? held : undefined;
}

/** What is looked for here was kept somewhere else, and where. */
function elsewhere(ref: NamedTarget): PbError {
  const at = pageOfNamed(ref);
  return new PbError(
    'E_STATE',
    `{{${ref.$named}}} was kept in another ${at ? `browser or tab, on ${toldShort(at.url(), 120)}` : 'app'}, and this is looked for here`,
    {
      possibleCause: `this may be because a phrase looks in one place: a context in front leads there (in {{${ref.$named}}}, …)`,
    },
  );
}

/** What finding a named element again takes of where it is: an app's frame, or a page. */
interface NamedPlace<H, T> {
  /** The element held, there now. */
  now(held: H): Promise<T | undefined>;
  /** Of how many now it could be any, where nothing tells which. */
  may(held: H): Promise<number>;
  /** What its description names, looked for in a place: a thing, or a loop's member by its place in the set. */
  look(what: Target | Member, state: DriverState): Promise<T | undefined>;
}

/** How long finding a named element may take, and whether its other way stands in for one that finds nothing. */
export interface FindingNamed {
  /** ms its description waits to match, or it to be there again where its words say no more than how it stood. */
  wait?: number;
  /** Only the way the reference says: itself, or what its description finds. */
  alone?: boolean;
}

/**
 * Find a named element again for a step: `via` live (itself, by its identity) or query (its
 * description, looked for where it was found the first time). Falls back to the other as the
 * `namedFallback` setting says, unless it is asked of it `alone`. One whose words say its place or its state, which
 * another may have by now, is waited for as itself: the page may be loading.
 */
async function findKept<H, T>(
  ref: NamedTarget,
  p: NamedPlace<H, T>,
  { wait, alone }: FindingNamed & { wait: number },
): Promise<T> {
  const el = elementOf(ref);
  if (!el)
    throw new PbError('E_STATE', `nothing is named "${ref.$named}" here`, {
      possibleCause: `this may be because the name belongs to a loop or step that has finished (names live in the step that made them and the steps inside it)`,
    });
  const by = keyOfNamed(ref) as NamedBy<H> | undefined;
  // On another page its words may say another thing: one of another test or worker, or of a page that is closed.
  if (ref.via === 'live' && (!by || (by.held instanceof KeptOnPage && by.held.page.isClosed())))
    throw new PbError(
      'E_STATE',
      `{{${ref.$named}}} belongs to ${by && by.of === testAround() ? 'a page that is closed' : 'the page of the test that saved it'}, and not to this one`,
      {
        possibleCause: `this may be because its words are meant: {{${ref.$named}.text}} is what it said, and {{${ref.$named}.query}} is what its description (${thingKept(el).description}) finds here`,
      },
    );
  const byKey = async () => (by?.held === undefined ? undefined : p.now(by.held));
  const words = () => by?.from.what ?? readTarget(thingKept(el).description);
  /** Words that only the evaluator reads find nothing here, whatever they say. */
  const asItStood = (): boolean => {
    try {
      return toldAsItStood(words());
    } catch {
      return false;
    }
  };
  const byDescription = async () => {
    try {
      const look = () => p.look(words(), { ...by?.from.state });
      return await (by ? by.asKept(look) : look());
    } catch (e) {
      // Asked for by its words, one whose type or state nothing in force defines is no thing that is not there.
      if (e instanceof PbError && !(ref.via === 'query' && e.code === 'E_INPUT')) return undefined;
      throw e;
    }
  };
  /** Why it is not there: gone, or one of several that nobody can tell it from, which is no answer to either. */
  const missing = async (gone: PbError): Promise<PbError> => {
    const n = by?.held === undefined ? 0 : await p.may(by.held);
    if (!n) return gone;
    const { description } = thingKept(el);
    return untold(
      `{{${ref.$named}}}`,
      n,
      `{{${ref.$named}.query}} is what its words (${description}) find now`,
    );
  };
  // One that was not there as it was named is what its words find, however it is asked for.
  const later = !!by && by.held === undefined;
  if (alone || later) {
    const it = await (ref.via === 'live' && !later ? byKey : byDescription)();
    if (it !== undefined) return it;
    const { description } = thingKept(el);
    if (later || ref.via !== 'live')
      throw new PbError(
        'E_NOT_FOUND',
        later ? `{{${ref.$named}}} is not there: ${description}` : `{{${ref.$named}}} is there no more`,
      );
    throw await missing(new PbError('E_NOT_FOUND', `{{${ref.$named}}} is there no more`));
  }
  if (by && ref.via === 'live') {
    const end = Date.now() + wait;
    const stood = asItStood();
    for (;;) {
      const it = await byKey();
      if (it !== undefined) return it;
      if (!stood || Date.now() >= end) break;
      await new Promise((r) => setTimeout(r, AGAIN_MS));
    }
    if (stood)
      throw await missing(
        new PbError('E_NOT_FOUND', `{{${ref.$named}}} is there no more`, {
          possibleCause: `this may be because the element is gone from the page since it was named, or was drawn anew with nothing that tells it from others: its words (${thingKept(el).description}) say its place or its state, which another may have by now ({{${ref.$named}.query}} is that one)`,
        }),
      );
  }
  const got = await findNamed<T>(ref.$named, el, ref.via, { byKey, byDescription }).catch(
    async (e: PbError) => {
      throw e.code === 'E_NOT_FOUND' ? await missing(e) : e;
    },
  );
  if (got.warning) recordEvent({ type: 'log', level: 'warn', msg: got.warning });
  return got.found;
}

/** The page a named element was found on; undefined for one of an app, or of a page that is closed. */
export function pageOfNamed(ref: NamedTarget): Page | undefined {
  const held = keyOfNamed(ref)?.held;
  const page = held instanceof KeptOnPage ? held.page : undefined;
  return page?.isClosed() ? undefined : page;
}

/** How often a kept thing that is not there is looked for (ms). */
const AGAIN_MS = 100;

/** Find an element named in an app again. */
export function findNamedNode(
  ref: NamedTarget,
  h: DriverHost,
  look: NamedPlace<HeldNode, PageNode>['look'],
  how: FindingNamed & { wait: number },
): Promise<PageNode> {
  if (keyOfNamed(ref)?.held !== undefined && !namedInApp(ref)?.isIn(h)) throw elsewhere(ref);
  return findKept<HeldNode, PageNode>(
    ref,
    { now: (held) => held.now(h), may: async (held) => held.mayBe(frameOn(h, await h.snap())), look },
    how,
  );
}

/** An element named on this page as its frame has it now, by its identity: enough to read it, or to look in it. */
export async function namedSeen(ref: NamedTarget, page: Page): ReturnType<KeptOnPage['seen']> {
  return keptHere(ref)?.seen(page);
}
/** The same, one that hid since too: what a check of the past looks back from. */
export async function namedLeft(ref: NamedTarget, page: Page): ReturnType<KeptOnPage['left']> {
  return keptHere(ref)?.left(page);
}
/** One that is not on this page now, for a check of the past; undefined where nothing says where it stood. */
export async function namedGone(ref: NamedTarget, page: Page): ReturnType<KeptOnPage['gone']> {
  const held = keptHere(ref);
  return held?.page === page ? held.gone() : undefined;
}
function keptHere(ref: NamedTarget): KeptOnPage | undefined {
  const held = ref.via === 'live' ? keyOfNamed(ref)?.held : undefined;
  return held instanceof KeptOnPage ? held : undefined;
}

/** Find an element named on a page again, on the page in focus. */
export function findNamedLocator(
  ref: NamedTarget,
  page: Page,
  look: NamedPlace<KeptOnPage, Locator>['look'],
  how: FindingNamed & { wait: number },
): Promise<Locator> {
  const its = pageOfNamed(ref);
  if (namedInApp(ref) || (its && its !== page)) throw elsewhere(ref);
  return findKept<KeptOnPage, Locator>(
    ref,
    { now: (held) => held.now(page), may: (held) => held.mayBe(), look },
    how,
  );
}

/** A named element as the evaluator asks for it: there now, of the type its name was given, or gone. */
export async function namedNow(
  ref: NamedTarget,
  find: () => Promise<PageNode | undefined>,
): Promise<{ nodes: PageNode[]; type: string }> {
  const type = typeOfNamed(ref);
  try {
    const n = await find();
    return { nodes: n ? [n] : [], type };
  } catch (e) {
    if ((e as PbError).code !== 'E_NOT_FOUND') throw e;
    return { nodes: [], type };
  }
}

/** A loop's member in the set as it is now, waited for as a step waits for its thing. */
export async function memberNow(
  m: Member,
  ev: Parameters<typeof lexMembers>[1],
  timeout: number,
): Promise<PageNode | undefined> {
  const end = Date.now() + timeout;
  for (;;) {
    const got = await lexMembers(m.of, ev);
    const n = got && 'nodes' in got ? got.nodes[m.k] : undefined;
    if (n || Date.now() >= end) return n;
    await new Promise((r) => setTimeout(r, 200));
  }
}
