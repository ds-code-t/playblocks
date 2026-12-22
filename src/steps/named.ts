// Named elements on a page: what the step grammar calls when a loop names its member
// (`for every Row as "order":`) or a step saves an element, and when a step's target is
// `{{order.live}}` or `{{order.query}}`. The data module keeps the named element (description,
// identity, snapshot) and its default value; this file reads them off a page, or off an app's
// frame, and finds them again: one way, on a page and in an app.
import type { Locator, Page } from '@playwright/test';
import {
  currentScope,
  findNamed,
  type NamedElement,
  namedElement,
  nameElement,
  onNamedFallback,
  useNamedFallback,
  useTypeDefaultValue,
} from '../data/index.ts';
import { categoryWord, type Description, getCategory, thingReader } from '../element-types/index.ts';
import { type Operand, referencesToThings } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { flagStep, recordEvent } from '../records/index.ts';
import { currentSettings } from '../settings/index.ts';
import { onlyReference } from '../template/index.ts';
import type { DriverHost, DriverState } from './finder.ts';
import { listOf, type StepAction, type Target, word } from './grammar.ts';
import { heldBy, HeldNode, heldThing } from './held.ts';
import { lexMembers, type PageNode, readsValue } from './lexrun.ts';
import { KeptOnPage, nodeNow, whenFound } from './pagefind.ts';
import { shownBy } from './seen.ts';

// Each type's definition sets its default value (`defaultValue` in its definition).
useTypeDefaultValue((type) => getCategory(type)?.defaultValue);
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

/** Where a named element was looked for, for its description to be looked for there again. */
export interface LookedIn {
  state: DriverState;
  member?: Member;
}

/** The place a phrase looks in, kept with the name it gives: an element it is stays held for as long as the name is. */
export function keepPlace({ scope, with: placed, apart }: DriverState, member?: Member): LookedIn {
  heldBy(scope)?.settle();
  return { state: { scope, with: placed, apart }, ...(member ? { member } : {}) };
}

/** Where the thing a phrase names was looked for: a context's own thing, before the place it made. */
export const lookedFrom = (a: StepAction, now: DriverState): DriverState =>
  (a.word === word('in') && now.from) || now;

/**
 * How a named element is found again: itself, held by its identity, and its description where it was
 * looked for. It shows nothing of itself to what walks a saved value (the log, the masks).
 */
class NamedBy<H> {
  readonly #held: H;
  readonly #from: LookedIn;

  constructor(held: H, from: LookedIn) {
    this.#held = held;
    this.#from = from;
  }
  get held(): H {
    return this.#held;
  }
  get from(): LookedIn {
    return this.#from;
  }
}

/** A reference that is a phrase's whole target and names an element: {{order}}, {{order.live}}, {{order.query}}. */
export interface NamedTarget {
  $named: string;
  via: 'live' | 'query';
}

export function namedTarget(t?: Target): NamedTarget | undefined {
  if (!t || 'it' in t) return undefined;
  const d = t as Description;
  if (d.category || d.text === undefined || d.context.length || d.held) return undefined;
  return namedIn(onlyReference(d.text));
}

/** The element a reference's own words name (`order`, `order.live`), when they name one. */
export function namedIn(ref: string | undefined): NamedTarget | undefined {
  const m = /^([A-Za-z_$][\w$-]*)(?:\.(live|query))?$/.exec(ref?.trim() ?? '');
  if (!m || !namedElement(m[1])) return undefined;
  return { $named: m[1], via: (m[2] as 'live' | 'query' | undefined) ?? 'live' };
}

/**
 * A thing with every kept element it is placed by ({{order}} after `in`, `near`, `below` …) held as
 * itself; the same thing back where it is placed by none. What a thing holds (`containing {{order}}`) is
 * told by its words.
 */
