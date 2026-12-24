// The page adapter for the lexicon's evaluator (AGENTS.md principle 21: the core takes generic
// inputs, a thin adapter knows the source). Elements are nodes of the frame, the page's one capture
// of the moment, found by the one engine as a step finds them; every relation, text and reading is
// read from the frame, so nothing runs in the page. A state is what a person sees of the element
// (`seen.ts`), the same reader a check uses.
import {
  customCategory,
  type Description,
  getCategory,
  memberShows,
  nests,
  seeksUnseen,
  thingLabel,
  typesWithMember,
} from '../element-types/index.ts';
import { NamedElement } from '../data/index.ts';
import {
  type Adapter,
  allOfIt,
  asksThing,
  type Claim,
  type Filter,
  ofWords,
  convert,
  DataNode,
  DEFAULT_MODIFIER,
  Evaluator,
  fillsSlot,
  foundName,
  foundNothing,
  inAllAtOnce,
  isNotThere,
  isCount,
  isDataType,
  isQueried,
  isNotComparable,
  isValue,
  eachNamed,
  isPlural,
  nothingLeft,
  placesThing,
  rangeOf,
  readsMember,
  type Operand,
  type Thing,
  type Value,
  standsFor,
  withData,
  textOf,
} from '../lexicon/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError, valueSaid, valueShort } from '../registry/index.ts';
import { parseQuery } from '../select/index.ts';
import { currentSettings } from '../settings/index.ts';
import {
  isItsWords,
  isOfType,
  isRow,
  isRowByWords,
  nearestFirst,
  placedBy,
  showsNow,
  type Snapshot,
  type SNode,
  thingQuery,
  waysCalled,
} from '../snapshot/index.ts';
import {
  forUse,
  hasReference,
  isReference,
  lazyValue,
  references,
  resolve,
  runQuery,
  truthy,
} from '../template/index.ts';
import { profilesInForce } from './core.ts';
import { describeThing } from './bind.ts';
import {
  comparedSaid,
  foundElsewhere,
  hadDialog,
  isAnyDialog,
  missing,
  noPast,
  refuseCut,
  stillSaid,
} from './checks.ts';
import { type DoKit, doerOf } from './doers.ts';
import type { DriverHost, Finder } from './finder.ts';
import { isCheck, said, type StepAction, targetLabel, word } from './grammar.ts';
import {
  type Asking,
  asksValues,
  type Gave,
  gaveNothing,
  IT,
  isPlain,
  saidValue,
  withValues,
} from './itvalue.ts';
import { awaitedGone, type ItPlace, onEach, together } from './lists.ts';
import { thingSaysWhere } from './lookin.ts';
import { truthOf } from './slots.ts';
import { foundBy, type FoundBy, foundByOne, toldByIt, wordsFound, wordsRead } from './nameas.ts';
import { eachKept, type Member, namesKept, thingsHeld } from './named.ts';
import { eachSaved, savedCount, savedEach, storedItems } from './loop.ts';
import { nameElement, nth } from './naming.ts';
import { isTicked, readOn, seenOf } from './seen.ts';
import type { PageControls } from './surface.ts';
import { nameAsked, refuseGap, whyNothing } from './slots.ts';
import { refuseFewer } from './tally.ts';
import { onceSettled } from './them.ts';
import { inTurn, type turnsOn } from './turns.ts';
import { refuseUnsaved } from './valuewait.ts';

/** An element of the page, as the frame it was found in has it. */
export interface PageNode {
  snap: Snapshot;
  node: SNode;
}

/** What `it` stands for: those that are there now, and how many are `gone`. */
interface Its {
  there: PageNode[];
  gone: number;
}

/** What a reference that names an element finds of it, and the type it was kept as. */
interface NamedHere {
  nodes: PageNode[];
  type: string;
}

interface PageDeps {
  /**
   * Every element a description names now, inside `within` when given (else where the step looks). `so` is
   * asked of each before the innermost of those one in another is taken.
   */
  find(d: Description, within?: PageNode, so?: (n: PageNode) => Promise<boolean>): Promise<PageNode[]>;
  /** What `it` and `them` stand for of what is there now, and how many of them are not. */
  it?(): Promise<Its>;
  /** The element a reference's words name, there now; none when it is gone, undefined when they name no element. */
  named?(v: Value, itself: boolean): Promise<NamedHere | undefined>;
  /** How long a phrase waits here (ms). */
  timeout?: () => number;
  /** A member of what stands outside the page (`outside.ts`). */
  outside?: Adapter<PageNode>['outside'];
  /** The evaluator of another place a thing says it is in; a run with one place alone has none. */
  elsewhere?: (at: readonly object[]) => Promise<Evaluator<PageNode | DataNode>>;
  /** The browser's own last dialog, where the run keeps it. */
  dialog?: PageControls['dialog'];
}

/**
 * A value as the run sees it: a template held as the data side's lazy value and resolved only when
 * the evaluator reaches it. A reference that finds nothing gives no value; text with several
 * references is filled.
 */
function lexValue(v: Value): unknown {
  if (v.filled) return v.filled.value;
  // A string that is one reference ("{{orders}}") is its value, resolved when reached; one among other
  // words ("Order {{id}}"), or several, is the text with each filled where it stands.
  if (v.quote === 'double' && hasReference(v.text)) {
    if (!isReference(v.text)) {
      const text = resolve(v.text);
      if (v.names) refuseGap();
      return text;
    }
    const f = lazyValue(`"${v.text.trim()}"`).get();
    return f.missing ? undefined : f.value;
  }
  if (v.quote !== 'template') return v.text;
  let lazy: ReturnType<typeof lazyValue>;
  try {
    lazy = lazyValue(`{{${v.text}}}`);
  } catch {
    return resolve(`{{${v.text}}}`);
  }
  const f = lazy.get();
  const value = f.missing ? undefined : f.value;
  // A slot that stands for a name or a part of a value: read as the kind of it that fits.
  const is = v.slot && fillsSlot(value, { ...v.slot, things: undefined }, v.text);
  return is?.is === 'value' && is.type ? convert(value, is.type) : value;
}

/** The other node in the same frame as `n` (the same element keeps its ref while it lives). */
function inFrameOf(n: PageNode, o: PageNode): SNode | undefined {
  return n.snap === o.snap ? o.node : n.snap.byRef.get(o.node.ref);
}

/** The controls whose value a person sets. */
const CONTROL =
  'input:not([type=hidden]), textarea, select, [role=checkbox], [role=switch], [role=radio], [role=combobox], [role=textbox], [contenteditable=""], [contenteditable=true]';

/** The row a thing says it is in, as the finder takes one: by its words. */
function rowOf(f: Filter): Description | undefined {
  if (f.kind !== 'couple' || f.not || (f.word !== 'in' && f.word !== 'of')) return undefined;
  const row = describeThing(f.object);
  return row && isRowByWords(row) && !row.every && row.quantity === undefined ? row : undefined;
}

/** What the finder is asked for a type by: the thing that says where, a named selector, the row it is found with. */
interface Asked {
  type?: string;
  by?: Thing;
  named?: string;
  row?: Filter;
}
/** Every element of a type, as the finder is asked for them: where the thing (`by`) says, or all over the place. */
const everyOf = ({ type, by, named, row }: Asked): Description => ({
  ...(type ? { category: type } : {}),
  // A name no type has goes through Custom *.
  ...(type && !getCategory(type) && customCategory(type) ? { custom: true } : {}),
  exact: true,
  states: [],
  context: row ? [{ rel: 'in', target: rowOf(row)! }] : [],
  every: true,
  // Found by a named selector (under the hood).
  ...(named ? { selector: named.replace(/^@/, '') } : {}),
  ...(!by || thingSaysWhere(by) ? { everywhere: true } : {}),
});

/** Elements of one frame in the order a step counts them. */
const inOrder = (nodes: PageNode[]): PageNode[] => {
  const { snap } = nodes[0] ?? {};
  if (!snap) return nodes;
  const all = nodes.map((n) => n.node);
  const sorted =
    snap.file.kind === 'desktop' ? snap.readingOrder(all) : all.sort((a, b) => a.order - b.order);
  return sorted.map((node) => ({ snap, node }));
};

