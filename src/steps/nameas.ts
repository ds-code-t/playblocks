// `as "d"` at the end of a phrase: the thing the phrase found goes into the step's map under the
// name, the way a loop's `as` stores its member. It is the nearest thing before the name: the last
// thing a relation leads to (`click the Link in the Row as "r"`: the Row the Link is in), or the
// phrase's own thing when there is no relation or the thing was in parentheses. One way on a page
// and in an app: where the phrase ran says what it found and how an element is kept hold of.
import { actsOn, type Reading, type ReadingNode, writeNode } from '../backbone/index.ts';
import { saveValue, undefine } from '../data/index.ts';
import type { Description } from '../element-types/index.ts';
import { type Check, DataNode, type Evaluator, type Operand, type Thing } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import type { SNode, Snapshot } from '../snapshot/index.ts';
import { namedThing, setOf } from './bind.ts';
import { stepEngine } from './core.ts';
import {
  listOf,
  said,
  type StepAction,
  targetLabel,
  waitsForArrival,
  waitsForValue,
  word,
} from './grammar.ts';
import type { Gave } from './itvalue.ts';
import type { PageNode } from './lexrun.ts';
import { namesHere } from './named.ts';
import { nameElement, nth } from './naming.ts';
import { noteGiven } from './slots.ts';

/** What naming needs of where the phrase ran. `H` is how an element is kept hold of there. */
export interface NamePlace<H> {
  ev: Evaluator<PageNode | DataNode>;
  /** What the phrase gave. */
  gave(): Gave | undefined;
  /** What the phrase found: the place a context named, the element acted on, or its thing found now. */
  own(a: StepAction): Promise<{ held: H; now(): Promise<PageNode | undefined> } | undefined>;
  /** Every element a thing names, in the frame an element stands in. */
  every(t: Description, at: PageNode): Promise<{ snap: Snapshot; nodes: SNode[] }>;
  hold(n: PageNode): Promise<H>;
  /** Keep the element under its name, with the words it is found again by. */
  store(name: string, held: H, what: string): Promise<void>;
}

/** What a phrase's name goes to: an element held, with its words, or an item of stored data. */
export type ToName<H> = { held: H; what: string } | { value: unknown };

/** Keep what a phrase found under the name it gives. */
export async function nameFound<H>(a: StepAction, p: NamePlace<H>): Promise<void> {
  return keepNamed(a, p, await toName(a, p));
}

/** Keep what was found under the name the phrase gives. */
export async function keepNamed<H>(a: StepAction, p: NamePlace<H>, found: ToName<H>): Promise<void> {
  noteGiven(a.nameAs!.name);
  // The name is the phrase's own: given again (a pass of a loop), it is what was found then alone.
  if ('value' in found) {
    const scope = namesHere();
    scope.map.forget(a.nameAs!.name);
    undefine(a.nameAs!.name, scope);
    saveValue(scope, a.nameAs!.name, found.value);
  } else await p.store(a.nameAs!.name, found.held, found.what);
}