export async function atKept<T extends Target>(
  t: T,
  find: (ref: NamedTarget) => Promise<HeldNode>,
): Promise<T> {
  if ('it' in t) return t;
  const d = t as Description;
  let any = false;
  const context: Description['context'] = [];
  for (const c of d.context) {
    const ref = c.rel === 'contains' ? undefined : namedTarget(c.target);
    const target = ref
      ? heldThing(await find(ref), namedElement(ref.$named)!.type)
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

/** The type a description names, by its word (`Row`), as a named element keeps it. */
export function typeNamed(what: string): string {
  let type: string | undefined;
  try {
    type = thingReader()(what).category;
  } catch {
    type = undefined;
  }
  const one = type ? (categoryWord(type)?.singular ?? type) : 'Element';
  return one[0].toUpperCase() + one.slice(1);
}

/** Name an element found in an app: held by its identity in the app's frame. */
export function nameNode(
  name: string,
  h: DriverHost,
  n: PageNode,
  description: string,
  from: LookedIn,
): NamedElement {
  const snapshot = shownBy(n.snap, n.node);
  const key = new NamedBy(new HeldNode(h, n.snap, n.node).settle(), from);
  return nameElement(name, { type: typeNamed(description), description, key, snapshot }, currentScope());
}

/**
 * Name an element found on a page (`as "order"`, or a save of an element), as `nameNode` does one of an
 * app: what it shows in the frame now, after what the step did to it, or what it showed when the step
 * found it where that took it away (its page left, its row deleted).
 */
export async function nameLocator(
  name: string,
  loc: Locator,
  o: { type: string; description: string; from: LookedIn },
): Promise<NamedElement> {
  const now = await nodeNow(loc).catch(() => undefined);
  const snapshot = (now ? shownBy(now.snap, now.node) : whenFound(loc)) ?? {};
  const key = new NamedBy(new KeptOnPage(loc), o.from);
  return nameElement(name, { type: o.type, description: o.description, key, snapshot }, currentScope());
}

/**
 * The elements a phrase is on by their names: its thing, what that is placed by, and what the evaluator
 * reads as a thing. Not those it only reads a value of.
 */
export function keptIn(a: StepAction): NamedTarget[] {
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
    for (const c of (t as Description).context) if (c.rel !== 'contains') thing(c.target);
  };
  thing(a.target);
  for (const c of a.contexts?.items ?? []) out.push(...keptIn(c));
  if (a.lex)
    for (const v of referencesToThings({ ...a.lex, read: readsValue(a) })) {
      const ref = namedIn(v.text);
      if (ref) out.push(ref);
    }
  return out;
}

/** Which app a named element is in; undefined for one named on a test's page. */
export function namedInApp(ref: NamedTarget): HeldNode | undefined {
  const by = namedElement(ref.$named)?.key;
  return by instanceof NamedBy && by.held instanceof HeldNode ? by.held : undefined;
}

/** A line that looks where the focus is names an element kept somewhere else. */
const elsewhere = (ref: NamedTarget): PbError =>
  new PbError('E_STATE', `{{${ref.$named}}} names an element of another page or app`, {
    possibleCause:
      'this may be because it was named before the step moved here; the step runs where the element is ("switch to the 1st Browser" moves to a browser)',
  });

/** What finding a named element again takes of where it is: an app's frame, or a page. */
interface NamedPlace<H, T> {
  /** The element held, there now. */
  now(held: H): Promise<T | undefined>;
  /** What its description names, looked for in a place: a thing, or a loop's member by its place in the set. */
  look(what: Target | Member, state: DriverState): Promise<T | undefined>;
}

/** How long finding a named element may take, and whether its other way stands in for one that finds nothing. */
export interface FindingNamed {
  /** ms its description waits to match. */
  wait?: number;
  /** Only the way the reference says: itself, or what its description finds. */
  alone?: boolean;
}

/**
 * Find a named element again for a step: `via` live (itself, by its identity) or query (its
 * description, looked for where it was found the first time). Falls back to the other as the
 * `namedFallback` setting says, unless it is asked of it `alone`.
 */
async function findKept<H, T>(ref: NamedTarget, p: NamedPlace<H, T>, alone?: boolean): Promise<T> {
  const el = namedElement(ref.$named);
  if (!el)
    throw new PbError('E_STATE', `nothing is named "${ref.$named}" here`, {
      possibleCause: `this may be because the name belongs to a loop or step that has finished (names live in the step that made them and the steps inside it)`,
    });
  const { held, from } = el.key as NamedBy<H>;
  const byKey = () => p.now(held);
  const byDescription = async () => {
    try {
      return await p.look(from.member ?? readTarget(el.description), { ...from.state });
    } catch (e) {
      if (e instanceof PbError) return undefined;
      throw e;
    }
  };
  if (alone) {
    const it = await (ref.via === 'live' ? byKey : byDescription)();
    if (it === undefined) throw new PbError('E_NOT_FOUND', `{{${ref.$named}}} is there no more`);
    return it;
  }
  const got = await findNamed<T>(el, ref.via, { byKey, byDescription });
  if (got.warning) recordEvent({ type: 'log', level: 'warn', msg: got.warning });
  return got.found;
}

/** The page a named element was found on; undefined for one of an app, or of a page that is closed. */
export function pageOfNamed(ref: NamedTarget): Page | undefined {
  const by = namedElement(ref.$named)?.key;
  const page = by instanceof NamedBy && by.held instanceof KeptOnPage ? by.held.page : undefined;
  return page?.isClosed() ? undefined : page;
}

/** Find an element named in an app again. */
export function findNamedNode(
  ref: NamedTarget,
  h: DriverHost,
  look: NamedPlace<HeldNode, PageNode>['look'],
  alone?: boolean,
): Promise<PageNode> {
  if (!namedInApp(ref)?.isIn(h)) throw elsewhere(ref);
  return findKept<HeldNode, PageNode>(ref, { now: (held) => held.now(h), look }, alone);
}

/** Find an element named on a page again, on the page in focus. */
export function findNamedLocator(
  ref: NamedTarget,
  page: Page,
  look: NamedPlace<KeptOnPage, Locator>['look'],
  alone?: boolean,
): Promise<Locator> {
  const its = pageOfNamed(ref);
  if (namedInApp(ref) || (its && its !== page)) throw elsewhere(ref);
  return findKept<KeptOnPage, Locator>(ref, { now: (held) => held.now(page), look }, alone);
}

/** A named element as the evaluator asks for it: there now, of the type its name was given, or gone. */
export async function namedNow(
  ref: NamedTarget,
  find: () => Promise<PageNode | undefined>,
): Promise<{ nodes: PageNode[]; type: string }> {
  const { type } = namedElement(ref.$named)!;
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