function pageAdapter(deps: PageDeps): Adapter<PageNode> {
  /** The words of an element: what is typed or chosen in a field, else its text. */
  const words = (n: PageNode, type?: string) => String(seenOf(n.snap, n.node).holds('contains', type) ?? '');
  /** Each way a claim of its words is asked of it. */
  const says = (n: PageNode, word: string, type?: string) => seenOf(n.snap, n.node).says(word, type);
  /** The rows a page marks of those words: none, too, where it marks nothing as one. */
  const rowsThere = (row: Description): Promise<number> =>
    deps.find({ ...row, every: true }).then(
      (all) => all.length,
      (e) => {
        if (e.code !== 'E_AMBIGUOUS') throw e;
        return 0;
      },
    );
  /**
   * Refuse a thing placed by a Row that is said in other words (`in a Row not containing "Zed"`, `below the Row
   * containing "Di"`), where the page marks no row: whether one is as said, nothing tells.
   */
  const rowTold = async (th: Thing, row: Operand): Promise<void> => {
    if (row.kind !== 'thing' || !isRow(row.type)) return;
    for (const f of row.filters) {
      const other = f.kind === 'couple' ? describeThing(f.object) : undefined;
      if (other && isRowByWords(other)) await deps.find({ ...other, every: true });
    }
    if (!row.filters.some((f) => f.kind === 'couple' && f.not && isValue(f.object))) return;
    if ((await deps.find({ ...everyOf({ type: row.type }), everywhere: true })).length) return;
    const thing = describeThing({ ...th, filters: [], quant: undefined, count: undefined });
    if (thing && (await deps.find({ ...thing, every: true })).length)
      throw new PbError('E_AMBIGUOUS', `whether ${thingLabel(thing)} is in such a Row cannot be told`, {
        possibleCause:
          'this may be because the page draws its rows with no markup that says so, and only the words of one tell it there (in the Row containing "…")',
      });
  };
  let gone = 0;
  const allNamed = async (all: Value[]) => {
    let each: (NamedHere | undefined)[] = [];
    await onceSettled({ timeout: deps.timeout?.() ?? 0, noneYet: false }, async () => {
      each = [];
      for (const v of all) each.push(await deps.named!(v, false));
      const there = each.filter((x) => x?.nodes.length);
      return { there, gone: each.filter((x) => x).length - there.length };
    });
    return each;
  };
  return {
    nests: (type) => nests(getCategory(type ?? '')),
    words(n, type, now) {
      if (now && !showsNow(n.node)) return [];
      return says(n, 'contains', type).map((way) => String(way ?? ''));
    },
    called: (n, type) =>
      isItsWords(type) ? says(n, 'contains', type).map(String) : waysCalled(n.snap, n.node, type),
    saying(type, { within, by, query: named, first, row }) {
      const cat = getCategory(type ?? '');
      // A Text is told by each way its words are read.
      if (cat?.textOnly || (nests(cat) && !first && !cat?.routes?.length)) return undefined;
      return async (word, wants, adverb) => {
        const each: Set<string>[] = [];
        const all = new Map<string, PageNode>();
        for (const want of wants) {
          // What is not there is no part of anything.
          if (want === undefined || want === null) {
            each.push(new Set());
            continue;
          }
          const pattern = want instanceof RegExp ? want : undefined;
          const text = pattern ? pattern.source : textOf(want);
          // Every text holds an empty one, which finds nothing by itself.
          if (!text.trim()) return undefined;
          const found = await deps.find(
            {
              ...everyOf({ type, by, named, row }),
              text,
              ...(pattern ? { pattern } : {}),
              exact: false,
              ...(word === 'starts with' || word === 'ends with' ? { match: word } : {}),
              ...(adverb ? { adverb } : {}),
              profiles: profilesInForce(),
            },
            within,
            typeof first === 'function' ? first : undefined,
          );
          for (const n of found) all.set(n.node.ref, n);
          each.push(new Set(found.map((n) => n.node.ref)));
        }
        return {
          ...(nests(cat) && !first ? { innermost: true } : {}),
          all: each.length > 1 ? inOrder([...all.values()]) : [...all.values()],
          each: each.map((refs) => (n) => refs.has(n.node.ref)),
        };
      };
    },
    async find(typed, { name, within, how, query: named, so, by, row }) {
      // A comparison word on the name (`whose name contains "Case"`) is the finder's
      // own name match in that mode, so the type's definition of what it is found by decides, as it
      // does for the text in front of a type; and so with a pattern (`the /^Case/ Field`).
      const match: Description['match'] =
        how === 'is' || how === 'equals' || how === 'starts with' || how === 'ends with' ? how : undefined;
      const words =
        name &&
        (name.quote === 'regex' ? new RegExp(name.text, name.flags) : lexValue({ ...name, names: true }));
      const pattern = words instanceof RegExp ? words : undefined;
      const front = !!pattern && how === undefined;
      const loose = !!name && (how === undefined ? front : how !== 'is' && how !== 'equals');
      // Every name holds an empty one: a reference that finds nothing names no element.
      if (name && words === undefined)
        throw foundNothing(name, `the name of the ${typed ?? 'element'}`, whyNothing(name.text));
      const d: Description = {
        ...everyOf({ type: typed, by, named, row }),
        ...(pattern ? { text: pattern.source, pattern } : name ? { text: String(words) } : {}),
        ...(front ? { front: true } : {}),
        ...(loose ? { byName: true } : {}),
        ...(match ? { match } : {}),
        // A comparison goes by its adverb and by what the profiles say its word means, as anywhere.
        ...(name?.modifier ? { adverb: name.modifier } : {}),
        ...(how ? { profiles: profilesInForce() } : {}),
        exact: !loose,
      };
      // A type called by its column header (a Cell) is named from outside
      // the place it is looked for in (`the "Amount" Cell in the "Bread" Row`: the header is not in
      // the Row), so it is found on the whole page and kept when it is inside.
      if (name && within && typed && getCategory(typed)?.routes?.includes('on it without a header')) {
        const all = await deps.find({ ...d, everywhere: true }, undefined, so);
        return all.filter((n) => {
          const w = inFrameOf(n, within);
          return !!w && w.el !== n.node.el && w.el.contains(n.node.el);
        });
      }
      return deps.find(d, within, so);
    },
    saidLast(th) {
      const d = describeThing(th);
      return d && isAnyDialog(d) ? stillSaid(deps.dialog?.()) : undefined;
    },
    state: async (n, s, type) => seenOf(n.snap, n.node).state(s, type),
    async relate(n, word, other, types) {
      const o = inFrameOf(n, other);
      if (!o) return false;
      const stands = placedBy(word, [o], types);
      // A line that holds a place word with no meaning is refused as it is read (meaning.ts).
      if (!stands) throw new PbError('E_INPUT', `nothing says when one thing is \`${word}\` another`);
      return stands(n.node);
    },
    async standing(set, word, others, types) {
      const snap = set[0]?.snap;
      if (!snap || !set.every((n) => n.snap === snap)) return undefined;
      const of = others.map((o) => inFrameOf(set[0], o)).filter((x): x is SNode => !!x);
      const stands = placedBy(word, of, types);
      const hit = stands && set.filter((n) => stands(n.node));
      if (word !== 'near' || !hit) return hit;
      // The nearest first, as a description is found.
      return nearestFirst(
        hit.map((n) => n.node),
        of,
      ).map((node) => ({ snap, node }));
    },
    text: async (n) => words(n),
    // What the element holds, which every comparison word reads: a field holds what is typed in
    // it, a dropdown the options chosen (their words, not their codes), a box whether it is ticked, and
    // anything else its text.
    holds: async (n, word, type) => seenOf(n.snap, n.node).holds(word, type),
    says,
    async read(n, as, type) {
      // An element no words of the line named (`its description`) is described as a step would name it.
      if (readsMember(as)?.member === 'description') return nameElement(n.snap, n.node).thing;
      return readOn(n.snap, n.node, as, type).value;
    },
    member: (member, type) =>
      memberShows(member, type)?.def ??
      typesWithMember(member)
        .map((t) => memberShows(member, t)?.def)
        .find(Boolean),
    ...(deps.outside ? { outside: deps.outside } : {}),
    async hasValue(n, type) {
      // A control has a value when something is set in it: typed, chosen, ticked (an empty Textbox
      // has none). A container has one when it holds any text or any control at all (empty Cells
      // and Rows do not count).
      if (isTicked(n.node, type) || n.node.el.matches(CONTROL))
        return seenOf(n.snap, n.node).state('filled', type);
      if (words(n).trim() !== '') return true;
      return !!n.node.el.querySelector(CONTROL);
    },
    same: (a, b) => inFrameOf(a, b) === a.node,
    isType: async (n, type) => isOfType(n.snap, n.node, type),
    value: lexValue,
    holdsReference: hasReference,
    nothing: whyNothing,
    truth: truthy,
    async whole(th) {
      // A Text by a thing it holds: which one is the innermost hangs on that, as it does on its words.
      const holds =
        nests(getCategory(th.type ?? '')) &&
        (!th.vtype || th.readAfter) &&
        th.filters.some(
          (f) =>
            f.kind === 'couple' &&
            (f.word === 'contains' || f.word === 'with') &&
            f.object.kind === 'thing' &&
            !f.object.vtype,
        );
      if (!holds && th.type !== 'Item') return undefined;
      const d = describeThing({ ...th, vtype: undefined, quant: undefined, count: undefined });
      return d && (holds || d.item) ? deps.find({ ...d, every: true }) : undefined;
    },
    async inRow(th) {
      const said = th.filters.find(rowOf);
      if (said) return (await rowsThere(rowOf(said)!)) ? undefined : said;
      for (const f of th.filters) if (f.kind === 'couple') await rowTold(th, f.object);
      return undefined;
    },
    async it() {
      const its = await deps.it?.();
      gone = its?.gone ?? 0;
      return its?.there;
    },
    gone: () => gone,
    ...(deps.named ? { named: deps.named, allNamed } : {}),
    saved: savedCount,
    saves: eachSaved,
    query(src, of) {
      const found = runQuery(src, of as Record<string, unknown>);
      return found === undefined ? [] : Array.isArray(found) ? found : [found];
    },
    together: eachKept,
    things: thingsHeld,
    ...(deps.elsewhere ? { elsewhere: deps.elsewhere as Adapter<PageNode>['elsewhere'] } : {}),
  };
}