/** The thing a phrase's name goes to. Asked before the phrase acts, it is what stood there then. */
export async function toName<H>(a: StepAction, p: NamePlace<H>): Promise<ToName<H>> {
  const { name, whole } = a.nameAs!;
  // A get names what it read, a wait for a value what came, and a custom step what its code gave.
  if (a.word === word('get') || a.custom !== undefined || waitsForValue(a) || waitsForArrival(a))
    return { value: p.gave()?.value };
  const none = (what: string) =>
    new PbError(
      'E_NOT_FOUND',
      `as ${JSON.stringify(name)}: ${what} was not found, so there is nothing to name`,
    );
  if (a.lex && a.word === 'in') {
    // The place itself: what the evaluator reads now is looked for inside it.
    const own = await p.own(a);
    const at = await own?.now();
    if (!own || !at) throw none(said(a));
    return { held: own.held, what: wordsOf(a, a.lex.query!, at) };
  }
  if (a.lex) {
    const top = a.lex.check ? a.lex.check.subject : a.lex.query;
    if (top?.kind !== 'thing')
      throw new PbError('E_INPUT', `as ${JSON.stringify(name)} names a thing, and "${said(a)}" has none`);
    const plain = (t: Thing): Thing => ({ ...t, quant: undefined, count: undefined, test: undefined });
    let thing = top as Thing;
    let node = (await p.ev.nodes(plain(thing)))[0];
    if (!node) throw none(said(a));
    while (!whole) {
      // The last relation of the thing, when it leads to another thing: that one is nearer.
      const f = thing.filters[thing.filters.length - 1];
      if (f?.kind !== 'couple' || f.object.kind !== 'thing' || f.not) break;
      const inner = f.object;
      let hit: typeof node | undefined;
      for (const m of await p.ev.nodes(plain(inner)))
        if (await p.ev.couple(node, f.word, { kind: 'fixed', nodes: [m] }, undefined)) {
          hit = m;
          break;
        }
      if (!hit) throw none(namedWords(a));
      node = hit;
      thing = inner;
    }
    if (node instanceof DataNode) return { value: node.value };
    const at = node as PageNode;
    return { held: await p.hold(at), what: wordsOf(a, top, at) };
  }
  const t = a.target;
  if (!t || 'it' in t || listOf(t))
    throw new PbError('E_INPUT', `as ${JSON.stringify(name)} names a thing, and "${said(a)}" has none`);
  const d = t as Description;
  const own = await p.own(a);
  if (!own) throw none(namedWords(a));
  const last = d.context[d.context.length - 1];
  if (whole || !last || a.word === 'in') return { held: own.held, what: namedWords(a) };
  if (last.rel !== 'in' && last.rel !== 'contains')
    throw new PbError(
      'E_UNSUPPORTED',
      `as ${JSON.stringify(name)} after "${last.rel} ..." cannot name what it finds`,
      {
        possibleCause: `this may be because the name goes to the nearest thing, the one after "${last.rel}"; parentheses round the first thing name that one (click (the Link ${last.rel} the Row) as "${name}"), and a line of its own names the other`,
      },
    );
  // The thing the description placed it by: the one that holds it (in), or that it holds (contains).
  const at = await own.now();
  if (!at) throw none(namedWords(a));
  const set = await p.every(last.target, at);
  const mine = set.snap.byRef.get(at.node.ref);
  const joined = set.nodes.find(
    (n) => !!mine && n !== mine && (last.rel === 'in' ? n.el.contains(mine.el) : mine.el.contains(n.el)),
  );
  if (!joined) throw none(namedWords(a));
  return { held: await p.hold({ snap: set.snap, node: joined }), what: namedWords(a) };
}

/** Whether a thing is told by what `it` is as the line runs: said later, the same words name another. */
export const toldByIt = (q: Operand | Check): boolean => /"kind":"it"/.test(JSON.stringify(q));

/** The words a named element is found again by: those of the line, or its own name where they say `it`. */
const wordsOf = (a: StepAction, q: Operand, at: PageNode): string =>
  (toldByIt(q) ? nameElement(at.snap, at.node).thing : undefined) ?? namedWords(a);

/** Whether a phrase's name goes to another thing than the one it acts on, which its action may take away with it. */
export function namesPlace(a: StepAction): boolean {
  if (!a.nameAs || a.nameAs.whole || a.word === 'in') return false;
  return a.lex ? !!a.lex.query && !a.lex.check : !!(a.target as Description | undefined)?.context?.length;
}

/**
 * The words of what `as "name"` names, written by the grammar from the step's reading: what the
 * named element's description is, read again by `.query`.
 */
function namedWords(a: StepAction): string {
  const node = namedThing(a, stepEngine());
  if (!node)
    throw new PbError(
      'E_INPUT',
      `as ${JSON.stringify(a.nameAs?.name)} names a thing, and "${said(a)}" has none`,
    );
  return writeNode(stepEngine(), node);
}