/** When each evaluator warning was last logged. */
const warnedAt = new Map<string, number>();

/**
 * The lexicon's evaluator over what a finder finds, on a page and a desktop alike: `on` gives the
 * finder for a description (the page it is on), `it` what the phrase before was on: one element, or
 * each of several (`it` and `them` alike), `kept` the element a name was given to, and how long a phrase waits
 * for one, `outside` what stands outside the page, `elsewhere` the evaluator of another place, where a run has
 * one, and `dialog` the browser's own last dialog.
 */
export function stepEvaluator(
  on: (d: Description) => Promise<{ find: Finder; host: DriverHost }>,
  it: () => Promise<Its>,
  kept: Pick<PageDeps, 'named' | 'timeout'>,
  outside?: PageDeps['outside'],
  elsewhere?: PageDeps['elsewhere'],
  dialog?: PageDeps['dialog'],
): Evaluator<PageNode | DataNode> {
  const adapter = pageAdapter({
    async find(d, within, so) {
      const { find, host } = await on(d);
      const snap = within ? within.snap : await host.snap();
      const named = (x: Description): Promise<SNode[]> =>
        find.matchAll(
          snap,
          within
            ? { op: 'within', scope: parseQuery(`ref=${within.node.ref}`), inner: thingQuery(x) }
            : find.words(x),
        );
      if (!so) return (await named(d)).map((node) => ({ snap, node }));
      // Each one the description could name, in another or not, is asked; then it names those it holds for.
      const each = new Set<SNode>();
      await named({ ...d, so: (n) => !each.add(n as SNode) });
      const held = new Set<object>();
      for (const node of each) if (await so({ snap, node })) held.add(node);
      return (await named({ ...d, so: (n) => held.has(n) })).map((node) => ({ snap, node }));
    },
    it,
    ...kept,
    ...(outside ? { outside } : {}),
    ...(elsewhere ? { elsewhere } : {}),
    ...(dialog ? { dialog } : {}),
  });
  // Data elements answer beside the page's: a query can mix them.
  return new Evaluator(withData(adapter), {
    // The settings as they stand when they are asked for: a phrase before this one may have changed one.
    get emptyEvery() {
      return currentSettings().emptyEvery ?? 'fail';
    },
    get modifier() {
      return currentSettings().comparison ?? DEFAULT_MODIFIER;
    },
    profiles: profilesInForce(),
    unseen: seeksUnseen,
    warn: (msg) => {
      // A step retried while it waits asks the same again: each warning is logged once a while.
      const now = Date.now();
      if ((warnedAt.get(msg) ?? 0) > now - 10_000) return;
      warnedAt.set(msg, now);
      if (warnedAt.size > 500) warnedAt.clear();
      recordEvent({ type: 'log', level: 'warn', msg });
    },
  });
}

/**
 * What was read of the members a claim did not hold for, in a failure's words: one as the failure of any
 * check says a value, by its end where that was asked, and of several the first few.
 */
const sawSaid = (saw: unknown[] = [], claim?: Claim): string => {
  if (!saw.length) return '';
  const ends = claim?.kind === 'couple' && claim.word === 'ends with';
  const one = (x: unknown, say: (v: unknown) => string): string => {
    if (x === undefined || x === null) return 'not there';
    const v = forUse(x);
    return v === '' ? 'empty' : say(v);
  };
  // One list (a Dropdown's options) is said as the several it holds.
  const all = saw.length === 1 && Array.isArray(saw[0]) && saw[0].length ? (saw[0] as unknown[]) : saw;
  return saw.length === 1 && all === saw
    ? `; it is ${one(saw[0], (v) => valueSaid(v, ends))}`
    : `; they are ${all
        .slice(0, 5)
        .map((x) => one(x, (v) => valueShort(v, 80, ends)))
        .join(', ')}${all.length > 5 ? ' …' : ''}`;
};

/** The failure of a check of a thing that is not there, saying so as every check does; undefined for what is no thing of the page. */
async function notThere(a: StepAction, kit: DoKit, lostIn?: string): Promise<PbError | undefined> {
  let on = a.lex!.check!.subject;
  while (on.kind === 'of' || on.kind === 'sum') on = on.kind === 'sum' ? on.of : on.inside;
  if (on.kind !== 'thing' || !on.type) return undefined;
  // A plain name is looked for once more, also where no person can see it; anything more said of the thing is not,
  // and what stands in data is on no page.
  if (!on.name || on.name.quote === 'regex' || on.filters.length || isDataType(on.type))
    return nothingFound(
      a,
      `no ${on.type} was found`,
      lostCause(lostIn) ?? inAllAtOnce(on) ?? hadDialog(on.type, kit),
    );
  return missing(
    a,
    {
      category: on.type,
      text: String(lexValue(on.name) ?? ''),
      exact: true,
      states: on.states.filter((x) => !x.not).map((x) => x.state),
      context: [],
      every: true,
    },
    kit.surface,
    kit,
  );
}

/**
 * Whether a line reads anything that may still change: a thing of the page, or what the phrase before
 * found. Written and saved values stay what they are, so they are not waited for.
 */
const isLive = (...read: unknown[]): boolean =>
  /"kind":"(?:thing|it)"|"things":\[/.test(JSON.stringify(read));

/** Whether a claim asks whether a value is there, or whether it is true, which one that is not there answers too. */
const asksPresence = (claim: Claim): boolean =>
  claim.kind === 'all' || claim.kind === 'any'
    ? claim.items.every(asksPresence)
    : claim.kind === 'valued' ||
      (claim.kind === 'exists' && !claim.not) ||
      (claim.kind === 'state' && (claim.state === 'true' || claim.state === 'false'));

/** Whether a check holds where nothing is so: of `no` thing, or of what is `not` so. */
const saysNot = (...read: unknown[]): boolean =>
  /"(?:quant|word)":"no(?:ne)?"|"not":true/.test(JSON.stringify(read));

/** The texts a check is held against, as its line writes them; the place a thing in it is in (`elsewhere`) has its own. */
const textsOf = (read: unknown): string[] =>
  Array.isArray(read)
    ? read.flatMap(textsOf)
    : !read || typeof read !== 'object'
      ? []
      : (read as Value).kind === 'value'
        ? (read as Value).quote === 'double'
          ? [(read as Value).text]
          : []
        : Object.entries(read).flatMap(([key, x]) => (key === 'elsewhere' ? [] : textsOf(x)));

/** The names a check is of, or that what it is of is looked for in (`no Data Row in {{orders}}`), each asked as `nameAsked` says. */
function namesAsked(a: StepAction, about: Operand, claim: Claim): void {
  if (about.kind === 'list') for (const x of about.items) namesAsked(a, x, claim);
  if (about.kind === 'thing')
    for (const f of about.filters)
      if (f.kind === 'couple' && (f.word === 'in' || f.word === 'of') && f.object.kind === 'value')
        namesAsked(a, f.object, { kind: 'exists', not: true });
  if (about.kind !== 'value' || about.filled) return;
  const free = asksPresence(claim);
  if (about.quote === 'template') nameAsked(about.text, a.asked, free);
  else if (about.quote === 'double') for (const r of references(about.text)) nameAsked(r.raw, a.asked, free);
}

/**
 * One look of a check. What a claim says of the Rows of a page that marks none is asked as `the Row containing …`
 * is, which stops where a line of the page says it: nothing tells whether that is a Row.
 */
async function lookAt(ev: LexPlace['ev'], subject: Operand, claim: Claim, stood?: true) {
  const r = await ev.check(subject, claim, undefined, stood);
  if (r.members || subject.kind !== 'thing' || !isRow(subject.type)) return r;
  const all = claim.kind === 'all' || claim.kind === 'any' ? claim.items : [claim];
  const says = all.filter(ofWords) as Filter[];
  for (const words of claim.kind === 'any' ? says.map((f) => [f]) : says.length ? [says] : [])
    await ev.nodes({
      ...subject,
      quant: undefined,
      count: undefined,
      filters: [...subject.filters, ...words],
    });
  return r;
}

/**
 * A check in the grammar's words, asked again until it holds or the time is up: the elements it found
 * holding, or its failure.
 */
async function lexCheck(
  a: StepAction,
  p: LexPlace,
  end: number,
): Promise<{ found: PageNode[]; failed?: PbError }> {
  const { ev } = p;
  const { subject, claim, stood } = a.lex!.check!;
  namesAsked(a, subject, claim);
  for (const text of textsOf(claim)) for (const r of references(text)) nameAsked(r.raw, a.asked);
  // What a page shows may not be a value of the type yet (a total still loading), or may hold two of
  // what the claim is about while it changes: it is looked at again until the time is up.
  const live = isLive(subject, claim);
  const look = () =>
    lookAt(ev, subject, claim, stood).catch((e) => {
      const maySettle = e.code === 'E_AMBIGUOUS' || (live && (isNotComparable(e) || isNotThere(e)));
      if (maySettle && Date.now() < end) return undefined;
      throw e;
    });
  let r = await look();
  while (!r?.pass && Date.now() < end) {
    await new Promise((ok) => setTimeout(ok, 200));
    r = await look();
  }
  // The last look read it, or its failure was thrown.
  r = r!;
  recordEvent({ type: 'condition', text: said(a), holds: r.pass });
  if (live && (!r.pass || saysNot(subject, claim)))
    await refuseCut(textsOf([subject, claim]), said(a), p.kit);
  if (r.pass)
    return {
      found: r.held.flatMap((x) =>
        'node' in x && !(x.node instanceof DataNode) ? [x.node as PageNode] : [],
      ),
    };
  const none = r.empty === 'fail';
  if (r.lacks)
    return {
      found: [],
      failed: new PbError('E_ASSERT', `${said(a)}: it is not there`, {
        possibleCause: 'this may be because nothing has set it, or it was cleared',
      }),
    };
  const gone = !none && !r.members && !r.because && (await notThere(a, p.kit, r.lostIn));
  if (gone) return { found: [], failed: gone };
  // Where every one of them was looked for may be gone.
  const place =
    none && subject.kind === 'thing' && subject.type
      ? await foundElsewhere(
          { category: subject.type, exact: true, states: [], context: [], every: true },
          p.kit,
        )
      : undefined;
  const read = subject.kind === 'thing' || subject.kind === 'of' ? readsMember(subject.vtype) : undefined;
  const cause =
    read && ev.a.member?.(read.member, subject.kind === 'thing' ? subject.type : undefined)?.cause;
  return {
    found: [],
    failed: new PbError(
      'E_ASSERT',
      none
        ? `${said(a)}: nothing was found, and every needs at least one`
        : `${said(a)}: it holds for ${r.passed} of ${r.members}${r.because ? ` (${r.because})` : ''}${sawSaid(r.saw, claim)}${r.compared && !r.because ? comparedSaid(r.compared) : ''}`,
      none
        ? {
            possibleCause:
              place ??
              'this may be because the set is empty; the emptyEvery setting can lower this, or "any" allows none',
          }
        : cause
          ? { possibleCause: `this may be because ${cause}` }
          : undefined,
    ),
  };
}

/** What a line the evaluator reads needs of where it runs: a page or an app. */
export interface LexPlace extends ItPlace {
  ev: Evaluator<PageNode | DataNode>;
  /** How a value is kept and said there, what the phrase before gave, and how long a phrase waits. */
  kit: DoKit;
  /** Run the phrase on one element found, as `it`. */
  on(a: StepAction, found: PageNode): Promise<unknown>;
  /** The turns of several found together; `named`: what the words that found them name now. */
  turns(found: PageNode[], named: () => Promise<PageNode[]>): Promise<ReturnType<typeof turnsOn>>;
  /** Drag one element found to another, or, where none is given, each that `it` is as it stands. */
  drag(a: StepAction, from: PageNode | undefined, to: PageNode): Promise<unknown>;
  /** What a check found holding: `it` and `them` for the phrase after. */
  them(found: PageNode[]): unknown;
  /**
   * An element found, kept as it is now, with the words that find it again and its place among those the
   * query names, where the query names them later too.
   */
  kept(n: PageNode, words: string, member: Member | undefined, type?: string): Promise<NamedElement>;
  /** The phrase names nothing to act on (`click no Button`): nothing is done, and the log says so. */
  idle(why: 'no' | 'not' | 'empty'): void;
  /** Runs the phrase on one of the things it names, in the mode in force for that one. */
  byItself?(run: () => Promise<unknown>): Promise<unknown>;
}

/** The words whose value the evaluator reads: a save, an insert, a log at any level, a get, a return, a replace. */
export const readsValue = (a: StepAction): boolean =>
  a.level !== undefined || ['save', 'insert', 'get', 'return', 'replace'].includes(a.word);

const pause = () => new Promise((ok) => setTimeout(ok, 200));

/** Whether what an operand reads to is several values: a found value says how many it is by its own words. */
const namesSeveral = (q: Operand): boolean =>
  isPlural(q) ||
  (q.kind === 'of' && !isCount(q.vtype) && namesSeveral(q.inside)) ||
  (q.kind === 'found' && (!!q.quant || !!q.nth || !!q.position?.to)) ||
  // How many there are is one value, of a set too.
  (q.kind === 'thing' && !isCount(q.vtype) && (!!q.plural || q.quant === 'every'));

/**
 * What an operand reads to: one value, or a list where it names several. An element read as itself is
 * kept where `found` says how it is found again, and gives its value anywhere else. One thing it names that
 * is not there is waited for, then the phrase fails: nothing is never kept or said as if it had been read.
 * `nodes` takes the elements read as themselves.
 */
async function lexRead(
  a: StepAction,
  what: Operand,
  p: LexPlace,
  found?: FoundBy,
  nodes: PageNode[] = [],
): Promise<unknown> {
  const end = Date.now() + p.kit.timeout;
  const given = await withGiven(what, p.kit.gave());
  const filled = await thingInSlot(given, p);
  const q = await eachRead(filled, p);
  // What `it` tells, and what fills a slot, is no thing by the line's own words.
  const byIt = toldByIt(what) || filled !== given;
  // What the words name is waited for, each of several; what a written or a saved value holds, and what stands
  // in data, is there or not.
  const live = isLive(q) && !(q.kind === 'thing' && isDataType(q.type));
  let here!: ReadHere;
  const look = async () => {
    await onceSettled({ timeout: end - Date.now(), noneYet: false }, async () => {
      here =
        (found && filled !== given ? await heldHere(a, q, p, found) : undefined) ??
        (await readHere(a, q, p, found));
      return { there: here.items, gone: here.gone?.length ?? 0 };
    });
    return here;
  };
  await look();
  while (here.late && live && Date.now() < end) {
    await pause();
    await look();
  }
  here.late?.();
  if (here.gone) p.ev.warn(`${here.gone.join(', ')} gone; left out`);
  const { items } = here;
  const many = namesSeveral(q);
  const values: unknown[] = [];
  // The words are the grammar's, each of several named together by its own, worked out where an element is
  // kept; one told by what `it` is now goes by its own name, since the same words say another thing later.
  const words = new Map<Operand, (k: number) => string>();
  for (const { x, of, k, by, own, held } of items) {
    if ('value' in x) {
      values.push(x.value);
      continue;
    }
    if (x.node instanceof DataNode) {
      values.push(x.node.value);
      continue;
    }
    if (!held) nodes.push(x.node);
    if (by && (of.kind === 'thing' || of.kind === 'it' || held)) {
      const byName = own || byIt || (of !== q && !by.read);
      if (!byName && !words.has(of)) words.set(of, wordsFound(by, namesSeveral(of)));
      const told =
        (byName ? undefined : words.get(of)!(k)) ?? nameElement(x.node.snap, x.node.node).thing ?? said(a);
      const type = held ?? (of.kind === 'thing' ? of.type : undefined);
      values.push(await p.kept(x.node, told, own || byIt ? undefined : { of, k }, type));
    } else
      values.push(
        readOn(x.node.snap, x.node.node, undefined, of.kind === 'thing' ? of.type : undefined).value,
      );
  }
  // `them containing "A"` and `the 1st Cell in every Row` are as many as are so, and one or another is what
  // the one taken is.
  const asFound = !['value', 'found', 'sum'].includes(q.kind) && values.length > 1;
  const taken = q.kind === 'list' && (!items.length || namesSeveral(items[0].of));
  return many || asFound || taken ? values : values[0];
}

/** One that is read: the operand it is of, its place among those of it, and how it is found again. */
interface ReadOne {
  x: Awaited<ReturnType<LexPlace['ev']['set']>>[number];
  of: Operand;
  k: number;
  by?: FoundBy;
  /** No thing by the line's own words: told by what `it` is, or by what fills a slot. */
  own?: boolean;
  /** The type of a kept thing in a slot for one, which is that thing. */
  held?: string;
}

/** What is read of an operand as things stand. */
interface ReadHere {
  items: ReadOne[];
  /** Something it names is not there: what is said of that once it is waited for no more. */
  late?: () => void;
  /** Those of what one name holds that are gone while others are there: they are left out, as of `them`. */
  gone?: string[];
}

/**
 * What an operand names that is there now, each of several as it says itself: all of them, or, joined by
 * `or`, the first there is, as an action takes them.
 */
async function readHere(
  a: StepAction,
  q: Operand,
  p: LexPlace,
  by?: FoundBy,
  one = false,
): Promise<ReadHere> {
  if (q.kind === 'list' && !q.how) {
    const items: ReadOne[] = [];
    const late: (() => void)[] = [];
    const gone: string[] = [];
    let nothing: ReadOne[] | undefined;
    for (const [k, written] of q.items.entries()) {
      const x = a.whole ? asItself(written, p) : written;
      // One or another is what is there of them: a kept thing that is gone is none.
      if (q.by === 'or' && x !== written && (await isGone(x, p))) {
        late.push(() => {});
        continue;
      }
      const filled = await thingInSlot(x, p);
      const own = toldByIt(x) || filled !== x;
      const got =
        (by && filled !== x ? await heldHere(a, filled, p, by) : undefined) ??
        (await readHere(a, await eachRead(filled, p), p, by && foundByOne(by, k), true));
      if (!got.items.length && (await isGone(x, p))) gone.push(`{{${(x as Value).text}}}`);
      const each = own ? got.items.map((i): ReadOne => ({ ...i, own })) : got.items;
      // Of one or another, a name that nothing was saved as is passed over, too.
      const empty = q.by === 'or' && each.length > 0 && each.every((i) => holdsNothing(i.x));
      if (empty) nothing ??= each;
      else if (q.by === 'or' && each.length && !got.late) return { items: each };
      if (q.by === 'and') items.push(...each);
      if (got.late) late.push(got.late);
    }
    if (gone.length && !items.length && q.by === 'and')
      late.push(() => {
        throw nothingLeft(gone);
      });
    if (nothing && !late.length) return { items: nothing };
    const said = () => {
      if (q.by === 'or') throw nothingFound(a, 'none of them was found');
      for (const say of late) say();
    };
    return {
      items,
      ...(late.length ? { late: said } : {}),
      ...(gone.length && items.length ? { gone } : {}),
    };
  }
  try {
    const { items, late } = await foundHere(a, q, p, one);
    return { items: items.map((x, k) => ({ x, of: q, k, by })), ...(late ? { late } : {}) };
  } catch (e) {
    if ((e as PbError).code !== 'E_NOT_FOUND') throw e;
    return {
      items: [],
      late: () => {
        throw e;
      },
    };
  }
}

/** A kept thing in a slot for one is that thing, there now; undefined for anything else in it. */
async function heldHere(a: StepAction, o: Operand, p: LexPlace, by: FoundBy): Promise<ReadHere | undefined> {
  const kept = o.kind === 'value' && !o.vtype ? await p.ev.a.named?.(o, false) : undefined;
  if (!kept) return undefined;
  const [node] = kept.nodes as PageNode[];
  const none = () => {
    throw nothingFound(a);
  };
  return node
    ? { items: [{ x: { node }, of: o, k: 0, by, own: true, held: kept.type }] }
    : { items: [], late: none };
}

/** The same of one operand: one thing, or two where a plural names several; `any` may be none. */
async function foundHere(a: StepAction, q: Operand, p: LexPlace, one: boolean) {
  if (q.kind === 'found' || q.kind === 'sum') return { items: await madeHere(q, p) };
  // So many of a set (`save 2 Rows`, `save the first 2 Rows`): as many as an action takes.
  if (q.kind === 'thing' && (q.count || rangeOf(q))) return { items: (await p.ev.targets(q)).items };
  const items = p.ev.meant(q, await p.ev.set(q));
  if (q.kind !== 'thing' || (q.quant && q.quant !== 'every')) return { items };
  const several = namesSeveral(q) && !q.quant && !eachNamed(q) && !isQueried(q.type);
  if (items.length >= (several ? 2 : 1)) return { items };
  const late = () => {
    const type = q.type ?? 'element';
    if (q.quant === 'every') return p.ev.emptyEvery(type, inAllAtOnce(q));
    if (several)
      throw nothingFound(
        a,
        `several are named, and ${items.length ? items.length : 'none'} is there`,
        `only one is meant, or any that are there ("the ${type}", "any ${type}")`,
      );
    const sought = one ? describeThing(q) : undefined;
    throw nothingFound(
      a,
      sought && `no ${targetLabel(sought)} was found`,
      toldByIt(q) ? IT_NOT_SO : undefined,
    );
  };
  return { items, late };
}

/** Whether what is read is a reference that found nothing. */
const holdsNothing = (x: ReadOne['x']): boolean => !('node' in x) && standsFor(x.value) === undefined;

/** What is read as each of several: a name that holds several things, and what `all of` and `any of` count. */
async function eachRead(o: Operand, p: LexPlace): Promise<Operand> {
  const q = p.ev.eachThing(o);
  if (q.kind !== 'list' || !q.how) return q;
  return { kind: 'list', by: p.ev.takesEvery(q) ? 'and' : 'or', items: await p.ev.counted(q) };
}

/** Whether what is read is of one of the things a name holds, and that is there no more. */
const isGone = async (o: Operand, p: LexPlace): Promise<boolean> =>
  o.kind === 'value' &&
  !!o.filled &&
  (await p.ev.kept({ ...o, vtype: undefined, via: undefined }))?.length === 0;

/** A kept thing that a `get`, a `save` or an `insert` names with no quotes among several, as the thing it is; anything else as it is. */
function asItself(o: Operand, p: LexPlace): Operand {
  if (o.kind !== 'value' || o.vtype || o.slot || o.filled || o.quote !== 'template' || !namesKept(o))
    return o;
  const value = p.kit.value(`{{${o.text}}}`, true);
  return value instanceof NamedElement ? { ...o, filled: { value } } : o;
}

/** What fills a slot for a thing (`'Button: {{x}}'`): the thing its reference names or holds; anything else as it is. */
const thingInSlot = async (o: Operand, p: LexPlace): Promise<Operand> =>
  o.kind === 'value' && o.slot?.things ? p.ev.inSlot(o, !o.slot.values?.length) : o;

/** What a value slot of a phrase names (`enter its label into …`), read before the phrase's word is done. */
async function slotRead(
  a: StepAction,
  { query, reading }: NonNullable<StepAction['reads']>[number],
  p: LexPlace,
): Promise<unknown> {
  const v = await lexRead(a, query, p, { read: reading, or: said(a) });
  if (standsFor(v) === undefined || standsFor(v) === null)
    throw nothingFound(
      a,
      `${wordsRead(reading) ?? said(a)} holds nothing`,
      'nothing has set it, or it was cleared',
    );
  return v;
}

/** How a phrase asks for its values where it runs: what was given before it, and the evaluator there. */
export const askingOn = (a: StepAction, gave: Gave | undefined, place: () => LexPlace): Asking => ({
  said: said(a),
  check: isCheck(a),
  gave: () => gave,
  read: (slot) => slotRead(a, slot, place()),
});

/** Whether a value a condition asks about is true, with what `it` is there read for it. It may be about any name, but for one that is over. */
export const truthHere = async (a: StepAction, asking: Asking): Promise<boolean> => {
  for (const r of references(a.value)) nameAsked(r.raw, true);
  return asksValues(a) ? withValues(a, { ...asking, check: true }, async () => truthOf(a)) : truthOf(a);
};

/**
 * What the evaluator reads, with `it` as the value the phrase before gave where it gave one: it stands in
 * its place as a stored value does (`get "{{total}}" money, then ensure it is less than "$10"`). Where only
 * a thing can stand (`the Button in it`, `it is visible`) it stays the thing. Data that says no place is
 * looked for in it, and where it is things, each of them is one `Data`.
 */
export async function withGiven<T>(tree: T, gave: Gave | undefined): Promise<T> {
  const given = saidValue(gave);
  const things = given ? undefined : await thingsAsData(tree, gave);
  if (!given && !things) return tree;
  const valued = (filled: { value: unknown }): Value => ({
    kind: 'value',
    quote: 'template',
    text: IT,
    filled,
  });
  /**
   * `described`: inside what a thing is told by; `asThing`: only a thing can stand here; `held`: inside what a
   * thing holds, which is looked for there.
   */
  type Where = { described?: boolean; asThing?: boolean; held?: boolean };
  const swap = (x: unknown, at: Where): unknown => {
    if (Array.isArray(x)) return x.map((y) => swap(y, at));
    if (!x || typeof x !== 'object') return x;
    let node = x as {
      kind?: string;
      type?: string;
      word?: string;
      among?: unknown;
      filled?: unknown;
      filters?: Filter[];
      object?: { kind?: string };
      claim?: Claim;
    };
    if (isFound(node)) return x;
    if (node.kind === 'it') return at.asThing || !given ? x : valued(given);
    const data = node.kind === 'thing' && isDataType(node.type) && !node.among;
    const holds = data ? (given ?? (isQueried(node.type) ? things : undefined)) : undefined;
    if (holds) {
      const { filters = [] } = node;
      const it = valued(holds);
      const inIt = filters.map((f) => (saysPlace(f) && f.object.kind === 'it' ? { ...f, object: it } : f));
      if (!at.held && !filters.some(saysPlace)) inIt.push({ kind: 'couple', word: 'in', object: it });
      node = { ...node, filters: inIt };
    }
    // `is it`: the same value, not the same thing.
    const same = !!given && node.kind === 'same' && node.object?.kind === 'it';
    const placed = (k: string): boolean => node.kind === 'couple' && /^(object|and)$/.test(k);
    const thing = (k: string): boolean =>
      k === 'among' ||
      (k === 'items' && !!at.asThing) ||
      (k === 'subject' && !!node.claim && asksThing(node.claim)) ||
      (placed(k) && placesThing(node.word ?? '', !!at.described));
    return Object.fromEntries(
      Object.entries(same ? { ...node, kind: 'couple', word: 'equals', is: true } : node).map(([k, v]) => [
        k,
        swap(v, {
          described: k === 'filters' || (at.described && k !== 'claim'),
          asThing: thing(k),
          held: at.held || (placed(k) && !saysPlace(node as Filter)),
        }),
      ]),
    );
  };
  return swap(tree, {}) as T;
}

/**
 * The things `it` stands for, each as the value that `Data` is, where some is looked for in it: by its name, or
 * because the line says no place (`get every Cell, then for every Data in it, …`).
 */
async function thingsAsData(tree: unknown, gave: Gave | undefined): Promise<{ value: unknown } | undefined> {
  let [named, asked] = [false, false];
  const walk = (x: unknown): void => {
    if (!x || typeof x !== 'object' || isFound(x)) return;
    const { kind, type, among, filters } = x as Partial<Extract<Operand, { kind: 'thing' }>>;
    if (kind === 'thing' && isQueried(type) && !among) {
      const places = filters?.filter(saysPlace) ?? [];
      const byName = places.some((f) => f.object.kind === 'it');
      named ||= byName;
      asked ||= byName || !places.length;
    }
    Object.values(x).forEach(walk);
  };
  walk(tree);
  if (!asked) return undefined;
  const value = gave?.thing ? await gave.thing() : gave?.value;
  if (value === undefined || value === null) {
    if (named) throw gaveNothing(value, gave);
    return undefined;
  }
  return { value };
}

/** Whether a part of what is read is found already: a value that is worked out, elements, or a thing that is kept. */
const isFound = (x: { kind?: string; filled?: unknown }): boolean =>
  !!x.filled || x.kind === 'fixed' || !(Array.isArray(x) || isPlain(x));
/** Whether what is said of a thing is what it is in (`in {{orders}}`). */
const saysPlace = (f: Filter): f is Extract<Filter, { kind: 'couple' }> =>
  f.kind === 'couple' && (f.word === 'in' || f.word === 'of');

/**
 * Asked again while a thing it reads is not there yet, or not all of it, and there is time; where the phrase
 * `acts`, also while the `it` it looks in is away, as `click it` waits for one.
 */
async function whileComing<T>(live: boolean, end: number, look: () => Promise<T>, acts = false): Promise<T> {
  for (;;)
    try {
      return await look();
    } catch (e) {
      const { code } = e as PbError;
      const comes = code === 'E_NOT_FOUND' || (acts && code === 'E_STALE_REF');
      if (!live || !comes || Date.now() >= end) throw e;
      await pause();
    }
}

/** What is found in a text, or made of a value, as it stands. */
async function madeHere(q: Extract<Operand, { kind: 'found' | 'sum' }>, p: LexPlace) {
  const got = (await p.ev.targets(q)).items;
  // A plural names several, and any other noun one, unless it says how many.
  const least = q.kind === 'found' && (q.quant || q.count) ? 0 : isPlural(q) ? 2 : 1;
  if (got.length >= least) return got;
  const what = q.kind === 'found' ? foundName(q) : 'nothing';
  throw new PbError(
    'E_NOT_FOUND',
    got.length ? `several of ${what} are named, and ${got.length} was found` : `no ${what} was found`,
    {
      possibleCause: got.length
        ? `this may be because only one is there ("every ${what}" and "any ${what}" take one too)`
        : 'this may be because the text it is looked for in holds none, or holds it written another way',
    },
  );
}

/** Why nothing there is as described, as far as the description tells. */
const whyNone = (q: Operand | undefined): string =>
  q && toldByIt(q) ? IT_NOT_SO : ((q && inAllAtOnce(q)) ?? 'nothing there matches the description yet');

/** Nothing a phrase names is there. */
function nothingFound(a: StepAction, what = 'nothing was found', cause = whyNone(a.lex?.query)): PbError {
  return new PbError('E_NOT_FOUND', `${said(a)}: ${what}`, { possibleCause: `this may be because ${cause}` });
}

/** Why nothing is as described, where what the description is held against is not there. */
const lostCause = (lostIn: string | undefined): string | undefined => lostIn && `${lostIn} is not there`;

const IT_NOT_SO =
  '`it` is what the step before found, and what the line says of it does not hold (what stands after `it` narrows it)';

/**
 * The members of what the evaluator reads, waited for as an action waits for its thing: until there are as
 * many as it says (`2 Buttons`), and one of `every`. What stands in data is there or not.
 */
async function waitedTargets(
  q: Operand,
  ev: Evaluator<PageNode | DataNode>,
  end: number,
  acts = false,
): ReturnType<Evaluator<PageNode | DataNode>['targets']> {
  const live = q.kind !== 'thing' || !isDataType(q.type);
  for (;;) {
    const t = await whileComing(live, end, () => ev.targets(q, undefined, false, acts), acts);
    if (t.items.length || t.noAction || Date.now() >= end) return t;
    await pause();
  }
}

/** The elements among what was found; a value is none to act on, or to look in. */
const elementsOf = (a: StepAction, items: Awaited<ReturnType<typeof waitedTargets>>['items']): PageNode[] =>
  items.map((x) => {
    if (!('node' in x) || x.node instanceof DataNode) {
      const holds = valueShort(forUse('node' in x ? (x.node as DataNode).value : x.value) ?? '');
      throw new PbError('E_INPUT', `${said(a)}: a value (${holds}) is nothing on the page`, {
        possibleCause:
          'this may be because a thing is meant: a line that saves one (save the "…" Row as "row") keeps it under its name',
      });
    }
    return x.node as PageNode;
  });

/** The elements a context's own thing finds, where only the evaluator reads it; outside of any there is, there may be none. */
export async function lexFound(
  a: StepAction,
  ev: Evaluator<PageNode | DataNode>,
  timeout: number,
): Promise<PageNode[]> {
  const { items, noAction } = await waitedTargets(a.lex!.query!, ev, Date.now() + timeout);
  if (a.not && noAction) return [];
  if (!items.length) throw nothingFound(a, undefined, lostCause(ev.lostIn));
  return elementsOf(a, items);
}

/**
 * A wait for what the evaluator reads: until it shows, as many as the line says (`3 Rows`), all or one of
 * several, or until none does, where the line or its type says so. What was found is `it` after it; a
 * wait that ends as something is gone gives back true.
 */
async function lexWait(a: StepAction, awaited: Operand, p: LexPlace): Promise<true | undefined> {
  await refuseUnsaved(a);
  const q = await thingInSlot(awaited, p);
  const timeout = a.timeout ?? p.kit.timeout;
  const end = Date.now() + timeout;
  const [there, shows]: Claim[] = [{ kind: 'exists' }, { kind: 'state', state: 'visible' }];
  const several = q.kind === 'list' && !q.how;
  const asks = (several ? q.items : [q]).map((o) => {
    const gone = !!a.gone || (o.kind === 'thing' && (o.quant === 'no' || awaitedGone(o.type)));
    return {
      gone,
      of: gone ? ({ ...o, article: undefined, count: undefined, quant: 'no' } as Operand) : o,
      // What is made or found in a text is there; only a thing shows. In full mode one that is there has come,
      // and what is to go is gone, as in any, once no person sees it.
      comes: o.kind === 'found' || o.kind === 'sum' || (p.kit.mode === 'full' && !gone) ? there! : shows!,
    };
  });
  const any = several && q.by === 'or';
  for (;;) {
    const found: PageNode[] = [];
    const late: string[] = [];
    let gone = true;
    let why: unknown;
    for (const [i, x] of asks.entries()) {
      // What a page shows may be no value of the type yet, or two of what is one, while it changes.
      const r = await p.ev.check(x.of, x.comes).catch((e) => {
        why = e;
        if (isNotComparable(e) || e.code === 'E_AMBIGUOUS') return undefined;
        throw e;
      });
      if (!r?.pass) {
        late.push(`${several ? `the ${nth(i + 1)}` : 'it'} ${x.gone ? 'is still there' : 'did not appear'}`);
        continue;
      }
      gone &&= x.gone;
      found.push(...r.held.flatMap((h) => ('node' in h && !(h.node instanceof DataNode) ? [h.node] : [])));
      if (any) break;
    }
    if (any ? late.length < asks.length : !late.length) {
      if (found.length) await p.them(found);
      return gone || undefined;
    }
    if (Date.now() >= end && why) throw why;
    if (Date.now() >= end)
      throw new PbError(
        'E_TIMEOUT',
        `${said(a)}: ${late.join(any ? ' or ' : ' and ')}: timed out after ${timeout} ms`,
      );
    await pause();
  }
}

/**
 * A phrase the evaluator reads, run one way on a page and in an app: a check tallies its members
 * (every, any, no, the empty set), looked at again until it holds or the time is up; a save, a log,
 * a get or a return reads its value; an action finds its members and runs on each, as `it`. `one` is the
 * thing of several a phrase of theirs is on.
 */
export async function lexPhrase(a: StepAction, p: LexPlace, one?: Operand): Promise<unknown> {
  if (a.tense) throw noPast(a);
  const lx = await withGiven(a.lex!, p.kit.gave());
  const end = Date.now() + p.kit.timeout;
  if (lx.check) {
    const r = await lexCheck({ ...a, lex: lx }, p, end).catch((e) => {
      // A value that is not of the type it is compared as fails the check, as its mode word says.
      if (isNotComparable(e)) return { found: [], failed: e as PbError };
      throw e;
    });
    if (r.failed) {
      if (p.kit.failSoftly(a, r.failed)) return false;
      throw r.failed;
    }
    if (r.found.length) await p.them(r.found);
    return true;
  }
  if (readsValue(a)) {
    const { query, by, as } = lx;
    const keeps = a.word === 'save' || a.word === 'insert' || a.word === 'get';
    const nodes: PageNode[] = [];
    const v =
      query?.kind === 'found' && a.word === 'replace'
        ? await whileComing(isLive(query, by), end, () =>
            p.ev.replaced(query, by ? { value: by } : { as: as! }),
          )
        : await lexRead(a, a.lex!.query!, p, keeps ? foundBy(a) : undefined, nodes);
    // What it read is `it` for the phrase after it, as what a plain description finds is.
    if (nodes.length) await p.them(nodes);
    if (a.word === 'save' || a.saveAs !== undefined) {
      if (v === undefined)
        throw nothingFound(
          a,
          'it is not there to save',
          'nothing has set it, or it was cleared (a check with "exists" asks whether it is there)',
        );
      // Kept as the phrase before's value is: the save's own rules (its name, its place, its marks).
      const kept: StepAction = { ...a, word: word('save'), lex: undefined, fromIt: true };
      // Several that are named are put in one by one (`insert ("a" and "b") into {{names}}`).
      const each = a.word === 'insert' && Array.isArray(v) && namesSeveral(query!) ? v : [v];
      for (const one of each)
        await doerOf(kept)!(kept, Object.create(p.kit, { it: { value: () => one } }) as DoKit);
      return v;
    }
    if (a.level !== undefined) {
      const msg = v === undefined ? 'nothing' : textOf(v);
      p.kit.say(a.level, msg);
      if (a.level === 'error') throw new PbError('E_ASSERT', msg);
    }
    return v;
  }
  if (a.word === word('wait for')) return lexWait(a, lx.query!, p);
  // Several things are taken in turn, each as it says itself, on the page as the one before left it.
  if (lx.query!.kind === 'list' && !lx.to && lx.query!.by === 'and' && !lx.query!.how)
    return onEach(a, lx.query!.items, p, (query) => {
      const run = () => lexPhrase({ ...a, lex: { ...lx, query } }, p, query);
      return p.byItself ? p.byItself(run) : run();
    });
  if (lx.to) return lexDrag(a, lx.query!, lx.to, p, end);
  // An action waits for its members to appear, as Playwright's actions do.
  const { items, noAction } = await waitedTargets(lx.query!, p.ev, end, true);
  if (noAction) return void p.idle(noAction);
  const sought = one && describeThing(one);
  if (!items.length)
    throw nothingFound(a, sought && `no ${targetLabel(sought)} was found`, lostCause(p.ev.lostIn));
  const nodes = elementsOf(a, items);
  const on = (n: PageNode) => p.on({ ...a, lex: undefined, target: { it: true } }, n);
  return nodes.length > 1 ? onEachFound(a, nodes, p, on) : onEach(a, nodes, p, on);
}

/** Several of a set found together, each at its turn, as `every` has them: what was done on one may take the next away. */
async function onEachFound(
  a: StepAction,
  nodes: PageNode[],
  p: LexPlace,
  on: (n: PageNode) => Promise<unknown>,
): Promise<unknown> {
  const q = a.lex!.query!;
  const turns = await p.turns(nodes, () => membersNow(q, p.ev));
  const goes = { what: `${said(a)}: element`, any: q.kind === 'thing' && q.quant === 'any' };
  const them = together(p);
  let done = 0;
  let last: unknown;
  for await (const k of turns.order()) {
    await a.turn?.next();
    for (let looked = !k; ; looked = false) {
      // They are looked for where the phrase stands, not by the `it` the one before was.
      them.front();
      const at = await inTurn(turns, k, { ...goes, looked });
      if (!at) break;
      const does = async () => {
        last = await on({ snap: at.snap, node: at.node });
      };
      if (!(await turns.tried(k, does, a))) continue;
      them.turn();
      done++;
      break;
    }
  }
  refuseFewer(said(a), done, p.ev.leastDone(q));
  them.end();
  return last;
}

/**
 * Each member of what is dragged goes to the destination: all are found first, since one that was dragged may
 * change which is the next one named. A quantified destination (`to every Panel`) takes each one in turn (the
 * one quantified slot rule keeps the other side to one element), a plain one is the one it names.
 */
async function lexDrag(a: StepAction, what: Operand, where: Operand, p: LexPlace, end: number) {
  const several = what.kind === 'list' && what.by === 'and' && !what.how;
  const from: (PageNode | undefined)[] = [];
  let idle: 'no' | 'empty' | undefined;
  for (const x of several ? what.items : [what]) {
    // `it` and `them` are gone through as any phrase on them does: one out of sight is waited for, or stops it.
    if (allOfIt(x)) {
      from.push(undefined);
      continue;
    }
    const { items, noAction } = await waitedTargets(x, p.ev, end, true);
    if (!items.length && !noAction) throw nothingFound(a, 'nothing to drag was found');
    idle ??= noAction;
    from.push(...elementsOf(a, items));
  }
  const to = await waitedTargets(where, p.ev, end, true);
  const none = from.length ? to.noAction : (idle ?? to.noAction);
  if (none) return void p.idle(none);
  if (!to.items.length) throw nothingFound(a, 'no destination was found');
  const ends = elementsOf(a, to.items);
  await onEach(a, from, p, async (s) => {
    for (const d of ends) await p.drag(a, s, d);
  });
  return undefined;
}

/** The elements a loop goes through. */
export interface LoopNodes {
  nodes: PageNode[];
  /** Each by a reference of its own, where they are kept ones. */
  named?: Value[];
  /** Of `them`, which were waited for: how many have left. */
  gone?: number;
}

/** What a loop over a reference goes through: the element it names, else the items of what is stored there. */
async function namedMembers(
  q: Value,
  ev: Evaluator<PageNode | DataNode>,
): Promise<{ values: unknown[] } | LoopNodes> {
  const all = q.quote === 'template' && !q.vtype && !q.filled ? savedEach(q.text) : undefined;
  if (all) return listMembers(q.text, all, ev);
  const nodes = (await ev.kept(q)) as PageNode[] | undefined;
  if (nodes) return { nodes, named: nodes.map(() => q) };
  return listMembers(q.text, storedItems(`{{${q.text}}}`) ?? [], ev);
}

/** What a loop over the items of a list goes through (`name`: the list's): each element, held as itself, where they are kept ones; else each as it is. */
async function listMembers(
  name: string,
  values: unknown[],
  ev: Evaluator<PageNode | DataNode>,
): Promise<{ values: unknown[] } | LoopNodes> {
  if (!values.length || !values.every((v) => v instanceof NamedElement)) return { values };
  const out = { nodes: [] as PageNode[], named: [] as Value[] };
  const gone: string[] = [];
  const each = values.map(
    (value, k): Value => ({
      kind: 'value',
      quote: 'template',
      text: `${name}[${k}]`,
      filled: { value },
    }),
  );
  const now = (await ev.a.allNamed?.(each)) ?? [];
  for (const [k, one] of each.entries()) {
    const nodes = (now[k]?.nodes ?? []) as PageNode[];
    if (!nodes.length) gone.push(`{{${one.text}}}`);
    out.nodes.push(...nodes);
    out.named.push(...nodes.map(() => one));
  }
  if (gone.length && out.nodes.length)
    recordEvent({ type: 'log', level: 'warn', msg: `repeat: ${gone.join(', ')} gone; skipped` });
  return out;
}

/**
 * The members of a set a loop goes through, as the evaluator reads them for an action: elements,
 * or values: read out of data, found in a text, or read off things (their labels, a Dropdown's options),
 * one by one. A count in the set says how many the loop takes, waited for until `end`; a wrapping word
 * (every, any, no) is the loop's own word, and the loop handles it. `them` are what `theirs` gives, as a
 * phrase on them has them. `live`: what they are read off may still come. With no `end`, those that are there
 * now, however few.
 */
export async function lexMembers(
  q: Operand,
  ev: Evaluator<PageNode | DataNode>,
  end?: number,
  theirs?: () => Promise<LoopNodes>,
): Promise<{ values: unknown[]; live?: boolean } | LoopNodes | undefined> {
  if (theirs && allOfIt(q)) return theirs();
  if (q.kind === 'found') {
    const look = () => ev.targets({ ...q, quant: q.quant && 'any' });
    const { items } = await whileComing(isLive(q), end ?? 0, look);
    return { values: items.map((x) => ('value' in x ? x.value : undefined)), live: isLive(q) };
  }
  if (isValue(q) && (q.kind !== 'value' || readsMember(q.via?.[0] ?? q.vtype))) {
    const values = await ev.readOff(q).catch((e) => {
      if (isNotThere(e)) return [];
      throw e;
    });
    // What a thing does not have is none to go through.
    return { values: values.filter((v) => v !== undefined && v !== null), live: isLive(q) };
  }
  if (q.kind === 'value') return namedMembers(q, ev);
  if (q.kind !== 'thing' && q.kind !== 'it') return undefined;
  const all = q.kind === 'it' ? q : { ...q, quant: undefined };
  const many = all.kind === 'thing' && end !== undefined && (all.count || rangeOf(all));
  const found = many
    ? (await waitedTargets(all, ev, end)).items
    : await ev.set(all.kind === 'thing' ? { ...all, count: undefined } : all);
  // Data that finds nothing is no elements either.
  const isData = all.kind === 'thing' && isDataType(all.type);
  if (isData || found.some((x) => 'node' in x && x.node instanceof DataNode)) {
    const values = found.map((x) => ('node' in x ? (x.node as DataNode).value : x.value));
    const [name] = (all.kind === 'thing' ? all.filters : []).flatMap((f) =>
      f.kind === 'couple' && f.object.kind === 'value' ? [f.object.text] : [],
    );
    return listMembers(name ?? '', values, ev);
  }
  return {
    nodes: found.flatMap((x) => ('node' in x && !(x.node instanceof DataNode) ? [x.node as PageNode] : [])),
  };
}

/** The elements a set's words name now, with no wait: none of `them`, nor of those a name keeps, which no words name. */
export async function membersNow(q: Operand, ev: Evaluator<PageNode | DataNode>): Promise<PageNode[]> {
  const all = q.kind === 'thing' && !allOfIt(q) && (await lexMembers(q, ev));
  return all && 'nodes' in all ? all.nodes : [];
}