/**
 * What a step acts on, or a check is about, as the grammar read it; `save` with its options holds it
 * beside them, what a run is passed is what its input is set to, and a custom step's slot what fills it.
 */
function objectRead(a: StepAction): ReadingNode | undefined {
  type Read = { action?: Reading; checks?: { subject?: Reading }; value?: Reading; fill?: Reading };
  const { action, checks, value, fill } = (a.reading ?? {}) as Read;
  const obj = isNode(action) ? actsOn(stepEngine(), action) : (checks?.subject ?? value ?? fill);
  return isNode(obj) ? obj : undefined;
}
const isNode = (r: unknown): r is ReadingNode & Record<string, unknown> =>
  !!r && typeof r === 'object' && !Array.isArray(r) && 'is' in r;

/** The words of what was read, as the grammar writes them; undefined for a piece it has no wording for alone. */
export function wordsRead(read: ReadingNode): string | undefined {
  try {
    return writeNode(stepEngine(), read);
  } catch {
    return undefined;
  }
}

/** What stands in parentheses with nothing said after them; any other piece is itself. */
const bare = (read: ReadingNode): ReadingNode =>
  read.is === 'noun.group' && !('filters' in read) && isNode(read.group) ? bare(read.group) : read;

/** The words of each of a set that was read, by its place in it; undefined for one that is itself told by places. */
function membersRead(read: ReadingNode): ((k: number) => string) | undefined {
  const set = setOf(bare(read));
  if (!('det' in set) || set.position) return undefined;
  const { number: _, ...one } = set;
  // One grammar for all of them: a set may have a thousand.
  let engine: ReturnType<typeof stepEngine> | undefined;
  return (k) =>
    writeNode((engine ??= stepEngine()), {
      ...one,
      det: 'the',
      position: { is: 'position.nth', at: set.at, nth: nth(k + 1) },
    });
}

/** What an element that is kept is found again by: what was read of it, or, where the grammar has no words for that, what stands for it. */
export interface FoundBy {
  read?: ReadingNode;
  or: string;
}

/** How what a step names is found again: by the words of its object, or its label. */
export const foundBy = (a: StepAction): FoundBy => ({ read: objectRead(a), or: targetLabel(a.target) });

/** How one of several things named together is found again, by its place in the group (`(the "Ada" Row and the "Bo" Row)`). */
export function foundByOne({ read, or }: FoundBy, k: number): FoundBy {
  const group = read && bare(read);
  const one: unknown = group && 'items' in group && Array.isArray(group.items) ? group.items[k] : undefined;
  return isNode(one) ? { read: one, or } : { or };
}

/**
 * The words that find it again, as the grammar writes them, or those of each of a set by its place in it
 * (`the 2nd Row in the "Orders" Table`); of a set that is itself told by places (`every 2nd Row`), the words
 * of the set.
 */
export function wordsFound({ read, or }: FoundBy, many: boolean): (k: number) => string {
  const each = many && read ? membersRead(read) : undefined;
  if (each) return each;
  const words = (read && wordsRead(read)) ?? or;
  return () => words;
}

/** The words of the element a step acted on (`the Logged Button`). */
export const actedOnWords = (a: StepAction): string => wordsFound(foundBy(a), false)(0);

/**
 * The words that find again what `it` is after a step: the thing it acted on or checked, or each of
 * several. Undefined where the step's own words point back.
 */
export function wordsAfter(a: StepAction): Gave['words'] {
  let on = objectRead(a);
  while (on?.is.split('/')[0] === 'noun.part' && isNode(on.of)) on = on.of;
  if (!on || !/^noun\.(thing|of|group)$/.test(on.is.split('/')[0])) return undefined;
  const set = on;
  return (many) => {
    const words = wordsRead(set);
    return (many ? membersRead(set) : undefined) ?? (words === undefined ? undefined : () => words);
  };
}
