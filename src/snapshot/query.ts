// Queries on the canonical tree: CSS, XPath, role, text, refs, and element descriptions.
import {
  atPlace,
  type Category,
  categoryQuery,
  categoryWord,
  type Description,
  thingLabel,
  customCategory,
  getCategory,
  namedApart,
  roleNamedApart,
  hasProjectCategory,
  isStateTold,
  nests,
  ownRule,
  thingReader,
  stateRow,
  stateByVariant,
  stateShows,
  seeksUnseen,
  typesTelling,
  typesWithMember,
  typeTags,
  memberShows,
  memberVariants,
  wordsFit,
} from '../element-types/index.ts';
import type { MemberDef } from '../lexicon/index.ts';
import { betweenWords, keptShort, nearBy, PbError, withArticle } from '../registry/index.ts';
import { NAME_LENGTH, VALUE_LENGTH } from './clickable.ts';
import { contentText, INTERACTIVE, NAME_FROM_CONTENT, norm, shut } from './roles.ts';
import { HOOD_NAME, hoodName } from './hoodname.ts';
import { ATTR, type Box, type Level, type RevealAction, type SNode } from './model.ts';
import type { Snapshot } from './snapshot.ts';
import { isItsWords, isListOf, opensOf } from './belongs.ts';
import { inPieces, type Line, linesOn } from './lines.ts';
import { nearestFirst, placedBy } from './places.ts';
import { markedBy, type Pins, platformsOf } from './platforms.ts';
import { asRead, hasWords, NAME_NOISE, NAME_PREFIXES, wordsFirst, wordsQueryFor } from './wordsfirst.ts';
import { snapshotWordsEnv } from './wordsenv.ts';
import { behind, fieldWords, labelReadings, readings, readWithDrawn, showsDots, showsNow } from './shown.ts';
import { styleWords, textsOn, wordsOn } from './stylewords.ts';
import { beginningOf } from './written.ts';
import { cssIs, cssRead } from './framecss.ts';
import { snapshotBackend, XPATH3_RE } from './select.ts';
import { noElementIn } from './tagnames.ts';
import { isBody } from './written.ts';
import {
  formatQuery,
  looksLikeQuery,
  type Node,
  operandKind,
  select,
  tokenize as tokenizeQuery,
} from '../select/index.ts';

/** A query: its text, or a tree whose operands may hold a description the grammar read. */
export type Query = string | Node;

/** A thing the grammar read, as a query of one operand: the snapshot reads the description itself. */
export const thingQuery = (d: Description): Node => ({ op: 'operand', src: thingLabel(d), thing: d });

/** What a message says of a query: its words, the name it looks for (alone: with no place or state), and the query without the name. */
function aboutQuery(q: Query): {
  said: string;
  name?: string;
  type?: string;
  alone?: boolean;
  typeOnly?: Query;
} {
  if (typeof q !== 'string') {
    const d = q.op === 'operand' ? (q.thing as Description | undefined) : undefined;
    if (d?.text === undefined) return { said: formatQuery(q) };
    return {
      said: formatQuery(q),
      name: d.text,
      ...(d.category ? { type: d.category } : {}),
      alone: !d.context.length && !d.states.length,
      typeOnly: thingQuery({ ...d, text: undefined, match: undefined }),
    };
  }
  const name = /"([^"]+)"/.exec(q)?.[1];
  const typeOnly = q
    .replace(/"[^"]*"/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { said: q, ...(name ? { name } : {}), ...(typeOnly && typeOnly !== q.trim() ? { typeOnly } : {}) };
}

/**
 * What a look sees: what a person does, everything (`full`), or (`fallback`) each thing the query names as a
 * person sees it, and everything only of one they see nothing of.
 */
export type LookMode = 'human' | 'full' | 'fallback';

/** The elements a look goes over. */
export const inLook = (snap: Snapshot, mode: LookMode): SNode[] =>
  snap.inView(mode === 'human' ? 'human' : 'full');

interface QueryOptions {
  mode?: LookMode;
  /** Only nodes at this level. */
  level?: Level;
}

interface Match {
  ref: string;
  role: string;
  name: string;
  level: Level;
  reveal?: RevealAction[];
  box?: Box;
}

export function toMatch(n: SNode): Match {
  const m: Match = { ref: n.ref, role: n.role, name: n.name, level: n.level };
  if (n.reveal) m.reveal = n.reveal;
  if (n.box) m.box = n.box;
  return m;
}

const _lc = (s: string) => s.toLowerCase();
const normText = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Whether a comparing word looks through a thing's words with no part named (`containing "x"`), and none in front of its type calls it so. */
const looksThrough = (d: Description): boolean => d.text !== undefined && !d.exact && !d.byName;

/**
 * What a node is called and says, that a comparing word is asked of: its name, label, text and value, and what a
 * list drawn by the page says while nothing is chosen. `held`: of one whose type holds a value of its own that
 * value alone, since only the words in front of such a type read what it is called. Its text is read with what
 * styles draw beside it, too, as a check reads it (`42 kg`).
 */
function fieldsOf(n: SNode, snap?: Snapshot, held = false): string[] {
  const value = snap?.writtenValue(n) ?? n.value ?? '';
  const drawn = value || !snap ? undefined : readWithDrawn(snap, n.el);
  const texts = drawn ? [n.text, drawn] : [n.text];
  if (held) return value ? [value] : texts;
  return [n.name, n.label?.text ?? '', ...texts, value, n.list?.prompt ?? ''];
}

/** A node's name, label, text or value against the text, by the description's comparing word and adverb. */
const nodeTextMatches = (n: SNode, d: Description, snap?: Snapshot, held = false): boolean =>
  fieldsOf(n, snap, held).some(wordsFit(d)) || (!held && !!snap && readSo(snap, n, d));

/**
 * Whether what a person reads as an element's label, or on a control that its own words call, however a step writes
 * it, is the words of a description: without those in it that nobody sees (`Mail 4`, less its `unread messages`).
 */
const readSo = (snap: Snapshot, n: SNode, d: Description): boolean => readOn(snap, n).some(wordsFit(d));
const readOn = (snap: Snapshot, n: SNode): string[] => [
  ...labelReadings(snap, n),
  ...(n.el.firstElementChild && INTERACTIVE.has(n.role) && NAME_FROM_CONTENT.has(n.role)
    ? readings(snap, n.el)
    : []),
];

/**
 * Each way an element is called or read, for what looks through its words with no type that finds it by them: the
 * innermost of several (an Element), one found before (`it`), and what is asked of them is no text (a number in
 * them). They are the words the finder goes by, less what nobody sees there. With no type, whether it holds a
 * value of its own is told by its role.
 */
export function waysCalled(snap: Snapshot, n: SNode, type?: string): string[] {
  const cat = type === undefined ? undefined : getCategory(type);
  const held = type === undefined ? roleNamedApart(n.role) : namedApart(cat);
  if (held) return fieldsOf(n, snap, true);
  const all = [...new Set([...fieldsOf(n, snap), ...readOn(snap, n)])];
  if (n.level === 'hidden') return all;
  const called = { exact: false, states: [], context: [] };
  return all.filter((text) => !text || shownOk(snap, n, { ...called, text }, cat));
}
/**
 * Whether a node shows a state: what a type, a profile or the project says of it here (`own`, a
 * selector or a query), else the state's snapshot rule in the state table. `not <state>` holds
 * where the state does not. Undefined: nothing tells it of this element, so neither holds.
 */
export function stateOk(n: SNode, s: string, own: string | undefined, snap: Snapshot): boolean | undefined {
  if (s.startsWith('not ')) {
    const is = stateOk(n, s.slice(4), own, snap);
    return is === undefined ? undefined : !is;
  }
  // Another state's shipped way, by name.
  if (own?.startsWith('builtin:')) return stateOk(n, own.slice('builtin:'.length), undefined, snap);
  if (own) return matchesWay(n, own, snap);
  // "pickable" is no state word: a type's slot may name it (an option a person could pick now).
  if (s === 'pickable') return pickable(snap, n);
  const row = stateRow(s);
  if (row?.holds && snap.untoldValue(n) === 'secret') return undefined;
  return row?.snapshot?.(n);
}

/**
 * The selector a state's way is, in CSS; undefined where it is a query, or a thing in words. Who writes
 * one says no kind, so the query language and the grammar are asked first: the page's markup takes
 * `role=button` and `Button` for selectors too, of elements there are none of. So does it words with a
 * slip in them (`the disabld Button`), which are refused by what the grammar says of them.
 */
export function selectorOf(way: string, read?: (text: string) => Description): string | undefined {
  if (looksLikeQuery(way)) return undefined;
  try {
    (read ?? thingReader())(way);
    return undefined;
  } catch (e) {
    const none = noElementIn(way);
    if (none === undefined) return way;
    throw new PbError(
      'E_INPUT',
      `cannot read "${way}": as a thing, ${(e as Error).message}; as a CSS selector, no element is called "${none}" (css=… where a page has one)`,
    );
  }
}

/** What each way a state is told by comes to in a snapshot: a selector of its markup, or what a query finds. */
const waysRead = new WeakMap<Snapshot, Map<string, string | Set<SNode>>>();

/** Whether a node is what a state's way finds: a CSS selector on the canonical markup, or a query. */
function matchesWay(n: SNode, way: string, snap: Snapshot): boolean {
  const by = waysRead.get(snap) ?? new Map<string, string | Set<SNode>>();
  waysRead.set(snap, by);
  let read = by.get(way);
  if (read === undefined) {
    const css = selectorOf(way);
    // What a query gives is asked of the whole snapshot once.
    read =
      css === undefined
        ? new Set(select(snapshotBackend(snap, { mode: 'full' }), way).nodes as SNode[])
        : askable(css, way);
    by.set(way, read);
  }
  return typeof read === 'string' ? cssIs(n.el, read) : read.has(n);
}

/** A state's way that is no query, once it is read as a selector. */
function askable(css: string, way: string): string {
  try {
    cssRead(css);
  } catch (e) {
    const [, why] = /^bad CSS selector: ([\s\S]*)/.exec((e as Error).message) ?? [];
    if (!why) throw e;
    throw new PbError('E_INPUT', `cannot read "${way}": it is no CSS selector (${why}), and no query`);
  }
  return css;
}

/**
 * An option a person could pick now, as the page's engine reads it: not disabled, and shown, or in
 * a dropdown that is shown and enabled, or in a list that a shown and enabled field opens.
 */
function pickable(snap: Snapshot, n: SNode): boolean {
  const open = (x: SNode | undefined) => !!x && x.level === 'visible' && !x.states.includes('disabled');
  if (n.states.includes('disabled')) return false;
  if (n.level === 'visible') return true;
  const of = (el: Element | null) => (el ? snap.byEl.get(el) : undefined);
  const sel = n.el.closest('select');
  if (sel) return open(of(sel));
  const list = n.el.closest('[role="listbox"], datalist');
  if (!list) return false;
  const id = list.getAttribute('id');
  const owners = id
    ? [...snap.doc.querySelectorAll('[aria-controls], [aria-owns], input[list]')].filter((o) =>
        (o.getAttribute('aria-controls') || o.getAttribute('aria-owns') || o.getAttribute('list') || '')
          .split(/\s+/)
          .includes(id),
      )
    : [];
  const box = list.parentElement?.closest('[role="combobox"]');
  if (box) owners.push(box);
  return owners.some((o) => open(of(o)));
}

/**
 * How each state shows for a type in this snapshot, when something nearer than its shipped row
 * says: by the variant an element matches first, as the page's engine reads it, else by the type.
 * Where no type is said (`it`, a kept element), by a type the element is that says it its own way, a
 * project's before one shipped; and by one that tells it where the type said does not. Undefined: the
 * shipped row (`stateOk` without a way).
 */
export function stateWay(
  snap: Snapshot,
  type: string | undefined,
): (state: string, n: SNode) => string | undefined {
  const byVariant = new Map<string, ReturnType<typeof stateByVariant>>();
  let finds: Set<SNode>[] | undefined;
  return (state, n) => {
    const st = state.replace(/^not /, '');
    let ways = byVariant.get(st);
    if (!ways) byVariant.set(st, (ways = stateByVariant(st, type)));
    if (ways.own.size) {
      const vs = ways.variants;
      finds ??= vs.map(
        (v) => new Set(select(snapshotBackend(snap, { mode: 'full' }), v.find).nodes as SNode[]),
      );
      const k = finds.findIndex((f) => f.has(n));
      if (k >= 0 && ways.own.has(vs[k].name)) return stateShows(st, type, vs[k].name)?.value;
    }
    const asOwn = (): string | undefined => {
      for (const own of typesTelling(st).reverse()) {
        const way = own !== type && isOfType(snap, n, own) ? stateWay(snap, own)(state, n) : undefined;
        if (way !== undefined) return way;
      }
      return undefined;
    };
    const way = (type === undefined ? asOwn() : undefined) ?? stateShows(st, type)?.value;
    return way !== undefined || type === undefined || stateRow(st)?.snapshot ? way : asOwn();
  };
}

/**
 * How a member of an element is read, nearest first: as the variant it matches says it, its type, a type
 * that is a kind of; where no type is said, as a type it is that has such a member says.
 */
export function memberWay(
  snap: Snapshot,
  type: string | undefined,
): (member: string, n: SNode) => MemberDef | undefined {
  const variants = memberVariants(type);
  let finds: Set<SNode>[] | undefined;
  return (member, n) => {
    if (variants.length) {
      finds ??= variants.map(
        (v) => new Set(select(snapshotBackend(snap, { mode: 'full' }), v.find).nodes as SNode[]),
      );
      const k = finds.findIndex((f) => f.has(n));
      const own = k >= 0 ? memberShows(member, type, variants[k].name) : undefined;
      if (own) return own.def;
    }
    const def = memberShows(member, type)?.def;
    if (def) return def;
    for (const own of typesWithMember(member))
      if (own !== type && isOfType(snap, n, own)) return memberWay(snap, own)(member, n);
    return undefined;
  };
}

/**
 * Whether an element is one of a type, whatever it was found by. Of a type whose innermost is meant (a Text),
 * one is when nothing in it says all that it says.
 */
export function isOfType(snap: Snapshot, n: SNode, type: string): boolean {
  const said = nests(getCategory(type)) && n.text;
  const all = thingQuery({
    category: type,
    exact: true,
    states: [],
    context: [],
    every: true,
    ...(said ? { so: (x) => (x as SNode).text === said } : {}),
  });
  return query(snap, all, { mode: 'full' }).some((m) => m.ref === n.ref);
}

/** How names are read from attributes where a step finds: the prefixes and noise words dropped, the attributes that hold names, whether icon pictures name, and the built-in profiles pinned on or off. */
interface NameLists {
  clean: { prefixes: string[]; noise: string[]; pattern?: string };
  attrs: string[];
  pictures: boolean;
  pins?: Pins;
}

/** The name lists in force: the shipped ones, unless the runner says (its settings and profiles). */
let namesNow = (): NameLists => ({
  clean: { prefixes: NAME_PREFIXES, noise: NAME_NOISE },
  attrs: [],
  pictures: false,
});

/** The runner's name lists, read when a description is matched. */
export function useNameLists(f: () => NameLists): void {
  namesNow = f;
}

/** An icon with no name, drawn as like one meaning as another: neither is guessed. */
const couldBeEither = (n: SNode, means: string[]): PbError =>
  new PbError(
    'E_AMBIGUOUS',
    `the icon of ${n.ref} could be either ${means.map((m) => `"${m}"`).join(' or ')}: its drawing is as like one as the other, and nothing names it`,
    {
      possibleCause:
        'this may be because the page draws the icon with no name of its own (a title, a label, a class); where it stands names it (the 2nd Button, the Button in the "..." Row)',
    },
  );

/** That nothing tells whether a long value a stored page keeps the beginning of says some words. */
const saysMore = (n: SNode, words: string): PbError =>
  new PbError(
    'E_UNSUPPORTED',
    `cannot tell whether what stands in ${n.ref} says ${JSON.stringify(betweenWords(words, NAME_LENGTH))}: the page as it was stored keeps the first ${beginningOf(n.value!).length} of its ${n.valueLength} letters`,
  );

/**
 * Whether a long value may say the words a line looks for past the beginning a stored page keeps of it, which says
 * them not. How it starts is told by that, but of words that go on as it does.
 */
const mayGoOn = (snap: Snapshot, n: SNode, d: Description): boolean =>
  looksThrough(d) &&
  snap.untoldValue(n) === 'cut' &&
  (!!d.pattern ||
    d.match !== 'starts with' ||
    !beginningOf(n.value!) ||
    wordsFit({ ...d, text: n.value })(d.text));

/** What a person reads on a line. */
const wordsOnLine = (snap: Snapshot, { label, holds }: Line): string =>
  snap.nodes
    .filter((n) => n.level !== 'hidden' && (n === label || holds(n)))
    .flatMap((n) => textsOn(n.el))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
/** The same, as a message says it. */
const lineSaid = (snap: Snapshot, line: Line): string =>
  JSON.stringify(keptShort(wordsOnLine(snap, line), NAME_LENGTH));
const eitherLine = (snap: Snapshot, row: Description, lines: Line[]): PbError =>
  new PbError(
    'E_AMBIGUOUS',
    `${thingLabel(row)} could be any of ${lines.length} lines, and the page marks none of them as a row`,
    {
      possibleCause:
        'this may be because the page says the words in more places than its list: the place the row is in tells it (the Row containing "…" in the "…" Section), or which of them it is (the 2nd Row containing "…")',
      candidates: lines.slice(0, 8).map((l) => lineSaid(snap, l)),
    },
  );

/** Every element round one of these. */
function roundThese(list: SNode[]): Set<Element> {
  const holds = new Set<Element>();
  for (const n of list)
    for (let e = n.el.parentElement; e && !holds.has(e); e = e.parentElement) holds.add(e);
  return holds;
}

/** Keep only the innermost of nested matches (text found in a cell and its row), but for those that are each a thing of their `own`. */
function innermost(list: SNode[], own: (n: SNode) => boolean = () => false): SNode[] {
  const holds = roundThese(list);
  return list.filter((n) => own(n) || !holds.has(n.el));
}

/**
 * The innermost that say something: one that shows its words is not passed over for one in it that does not,
 * and what a list shut shows as chosen is said by the list, not once more by the option in it.
 */
function innermostSaying(list: SNode[], own: (n: SNode) => boolean): SNode[] {
  const [any, shown] = [roundThese(list), roundThese(list.filter(showsNow))];
  const saying = list.filter((n) => own(n) || !(showsNow(n) ? shown : any).has(n.el));
  const lists = new Set(saying.filter((n) => n.tag === 'select').map((n) => n.el));
  return saying.filter((n) => n.tag !== 'option' || showsNow(n) || !lists.has(n.el.closest('select')!));
}

/** Roles named by a heading or label near them, not by ink of their own (human-mode names). */
const CONTAINERS = new Set([
  'table',
  'grid',
  'treegrid',
  'list',
  'listbox',
  'region',
  'main',
  'navigation',
  'banner',
  'contentinfo',
  'complementary',
  'form',
  'search',
  'dialog',
  'alertdialog',
  'group',
  'tablist',
  'menu',
  'menubar',
  'tree',
  'toolbar',
  'article',
  'document',
  'radiogroup',
  'tabpanel',
  'figure',
  'section',
]);

/** Whether words stand right in an element, in no other it holds. */
const saysItself = (el: Element): boolean =>
  [...el.childNodes].some((c) => c.nodeType === 3 && !!(c as Text).data.trim());

/** Whether a person reads words right in an element, in no other it holds: its own, or what its style draws there. */
const saysRight = (el: Element): boolean => {
  const { before, after } = styleWords(el);
  return !shut(el) && [before, ...textsOn(el), after].some((words) => !!words.trim());
};

/** What an element says by its own words: its text, its label, its name. */
const ownWords = (n: SNode): string[] => [n.text, n.label?.text ?? '', n.name];

/** Whether an element not shown yet is called what a description says by its own words. */
function reachableNamed(n: SNode, d: Description): boolean {
  return ownWords(n).some(wordsFit(d));
}

/**
 * Each way a step may write what a person reads in an element, which a Text is called by: its words with
 * those its styles draw and without, what a field holds, what a drop-down the page draws shows as chosen
 * or says while nothing is, the name the project gives it. One not shown yet says its own. What names it from
 * elsewhere, as its label does, is read there and not in it.
 */
export function wordsIn(snap: Snapshot, n: SNode): string[] {
  if (snap.file.kind !== 'browser') return ownWords(n);
  const field = fieldWords(n) ?? '';
  if (n.level === 'hidden' || behind(n)) return [n.text, field];
  const shown = n.el.getAttribute('data-pb-shown');
  // Of a control, what its words show, a part of them too: `7 new`, drawn after a button's own.
  const inked = shown?.replace(/\s+/g, ' ');
  const own = readings(snap, n.el);
  const letters = (s: string) => s.replace(/\s+/g, '');
  const said = [...own, field].map(letters);
  return [
    ...own.filter((f) => inked === undefined || inked.includes(f)),
    ...(shown === null ? [] : [shown, ...shown.split(' | ')]).filter((p) =>
      said.some((f) => f.includes(letters(p))),
    ),
    showsDots(n) ? '' : (snap.writtenValue(n) ?? n.value ?? ''),
    ...(n.list ? [n.list.chosen, n.list.prompt ?? ''] : []),
    ...(n.from?.name === 'override' ? [n.name] : []),
  ];
}

/**
 * Whether what calls an element is words in it that nobody reads (faded out, in no colour: a heading or a row
 * while it loads). A name the page gives it, and a picture's, are no words in it; and of a whole name whose
 * first words show, what is out of sight goes with them (`Cart (3 items)`, its count for a screen reader).
 */
function calledUnseen(snap: Snapshot, n: SNode, d: Description): boolean {
  if (snap.file.kind !== 'browser') return false;
  // So it is with a prompt that is faded out or in no colour.
  if (n.el.getAttribute(ATTR.words) === '') return n.name === norm(n.el.getAttribute('placeholder'));
  if (!NAME_FROM_CONTENT.has(n.role)) return false;
  const read = readings(snap, n.el);
  if (read.some(wordsFit(d))) return false;
  if (d.exact && read.some(Boolean)) return false;
  const given = '[aria-label], [aria-labelledby], [alt], title';
  if (n.el.matches(given) || n.el.querySelector(given)) return false;
  return [n.el, ...n.el.querySelectorAll('*')].some(
    (e) =>
      (e.hasAttribute(ATTR.inkless) || snap.byEl.get(e)?.level === 'hidden') &&
      [...e.childNodes].some((c) => c.nodeType === 3 && (c as Text).data.trim()),
  );
}

/**
 * Human mode names only what a person sees: a control captured with
 * the words it shows (data-pb-shown) matches only those; a name the project wrote (an override) and
 * element types that allow hidden names keep the rest. A type found by its text alone (a Text) is
 * named on a page by the words read in it, never by a name the page gives it. Captures without the
 * fact (desktop trees) are unchanged.
 */
function shownOk(snap: Snapshot, n: SNode, d: Description, cat: Category | undefined): boolean {
  const byText = !!cat?.textOnly && snap.file.kind === 'browser';
  if (cat?.hiddenNames || d.text === undefined || n.from?.name === 'override') return true;
  if (byText) return wordsIn(snap, n).some(wordsFit(d));
  if (CONTAINERS.has(n.role)) return true;
  // Not shown yet, but a person can bring it into view (a hover, a tab): named by the words it
  // shows then, its own.
  if (behind(n)) return reachableNamed(n, d);
  if (readSo(snap, n, d)) return true;
  // What stands in a field is seen there, and is no name of it.
  if (looksThrough(d) && wordsFit(d)(fieldWords(n, snap.writtenValue(n)) ?? '')) return true;
  const shown = n.el.getAttribute('data-pb-shown');
  // What a drop-down the page draws shows as chosen, or says while nothing is.
  if (n.list && [n.list.chosen, n.list.prompt ?? ''].some(wordsFit(d))) return true;
  if (shown === null) {
    // Called by its label: by what a person reads there.
    const label =
      snap.file.kind === 'browser' && n.label && n.label.ref !== n.ref
        ? snap.byRef.get(n.label.ref)
        : undefined;
    const called = wordsFit(d);
    if (label && n.name === n.label!.text && called(n.name) && !readings(snap, label.el).some(called))
      return false;
    // Named by its text alone: only the words a person can read in it count, never words held by
    // a part of it no one can see (too small, transparent, clipped).
    if ([n.name, n.label?.text ?? ''].some(wordsFit(d))) return !calledUnseen(snap, n, d);
    return !wordsFit(d)(n.text) || readings(snap, n.el).some(wordsFit(d));
  }
  return shown.split(' | ').concat(shown).some(wordsFit(d));
}

/**
 * All that the number of a thing counts (`the 3rd "Go" Button`, `a Row in the 2nd Group`); undefined where it says
 * none. A look that falls back asks for them: of fewer than the number a person sees some, so one they do not
 * see is no 3rd of the two they do.
 */
function uncounted(d: Description): Description | undefined {
  const context = d.context.filter((c) => c.target.group === undefined);
  if (d.ordinal === undefined && context.length === d.context.length) return undefined;
  return { ...d, ordinal: undefined, plural: true, context };
}

/** The same of what a query names. */
function countless(q: Query): Query | undefined {
  if (typeof q === 'string') return undefined;
  if (q.op === 'within') {
    const inner = countless(q.inner) as typeof q | undefined;
    return inner && { ...q, inner };
  }
  const all = q.op === 'operand' && q.thing !== undefined && uncounted(q.thing as Description);
  return all ? thingQuery(all) : undefined;
}

/**
 * What a description matches in a pool. What it is placed by (`in the 2nd Row`, `below the "Total" Text`)
 * is looked for in the place the description is (`place`: a context, the Main Area), so that its order counts
 * there, and where that holds none, among all (`ctxPool`).
 */
export function matchDescription(
  snap: Snapshot,
  d: Description,
  pool: SNode[],
  ctxPool: SNode[] = pool,
  mode: LookMode = 'full',
  line?: Line['holds'],
  place?: SNode[],
): SNode[] {
  const human = mode === 'human';
  if (d.held) {
    const there = new Set(d.held.in(snap));
    return pool.filter((n) => there.has(n));
  }
  if (d.group !== undefined)
    throw new PbError('E_INPUT', 'a group is never found by itself: say what is in it', {
      possibleCause:
        'this may be because a group is only a context for what is in it (every Row in the 2nd Group)',
    });
  if (d.item) {
    // The item of a match: its highest wrapper holding no other match.
    const all = matchDescription(
      snap,
      { ...d, item: undefined, ordinal: undefined },
      pool,
      ctxPool,
      mode,
      undefined,
      place,
    );
    const picked = matchDescription(snap, { ...d, item: undefined }, pool, ctxPool, mode, undefined, place);
    return picked.map((n) => {
      let top = n.el;
      for (
        let a = n.el.parentElement;
        a && a.tagName !== 'BODY' && a.tagName !== 'HTML';
        a = a.parentElement
      ) {
        if (all.some((x) => x !== n && a.contains(x.el))) break;
        top = a;
      }
      for (let e: Element | null = top; e; e = e.parentElement) {
        const hit = snap.byEl.get(e);
        if (hit) return hit;
      }
      return n;
    });
  }
  // A row it is in, on a page that marks no row of those words: a line of the page that says them. A row with
  // markup is named by its label cell (on a clue) or its whole text, never guessed.
  const rowCtx = line ? undefined : inRowByWords(d);
  const all = rowCtx && rowLines(snap, rowCtx.target, ctxPool, mode, linesIn(d, place));
  if (rowCtx && all) {
    const row = rowCtx.target;
    const rest = { ...d, context: d.context.filter((x) => x !== rowCtx) };
    const lines = all.filter((l) => l.told);
    placesOn(snap).set(
      row,
      lines.flatMap((l) => l.box ?? []),
    );
    if (!lines.length) return [];
    const found = (of: Description, by = (n: SNode) => lines.some((l) => l.holds(n))) =>
      matchDescription(snap, of, pool, ctxPool, mode, by, place);
    if (!row.plural && !row.every) {
      // Two lines say the words, and what is asked for stands in both: which of them is the row, nothing tells.
      const any = { ...rest, ordinal: undefined, plural: true };
      const things = lines.length > 1 || all.length > 1 ? found(any) : [];
      const holding = lines.filter((l) => things.some(l.holds));
      // One by itself is the row only where no other words have one of them close by.
      if (holding.length && row.ordinal === undefined && !holding.some((l) => l.listed)) {
        const others = all.filter((l) => !holding.includes(l));
        const anywhere = others.length ? found(any, () => true) : [];
        holding.push(...others.filter(mayHold(snap, anywhere, row, ctxPool, mode)));
      }
      if (holding.length > 1) throw eitherLine(snap, row, holding);
    }
    return found(rest);
  }
  const names = namesNow();
  // What the built-in profiles this page switches on add: a Main Area, the markup that is a type there.
  const here = d.category ? platformsOf(snap, names.pins) : undefined;
  const main = here?.mainArea && /^main area$/i.test(d.category!) ? here.mainArea.query : undefined;
  // A name no type has goes through Custom * (a custom tag), where the description says so.
  const cat = d.category
    ? (getCategory(d.category) ??
      (main ? { roles: [], query: main } : d.custom ? customCategory(d.category) : undefined))
    : undefined;
  if (d.category && !cat) throw new PbError('E_INPUT', `unknown category "${d.category}"`);
  // Of a state that a profile alone tells, where that is not in force: no thing is so, and none is not so.
  for (const s of d.states) {
    const state = s.replace(/^not /, '');
    if (state === 'pickable' || isStateTold(state)) continue;
    throw new PbError('E_INPUT', `nothing says how \`${state}\` shows here`, {
      possibleCause: `this may be because the profile that says it is not in force here (the thing was named under another), or because the state has no meaning yet (define('state', '${state}', { meaning: { shows: '<selector>' } }))`,
    });
  }
  // A type told by where it sits (a Parent, a Child) is any element: what it is `of` says which.
  const tags = typeTags(d.category);
  const relative = tags.includes('relative');
  // The page itself holds what stands on it, and is what a context starts in; it is no other type PlayBlocks
  // ships (a class on it says what is on the page), but for the words right on it. What a type of the project's
  // own says that it is found by is of that type, the page too.
  const page = relative || tags.includes('context');
  let own: ((n: SNode) => boolean) | undefined;
  const isOwn = (n: SNode): boolean => {
    if (!own) {
      const rule = d.category && ownRule(d.category);
      const found =
        rule && rule !== categoryQuery(cat!)
          ? new Set(select(snapshotBackend(snap, { mode: 'full' }), rule).nodes)
          : undefined;
      own = found ? (x) => found.has(x) : rule ? byItself : () => false;
    }
    return own(n);
  };
  const isPage = (n: SNode) =>
    (n.tag === 'html' ||
      n.tag === 'head' ||
      (isBody(n.el) && !page && !(cat?.textOnly && saysItself(n.el)))) &&
    !isOwn(n);
  // Called by the name of what it is in (a Dropdown Selection by its Dropdown): the words in front
  // name that one, and only what a comparison word reads is its own.
  const holder = d.text !== undefined && (d.exact || d.byName) ? cat?.namedBy : undefined;
  const holders =
    holder === undefined
      ? undefined
      : matchDescription(
          snap,
          {
            category: holder,
            text: d.text,
            exact: d.exact,
            states: [],
            context: [],
            every: true,
            ...(d.byName ? { byName: true } : {}),
            ...(d.match ? { match: d.match } : {}),
            ...(d.pattern ? { pattern: d.pattern } : {}),
            ...(d.front ? { front: true } : {}),
            ...(d.adverb ? { adverb: d.adverb } : {}),
            ...(d.profiles ? { profiles: d.profiles } : {}),
          },
          ctxPool,
          ctxPool,
          mode,
        );
  if (holders) {
    const { text: _t, match: _m, adverb: _a, byName: _b, ...rest } = d;
    d = { ...rest, exact: true };
  }
  const readsHeld = looksThrough(d) && namedApart(cat);
  const fromQuery = cat?.query
    ? new Set(select(snapshotBackend(snap, { mode: 'full' }), cat.query).nodes)
    : undefined;
  const shows = stateWay(snap, d.category);
  /** A state nothing tells of an element describes it neither way. */
  const has = (n: SNode) => (s: string) => stateOk(n, s, shows(s, n), snap) === true;
  /** Whether what it holds may be itself: the words it says are a Text in it, but where it is a Text too. */
  const holdsItself = (target: Description) => isItsWords(target.category) && !isItsWords(d.category);
  // What it has to hold is asked of each before the innermost is taken, found once for all of them.
  const holding = !nests(cat)
    ? []
    : d.context.flatMap(({ rel, target }) => {
        if (rel !== 'contains') return [];
        const held = new Map<Element, number>();
        for (const h of matchDescription(snap, { ...target, ordinal: undefined }, ctxPool))
          for (let e = holdsItself(target) ? h.el : h.el.parentElement; e; e = e.parentElement)
            held.set(e, (held.get(e) ?? 0) + 1);
        return [(n: SNode) => (held.get(n.el) ?? 0) >= Math.max(1, Math.abs(target.ordinal ?? 1))];
      });
  const fits = (n: SNode): boolean =>
    d.states.every(has(n)) && (!d.so || d.so(n)) && holding.every((holds) => holds(n));
  /** Whether an element is of the type by the type's own rule. */
  const byItself = (n: SNode) =>
    (!fromQuery || fromQuery.has(n)) &&
    (!cat?.css || cssIs(n.el, cat.css)) &&
    (!cat?.roles.length || cat.roles.includes(n.role));
  const kind = categoryWord(d.category ?? '')?.own ?? '';
  const platformCss = [here?.marks[kind], here?.boxes[kind]].filter(Boolean).join(', ');
  /** What the platform's markup adds: the elements it says are of the type, and those round one. */
  const marked = platformCss ? markedBy(snap, platformCss) : undefined;
  const round = [here?.boxes[kind], cat?.round].filter(Boolean).join(', ');
  const boxes = round ? markedBy(snap, round) : undefined;
  // A Text is called by each way its words are read: pieces that touch as one word, what styles draw, a prompt.
  const readsSo = (n: SNode): boolean => !!cat?.textOnly && wordsIn(snap, n).some(wordsFit(d));
  /** What may say the words past what a stored page keeps of it. */
  const goOn = new Set<unknown>();
  let list = pool.filter((n) => {
    if (isPage(n)) return false;
    if (!marked?.has(n) && !byItself(n)) return false;
    if (d.text !== undefined && !nodeTextMatches(n, d, snap, readsHeld) && !readsSo(n)) {
      if (mayGoOn(snap, n, d) && fits(n)) goOn.add(n);
      return false;
    }
    // What a field holds is what a person sees in it.
    if ((human || cat?.textOnly) && !readsHeld && !shownOk(snap, n, d, cat)) return false;
    return fits(n);
  });
  // Where the line asks nothing of a Text's words, or an Element's, each with words right in it is one, whatever it
  // holds beside them (a label round its field, `Payment failed` beside a link): passed over, `every Text does not
  // contain "failed"` would hold with those words in sight.
  const anyThing = !cat || kind === 'element';
  const each = (cat?.textOnly || anyThing) && d.text === undefined && !d.so && !holding.length;
  const alone = (n: SNode): boolean => !!marked?.has(n) || (each && saysRight(n.el));
  if (nests(cat) && !relative) list = (cat?.textOnly ? innermostSaying : innermost)(list, alone);
  // Words first: the type's routes from the quoted words join the set, page order (not where the
  // words are compared with what the element holds).
  if (cat && !readsHeld) {
    const { clean } = names;
    const attrs = [...new Set([...names.attrs, ...(here?.nameAttributes ?? [])])];
    // By words a type with a query of its own is told by the set of its elements, any other by its
    // roles or its CSS.
    const css = platformCss && !fromQuery ? [cat.css, platformCss].filter(Boolean).join(', ') : cat.css;
    const wq = wordsQueryFor(d, css ? { ...cat, css } : cat, {
      human,
      clean: { ...clean, prefixes: [...new Set([...clean.prefixes, ...(here?.prefixes ?? [])])] },
      pictures: names.pictures,
      ...(line ? { inLine: true } : {}),
      ...(attrs.length ? { attrs } : {}),
    });
    if (wq) {
      const inPool = new Set(pool);
      const typed = fromQuery && marked ? new Set([...fromQuery, ...marked]) : fromQuery;
      const first = wordsFirst(wq, snapshotWordsEnv(snap, typed));
      const unsure = first.either?.map((x) => ({ n: snap.byEl.get(x.el), means: x.means }));
      for (const { n, means } of unsure ?? []) if (n && inPool.has(n)) throw couldBeEither(n, means);
      const got = first.found
        .map((e) => snap.byEl.get(e))
        .filter(
          (n): n is SNode =>
            !!n &&
            inPool.has(n) &&
            !isPage(n) &&
            // In human mode an element not shown yet is called only by its own words, never by
            // words a route found elsewhere on the page.
            (!human || !behind(n) || d.text === undefined || reachableNamed(n, d)) &&
            fits(n),
        );
      // A type whose own words count only where nothing else names it (a Cell under a column
      // header is called by the header) is found by its routes alone.
      const ownOnlyBare = !!cat.routes?.includes('on it without a header') && !cat.routes.includes('on it');
      // With no words a type is told by its look, but where its own CSS says what it is (an Expander).
      const byLook = !!cat.look && d.text === undefined && !(cat.css && !cat.roles.length);
      const all =
        byLook || cat.columnOnly || (ownOnlyBare && d.text !== undefined)
          ? got
          : [...new Set([...list, ...got])];
      list = all.sort((a, b) => a.order - b.order);
      // Of an icon in a box in a box, each called so by its class, the innermost is the thing.
      if (cat.innermost && d.text !== undefined) list = innermost(list, (n) => !!marked?.has(n));
    }
  }
  if (line) list = list.filter(line);
  if (!list.length && goOn.size) {
    // Nothing else says them: whether one of these does is told where one is what the rest of the line asks for.
    const asked = { ...d, text: undefined, match: undefined, pattern: undefined };
    const so = (n: unknown) => goOn.has(n);
    const [may] = matchDescription(snap, { ...asked, so }, pool, ctxPool, mode, line, place);
    if (may) throw saysMore(may, d.text!);
    return [];
  }
  // What a platform draws round an element of the type (a list round its text box) is that same thing:
  // the inner one is it, whichever of the two the words led to.
  if (boxes?.size) {
    const itself = (n: SNode) =>
      (boxes.has(n) && pool.find((o) => o !== n && n.el.contains(o.el) && !boxes.has(o) && byItself(o))) || n;
    list = [...new Set(list.map(itself))].filter(fits).sort((a, b) => a.order - b.order);
  }
  // A field drawn in parts is the whole of it: its label names no part of it.
  const dates = list.filter((n) => n.date);
  if (dates.length) list = list.filter((n) => !dates.some((o) => o !== n && o.el.contains(n.el)));
  // What a drop-down the page draws says is a Text where it is drawn, and not once more as its text box; of what
  // is drawn in pieces (`Small`, `Medium`), the box alone says all of it.
  if (cat?.textOnly && list.some((n) => n.list)) {
    const drawnFor = (n: SNode) => n.list && snap.byRef.get(n.list.drawn)?.el;
    list = list.filter((n) => !list.some((o) => o !== n && drawnFor(n)?.contains(o.el)));
  }
  if (holders)
    list = list.filter((n) =>
      holders.some((h) => h.el.contains(n.el) || opensOf(h).some((o) => o.contains(n.el))),
    );
  // The type's unrestricted query joins outside human mode (two queries per definition).
  if (cat?.unrestricted && !human) {
    const inPool = new Set(pool);
    const extra = (select(snapshotBackend(snap, { mode: 'full' }), cat.unrestricted).nodes as SNode[]).filter(
      (n) => inPool.has(n) && (d.text === undefined || nodeTextMatches(n, d, snap, readsHeld)) && fits(n),
    );
    list = [...new Set([...list, ...extra])].sort((a, b) => a.order - b.order);
  }
  // Words in front of a type told by its look call one by them; those a comparing word looks for are of one that
  // looks so (`the Delete Button containing "Save"` is no Save button).
  if (cat?.look && looksThrough(d) && list.length) {
    const bare = { ...d, text: undefined, match: undefined, pattern: undefined, so: undefined };
    const look = { ...bare, exact: true, every: true, ordinal: undefined, states: [], context: [] };
    const looks = new Set(matchDescription(snap, look, pool, ctxPool, mode));
    list = list.filter((n) => looks.has(n));
  }
  if (cat?.wordless) list = list.filter((n) => !hasWords(n.el));
  // The list a drop-down opens is its own, not one more drop-down.
  if (cat?.roles.includes('combobox') && list.some((n) => n.role === 'listbox')) {
    const boxes = snap.nodes.filter((n) => n.role === 'combobox' && n.level !== 'hidden');
    list = list.filter((n) => n.role !== 'listbox' || !boxes.some((o) => isListOf(n, o)));
  }
  // A Section is found by its label too, unless the project defines it; one box filled by another is that other
  // one, and the page's main part is meant only where no section in it is.
  if (kind === 'section' && !hasProjectCategory('section')) {
    if (d.text !== undefined)
      for (const n of sectionsByLabel(snap, d, pool, list)) if (!list.includes(n)) list.push(n);
    const itself = (n: SNode) => {
      const f = filledBy(snap, n);
      return f !== n && pool.includes(f) && fits(f) ? f : n;
    };
    const all = [
      ...new Set(
        d.text === undefined || d.exact || d.byName
          ? list.map(itself)
          : inSections(snap, d, list, itself, (n) => pool.includes(n) && fits(n)),
      ),
    ];
    list = all
      .filter((n) => n.role !== 'main' || !all.some((o) => o !== n && n.el.contains(o.el)))
      .sort((a, b) => a.order - b.order);
  }
  /** What another thing it is placed by, or holds, is among these. */
  const others = (t: Description, from: SNode[], at?: SNode[]): SNode[] => {
    const look = (of: Description, how: LookMode, pool = from, all = ctxPool, here = at) =>
      matchDescription(snap, of, pool, all, how, undefined, here);
    if (mode !== 'fallback') return look(t, 'full');
    const shown = (all: SNode[]) => all.filter((n) => n.level !== 'hidden');
    const seen = (of: Description) => look(of, 'full', shown(from), shown(ctxPool), at && shown(at));
    const [found, some] = [seen(t), uncounted(t)];
    return found.length || (some && seen(some).length) ? found : look(t, mode);
  };
  let sortByDistance: SNode[] | undefined;
  for (const c of d.context) {
    if (c.rel === 'in' && c.target.group !== undefined) {
      list = inGroup(list, c.target);
      continue;
    }
    if (c.rel === 'contains') {
      // The elements that hold a match; a position in the inner description counts inside each, and so does
      // a place it says, unless it is one that none inside answers to (`the Row with a Button in the Dialog`).
      const itself = holdsItself(c.target);
      list = list.filter((n) => {
        const inside = ctxPool.filter((o) => (itself || o !== n) && n.el.contains(o.el));
        return others(c.target, inside, inside).length > 0;
      });
      continue;
    }
    const there = place && others(c.target, place, place);
    const targets = there?.length ? there : others(c.target, ctxPool);
    placesOn(snap).set(c.target, targets);
    if (!targets.length) return [];
    // The one answer to where a thing stands (`places.ts`), which a check asks too.
    const { category: other, plural: several } = c.target;
    list = list.filter(placedBy(c.rel, targets, { self: d.category, other, several })!);
    if (c.rel !== 'near') continue;
    sortByDistance = nearestFirst(list, targets);
    // One thing near another is the nearest one; the 2nd is the next, and several are all of them.
    list = d.ordinal === undefined && !d.plural ? sortByDistance.slice(0, 1) : sortByDistance;
  }
  // Human mode: what a person must open, hover or select to see counts only when nothing a person
  // sees (or scrolls to) answers (a closed list beside its open dropdown is not the dropdown).
  if (human && list.some((n) => !behind(n)) && list.some(behind)) list = list.filter((n) => !behind(n));
  // Full mode ranks what a person sees first: visible, then
  // reachable, then hidden, page order within each group, for single picks and numbering alike.
  // Human mode never holds hidden nodes, so its order stays the page's.
  if (!sortByDistance && list.some((n) => n.level === 'hidden')) {
    const rank = { visible: 0, reachable: 1, hidden: 2 } as const;
    list = list
      .map((n, i) => ({ n, i }))
      .sort((a, b) => rank[a.n.level] - rank[b.n.level] || a.i - b.i)
      .map((x) => x.n);
  }
  if (d.ordinal !== undefined) {
    const one = atPlace(list, d.ordinal);
    return one ? [one] : [];
  }
  return list;
}

/** What each place a thing was looked for in was found to be, in each frame. */
const placed = new WeakMap<Snapshot, WeakMap<Description, SNode[]>>();
const placesOn = (snap: Snapshot): WeakMap<Description, SNode[]> => {
  let of = placed.get(snap);
  if (!of) placed.set(snap, (of = new WeakMap()));
  return of;
};
/** The elements a place (`in the "Pears" Section`) was, where a thing was looked for in it. */
export const placesFor = (snap: Snapshot, place: Description): SNode[] => placesOn(snap).get(place) ?? [];

/** Whether a type is a Row, by whichever of its names. */
export const isRow = (type: string | undefined): boolean => !!type && categoryWord(type)?.own === 'row';
/** Whether a thing is a row told by words, its own or those it holds. */
export const isRowByWords = (d: Description): boolean => !d.held && isRow(d.category) && d.text !== undefined;

/** The row told by words that a thing is said to be in, or of. */
const inRowByWords = (d: Description): Description['context'][number] | undefined =>
  d.context.find((x) => (x.rel === 'in' || x.rel === 'of') && isRowByWords(x.target));

/** What there is marked as a row among some elements, whatever it says, found once for them. */
const marks = new WeakMap<SNode[], Map<string, SNode[]>>();
function rowsIn(snap: Snapshot, { category }: Description, pool: SNode[], mode: LookMode): SNode[] {
  const known = marks.get(pool) ?? new Map<string, SNode[]>();
  marks.set(pool, known);
  const key = `${category} ${mode}`;
  const any: Description = { category, exact: true, states: [], context: [], every: true };
  const rows = known.get(key) ?? matchDescription(snap, any, pool, pool, mode);
  known.set(key, rows);
  return rows;
}

/** The rows the page marks of those words. */
const rowsSaying = (snap: Snapshot, row: Description, pool: SNode[], mode: LookMode): SNode[] =>
  rowsIn(snap, row, pool, mode).length
    ? matchDescription(snap, { ...row, exact: false, match: undefined, every: true }, pool, pool, mode)
    : [];

/** Where the lines of a row are looked for: where the thing in it is (`place`), and whether the step says a place for it (`said`). */
interface LinesIn {
  place?: SNode[];
  said: boolean;
}
const linesIn = (d: Description, place: SNode[] | undefined): LinesIn => {
  const row = inRowByWords(d);
  return { place, said: d.context.some((c) => c !== row && c.rel === 'in') };
};

/**
 * The lines of a page that are a row told by its words; undefined where the page marks a row of those words, which
 * is the one meant. A place the step looks in that marks none, and round which none is marked, tells its own.
 */
function rowLines(
  snap: Snapshot,
  row: Description,
  pool: SNode[],
  mode: LookMode,
  at: LinesIn,
): Line[] | undefined {
  const marked = rowsSaying(snap, row, pool, mode);
  if (!marked.length) return linesFor(snap, row, pool, mode, at);
  const { place } = at;
  if (!place || marked.some((r) => place.some((n) => n === r || r.el.contains(n.el)))) return undefined;
  const here = linesFor(snap, row, place, mode, at);
  return here.some((l) => l.told) ? here : undefined;
}

/** Whether one of some things may be in the row of a line, though nothing tells it: close by, and in no other row. */
function mayHold(
  snap: Snapshot,
  things: SNode[],
  row: Description,
  pool: SNode[],
  mode: LookMode,
): (line: Line) => boolean {
  const marked = roundThem(things.length ? rowsIn(snap, row, pool, mode) : []);
  const { inAnother } = linesOn(snap.byEl);
  const free = things.filter((n) => !marked(n));
  return ({ label, holds, near }) =>
    things.some(holds) || (!!near && free.some((n) => near(n) && !inAnother(n, label)));
}

/**
 * The lines of a page that say a row's words where nothing marks one: each where the row is said to be,
 * with what it is said to hold, and of those that are told for a row the one at its place. They are looked for
 * where the thing in the row is, and where none is there, all over the page. A line by itself is told where the
 * step says that it looks there, or where nothing on the page is marked as a row; what is marked is none.
 */
function linesFor(
  snap: Snapshot,
  row: Description,
  pool: SNode[],
  mode: LookMode,
  { place, said }: LinesIn,
): Line[] {
  const fits = asRead(row);
  const shows = stateWay(snap, row.category);
  const things = (c: Description, among: SNode[]) =>
    matchDescription(snap, c, among, pool, mode, undefined, among);
  const stands = row.context
    .filter((c) => c.rel !== 'contains')
    .map(
      ({ rel, target }) =>
        placedBy(rel, things(target, pool), { self: row.category, other: target.category })!,
    );
  const held = row.context.filter((c) => c.rel === 'contains');
  const { lineOf } = linesOn(snap.byEl);
  const rows = roundThem(rowsIn(snap, row, pool, mode));
  const may = (n: SNode): boolean =>
    n.level !== 'hidden' &&
    stands.every((so) => so(n)) &&
    row.states.every((s) => stateOk(n, s, shows(s, n), snap) === true) &&
    !rows(n);
  const among = (from: SNode[], alone: boolean | 'anywhere'): Line[] => {
    const lines: Line[] = [];
    for (const { n, so } of sayingWords(snap, row, from, fits, may)) {
      const line = lines.some((l) => l.holds(n)) ? undefined : lineOf(n, alone);
      if (!line || !so(line) || lines.some((l) => line.holds(l.label))) continue;
      const inside = held.length ? pool.filter(line.holds) : [];
      if (held.every((c) => things(c.target, inside).length)) lines.push(line);
    }
    return lines;
  };
  const here = place ? among(place, 'anywhere') : [];
  const looks = said || row.context.some((c) => c.rel === 'in');
  const lines = here.some((l) => l.told) ? here : [...here, ...among(pool, looks ? 'anywhere' : !rows.any)];
  if (row.ordinal === undefined) return lines;
  const at = atPlace(
    lines.filter((l) => l.told),
    row.ordinal,
  );
  return [...lines.filter((l) => !l.told), ...(at ? [at] : [])];
}

/** Whether an element is one of these or stands in one. */
function roundThem(them: SNode[]): ((n: SNode) => boolean) & { any: boolean } {
  const els = new Set(them.map((n) => n.el));
  const stands = (n: SNode): boolean => {
    for (let e: Element | null = els.size ? n.el : null; e; e = e.parentElement) if (els.has(e)) return true;
    return false;
  };
  return Object.assign(stands, { any: !!them.length });
}

/**
 * The elements that say a row's words, each with whether a line it is in says them: in a text of its own, else in
 * one that stands in pieces, else, of the words of several cells, the one that says the first of them.
 */
function sayingWords(
  snap: Snapshot,
  row: Description,
  from: SNode[],
  fits: (words: string) => boolean,
  may: (n: SNode) => boolean,
): { n: SNode; so: (line: Line) => boolean }[] {
  const texts = (n: SNode): string[] => textsOn(n.el).map((t) => t.replace(/\s+/g, ' ').trim());
  const shows = (e: Element): boolean => snap.byEl.get(e)?.level !== 'hidden';
  const own = from.filter((n) => texts(n).some(fits) && may(n));
  const holds = roundThese(own);
  for (const n of own) holds.add(n.el);
  const pieces = from.filter((n) => !holds.has(n.el) && inPieces(n.el, shows).some(fits) && may(n));
  const saying = [...own, ...innermost(pieces)].sort((a, b) => a.order - b.order);
  if (saying.length || row.pattern) return saying.map((n) => ({ n, so: () => true }));
  const words = normText(row.text!);
  return from
    .filter((n) => texts(n).some((t) => t && words.startsWith(`${normText(t)} `)) && may(n))
    .map((n) => ({ n, so: (line) => fits(wordsOnLine(snap, line)) }));
}

/** The matches in one group: those sharing their closest container (parent and grandparent: repeated). */
function inGroup(list: SNode[], g: Description): SNode[] {
  const holding = (from: Element, pool: Element[]): Element | null => {
    for (let a = from.parentElement; a; a = a.parentElement) {
      let n = 0;
      for (const x of pool) if (x !== a && a.contains(x) && ++n > 1) return a;
    }
    return null;
  };
  const els = list.map((n) => n.el);
  let conts = els.map((e) => holding(e, els));
  for (let l = 0; l < (g.group ?? 0); l++) {
    const uniq = [...new Set(conts.filter((x): x is Element => !!x))];
    const up = new Map(uniq.map((c) => [c, holding(c, uniq)]));
    conts = conts.map((c) => (c ? (up.get(c) ?? c) : c));
  }
  const order: (Element | number)[] = [];
  const groupOf = conts.map((c, k) => {
    const key = c ?? k;
    if (!order.includes(key)) order.push(key);
    return key;
  });
  if (g.ordinal === undefined && order.length !== 1)
    throw new PbError('E_AMBIGUOUS', `there are ${order.length} groups: say which`, {
      possibleCause: 'this may be because no position says which group (in the 1st Group, in the last Group)',
    });
  const want = atPlace(order, g.ordinal ?? 1);
  return list.filter((_, k) => groupOf[k] === want);
}

/** What a person acts on. */
const ACT = new Set([
  'button',
  'link',
  'textbox',
  'checkbox',
  'radio',
  'combobox',
  'tab',
  'menuitem',
  'switch',
  'searchbox',
]);
/** What shows with no words. */
const DRAWN = 'img, svg, canvas, video, iframe, object, input, select, textarea, button';
/** The tags a page lays itself out by: a custom element is one. */
const LAYS_OUT = /^(div|main)$|-/;
/** Whether a box is a section of its own, not only the page's main part or what the page lays out by. */
const isSection = (n: SNode): boolean =>
  /^(section|article)$/.test(n.tag) ||
  (n.role !== 'main' && !!getCategory('section')?.roles.includes(n.role)) ||
  n.el.hasAttribute('aria-label') ||
  n.el.hasAttribute('aria-labelledby');

/**
 * The box that is all another one shows: the innermost section that fills it, or, where none does and the box is
 * no section itself, the innermost box that lays it out. A page of a router is one section in its main part, and
 * the next page is another section there; the box itself where more than one thing stands in it.
 */
function filledBy(snap: Snapshot, box: SNode): SNode {
  const shows = (e: Element): boolean => {
    const n = snap.byEl.get(e);
    if (n?.level === 'hidden') return false;
    return !!n?.text || e.matches(DRAWN) || !!e.querySelector(DRAWN);
  };
  let section = isSection(box) ? box : undefined;
  if (section && (box.el.hasAttribute('aria-label') || box.el.hasAttribute('aria-labelledby'))) return box;
  let last = box;
  for (let at = box; ; ) {
    if ([...at.el.childNodes].some((c) => c.nodeType === 3 && c.nodeValue?.trim())) break;
    const inside = [...at.el.children].filter(shows);
    if (inside.length > 1) last = at;
    const next = inside.length === 1 ? snap.byEl.get(inside[0]!) : undefined;
    if (!next || !(isSection(next) || LAYS_OUT.test(next.tag))) break;
    if (isSection(next)) section = next;
    at = next;
  }
  return section ?? last;
}

/**
 * What some words mean of the boxes that say them (`found`) and of each `<section>` with a heading, whose markup says
 * no role: in a box, the sections in it that are headed by the words, else those that say them where nothing else in the
 * box does; the box itself, or the one it is filled by (`itself`), where that is none.
 */
function inSections(
  snap: Snapshot,
  d: Description,
  found: SNode[],
  itself: (n: SNode) => SNode,
  may: (n: SNode) => boolean,
): SNode[] {
  const says = wordsFit(d);
  const heads = new Map<SNode, SNode>();
  for (const h of snap.nodes) {
    const el = h.role === 'heading' && h.level !== 'hidden' && h.el.closest('section');
    const n = el && snap.byEl.get(el);
    if (n && !heads.has(n) && may(n)) heads.set(n, h);
  }
  const saying = [...heads.keys()].filter((n) => says(n.text));
  if (!saying.length) return found.map(itself);
  const words = innermost(snap.nodes.filter((n) => n.text && says(n.text)));
  const within = (box: SNode, n: SNode) => n !== box && box.el.contains(n.el);
  const headed = (all: SNode[]) => innermost(all.filter((n) => says(heads.get(n)!.text)));
  const meant = (box: SNode): SNode[] => {
    const inside = saying.filter((n) => within(box, n));
    const first = headed(inside);
    if (first.length) return first;
    const own = words.filter((w) => within(box, w)).every((w) => inside.some((n) => n.el.contains(w.el)));
    return inside.length && own ? innermost(inside) : [itself(box)];
  };
  // Those that stand in none of these: headed by the words, or the only ones there that say them.
  const apart = saying.filter((n) => !found.some((f) => f === n || within(f, n) || within(n, f)));
  return [
    ...found.flatMap(meant),
    ...(found.length || headed(apart).length ? headed(apart) : innermost(apart)),
  ];
}

/**
 * Sections found by their label: the biggest container the label still starts (see run.ts). A label in one
 * that is called so already (`found`) is that one's own, and starts no other round it.
 */
function sectionsByLabel(snap: Snapshot, d: Description, pool: SNode[], found: SNode[]): SNode[] {
  // The page's main part that only holds the words is called something else.
  const own = new Set(found.filter((n) => d.exact || n.role !== 'main').map((n) => n.el));
  const words = (e: Element) => (snap.byEl.get(e)?.text || e.textContent || '').replace(/\s+/g, ' ').trim();
  const labels = innermost(snap.nodes.filter((n) => n.text && wordsFit(d)(n.text)));
  const out: SNode[] = [];
  for (const l of labels.slice(0, 20)) {
    const label = l.el;
    const want = words(label);
    const like = (e: Element) =>
      e !== label &&
      !label.contains(e) &&
      !e.contains(label) &&
      (e.tagName === label.tagName || (/^H[1-6]$/.test(label.tagName) && /^H[1-6]$/.test(e.tagName))) &&
      !!words(e);
    let best: Element | undefined;
    for (
      let a = label.parentElement;
      a && a.tagName !== 'BODY' && a.tagName !== 'HTML';
      a = a.parentElement
    ) {
      if (own.has(a)) best = undefined;
      if (own.has(a) || !words(a).startsWith(want)) break;
      const before = Array.from(a.querySelectorAll('*')).some((x) => {
        const n = snap.byEl.get(x);
        return !!n && ACT.has(n.role) && !label.contains(x) && n.order < l.order;
      });
      if (before) break;
      if (Array.from(a.querySelectorAll('*')).some(like)) break;
      if (words(a).length > want.length) best = a;
    }
    const hit = best && snap.byEl.get(best);
    if (hit && pool.includes(hit) && !out.includes(hit)) out.push(hit);
  }
  return out;
}

const ROLE_RE = /^role=([\w-]+)(?:\[name(\*?)=["']([^"']*)["']\])?$/;

/**
 * Run any query. Kind is chosen by prefix: css=, xpath= (or /...), role=, text=, ref, else a
 * description; a tree runs its operands, a description held in one as it is.
 */
export function query(snap: Snapshot, q: Query, opts: QueryOptions = {}): Match[] {
  const mode = opts.mode ?? 'human';
  if (mode === 'fallback') {
    const seen = (of: Query) => query(snap, of, { ...opts, mode: 'human' });
    const [found, some] = [seen(q), countless(q)];
    if (found.length || (some && seen(some).length)) return found;
  }
  const allowed = new Set(inLook(snap, mode));
  const keep = (nodes: SNode[]) =>
    nodes.filter((n) => allowed.has(n) && (!opts.level || n.level === opts.level)).map(toMatch);
  if (typeof q !== 'string') {
    if (q.op === 'operand' && q.thing !== undefined) {
      // A thing asked to be one a person cannot see (`the Links that are not displayed`) is looked
      // for among what is not shown too.
      const d = q.thing as Description;
      if (d.states.some(seeksUnseen))
        return matchDescription(snap, d, snap.nodes)
          .filter((n) => !opts.level || n.level === opts.level)
          .map(toMatch);
      return keep(matchDescription(snap, d, [...allowed], undefined, mode));
    }
    return keep(select(snapshotBackend(snap, { mode, level: opts.level }), q).nodes);
  }
  const s = q.trim();
  const asked = (text: string) =>
    keep(select(snapshotBackend(snap, { mode, level: opts.level }), text).nodes);
  if (snap.byRef.has(s)) return keep([snap.node(s)]);
  if (s.startsWith('(') && XPATH3_RE.test(s)) return asked(`xpath3=${s}`);
  // A role, a text and a thing in words are looked for here where they stand alone; every other
  // operand (a named selector, a colour), and what is made of several, by the query language.
  if (
    tokenizeQuery(s).some((t) => t.t !== 'operand') ||
    !['role', 'text', 'desc'].includes(operandKind(s).kind)
  )
    return asked(s);
  const rm = ROLE_RE.exec(s);
  if (rm) {
    const [, role, star, name] = rm;
    return keep(
      snap.nodes.filter((n) =>
        n.role.toLowerCase() !== role
          ? false
          : name === undefined
            ? true
            : star
              ? normText(n.name).includes(normText(name))
              : normText(n.name) === normText(name),
      ),
    );
  }
  // One that is written wrong is told of as the role it is not.
  if (s.startsWith('role=')) return asked(s);
  if (s.startsWith('text=')) {
    const raw = s.slice(5);
    const exact = /^["'].*["']$/.test(raw);
    const text = exact ? raw.slice(1, -1) : raw;
    const hits = snap.nodes.filter(
      (n) =>
        n.text && (exact ? normText(n.text) === normText(text) : normText(n.text).includes(normText(text))),
    );
    return keep(innermost(hits));
  }
  return query(snap, thingQuery(thingReader()(s)), opts);
}

/** Exactly one match, or E_NOT_FOUND / E_AMBIGUOUS with candidates. */
export function queryOne(snap: Snapshot, q: Query, opts: QueryOptions = {}): Match {
  const m = query(snap, q, opts);
  if (m.length === 1) return m[0];
  // Full mode: one match a person can see among hidden ones is the one meant.
  if (m.length > 1 && (opts.mode ?? 'human') !== 'human') {
    const shown = m.filter((x) => x.level === 'visible');
    const reach = m.filter((x) => x.level === 'reachable');
    if (shown.length === 1) return shown[0];
    if (!shown.length && reach.length === 1) return reach[0];
  }
  const about = aboutQuery(q);
  if (!m.length) {
    const hidden = (opts.mode ?? 'human') === 'human' ? query(snap, q, { mode: 'full' }) : [];
    // Called just that, and of another type: the type is the likely mistake, never the name.
    const called = snap.nodes.filter(
      (n) => about.alone && n.level === 'visible' && n.role && n.name.trim() === about.name,
    );
    // Of the very type, it stands under a heading, which is what one there is called by.
    const headed = called.some((n) => /^(cell|gridcell)$/.test(n.role)) && /^cell$/i.test(about.type ?? '');
    const others = [...new Set(called.map((n) => n.role))].slice(0, 3);
    const whole =
      hidden.length || others.length
        ? undefined
        : (cutName(snap, q) ?? unmarkedRow(snap, q, opts.mode)?.possibleCause);
    const close = hidden.length || others.length || whole ? [] : closeNames(snap, about.name);
    throw new PbError(
      'E_NOT_FOUND',
      `nothing matches ${about.said}${snap.reduced ? ` (${snap.reduced})` : ''}`,
      {
        possibleCause: hidden.length
          ? hiddenWhy(snap, hidden)
          : headed
            ? `a Cell under a heading is called by that heading: its own words find it as \`the Cell containing ${JSON.stringify(about.name)}\``
            : others.length
              ? `the type may be another one: ${others.map(withArticle).join(' and ')} is called "${about.name}" there`
              : whole
                ? whole
                : close.length
                  ? caseOnly(about.name, close)
                    ? `the step's words may differ only in letter case: the page says "${close[0]}"`
                    : `the name may be misspelt: the page has ${close.map((c) => `"${c}"`).join(' and ')}, close to it but not the same`
                  : absentWhy(snap, about.typeOnly, opts),
        ...(close.length ? { candidates: close } : {}),
      },
    );
  }
  throw new PbError('E_AMBIGUOUS', `${m.length} elements match ${about.said}`, {
    possibleCause:
      'this may be because nothing in the description tells them apart (an ordinal, the 2nd ..., or a context, in the "..." Table, would)',
    candidates: m.slice(0, 8).map((x) => `${x.ref} ${x.role} "${x.name}"`),
  });
}

/**
 * The cause when nothing matches, nothing is hidden and no name is close: what the page has
 * of that type, or that it has none, and an open dialog that may stand in front of it.
 */
function absentWhy(snap: Snapshot, typeOnly: Query | undefined, opts: QueryOptions): string {
  const dialog = snap.nodes.find(
    (n) => (n.role === 'dialog' || n.role === 'alertdialog') && n.level === 'visible',
  );
  const front = dialog
    ? `; a dialog${dialog.name ? ` "${dialog.name}"` : ''} is open and may be in front of it`
    : '';
  let same: string[] = [];
  if (typeOnly) {
    try {
      same = [
        ...new Set(
          query(snap, typeOnly, opts)
            .map((m) => {
              const hood = hoodName(snap.node(m.ref));
              return (hood ? hood.shows : m.name).trim();
            })
            .filter(Boolean),
        ),
      ];
    } catch {
      same = [];
    }
  }
  if (same.length)
    return `no element of that type has that name: the page has ${same.length} (${same
      .slice(0, 5)
      .map((n) => `"${n}"`)
      .join(', ')}${same.length > 5 ? ', ...' : ''})${front}`;
  return `the element may not be there yet, or may be on another page or window: nothing of that type is on it now${front}`;
}

/** Why the first hidden matches are hidden ("display none", "transparent"), for the message. */
function hiddenWhy(snap: Snapshot, hidden: Match[]): string {
  const nodes = hidden.flatMap((m) => snap.byRef.get(m.ref) ?? []);
  // There for a person to see, and called that by nothing a person reads.
  const seen = nodes.filter((n) => n.level !== 'hidden');
  if (seen.length) {
    const [first] = seen;
    const shows = hoodName(first!)?.shows;
    const what = shows ? `${first!.ref} shows "${shows}"` : `${first!.ref} has that name`;
    return `${HOOD_NAME}; ${what}${seen.length > 1 ? `, and ${seen.length - 1} more` : ''}`;
  }
  const why = [...new Set(nodes.map((n) => n.why).filter(Boolean))].slice(0, 3);
  return `this may be because ${hidden.length} match(es) exist but are not visible or reachable (full view only)${why.length ? `: ${why.join('; ')}` : ''}`;
}

/** Whether the closest name differs from the one looked for only in letter case. */
const caseOnly = (name: string | undefined, close: string[]): boolean =>
  !!name && close[0]?.toLowerCase() === name.trim().toLowerCase();

/** What an element is called, in full: a page is read with the beginning of a long name alone. */
function calledWhole(n: SNode): string {
  const name = (n.name || n.text).trim();
  const all = name.length > NAME_LENGTH ? contentText(n.el) : name;
  return normText(all).startsWith(normText(name)) ? all : name;
}

/** What a line cut short (`…` at its end, or 60 letters of it and more) is of, in full, as the page has it, and where. */
function goesOn(snap: Snapshot, name: string): { words: string; n: SNode }[] {
  const said = normText(name).replace(/ ?…$/, '');
  if (!said || (said === normText(name) && said.length < 60)) return [];
  const begins = (words: string) => normText(words).startsWith(said);
  // An outline says what an element is called, the words right on it (without those of a link among them), and
  // what a field holds.
  const all = snap.nodes
    .filter((n) => n.level !== 'hidden')
    .flatMap((n) => {
      const value = n.secret ? '' : (snap.heldValue(n) ?? n.value ?? '');
      return [
        ...(begins(n.name || n.text) ? [{ words: calledWhole(n), n }] : []),
        ...(begins(wordsOn(n.el)) ? [{ words: contentText(n.el), n }] : []),
        ...(begins(value) ? [{ words: value, n }] : []),
      ];
    })
    // The shortest first: what holds a text begins with it too.
    .sort((a, b) => a.words.length - b.words.length);
  const whole: typeof all = [];
  for (const x of all)
    if (normText(x.words) !== said && !whole.some((w) => x.words.startsWith(w.words))) whole.push(x);
  return whole.slice(0, 3);
}

/** The longest name a refusal says in full, and what one is found by that is longer. */
const SAID_WHOLE = 500;
const BEGINNING = 60;
/** The refusal of a name cut short, with the whole one: a Cell, which its heading calls, by the words that find it. */
function cutSaid(whole: ReturnType<typeof goesOn>, type: string | undefined): string {
  const starts = (words: string) => JSON.stringify(betweenWords(words, BEGINNING));
  const cell = /^cell$/i.test(type ?? '') && whole.find(({ n }) => /^(cell|gridcell)$/.test(n.role));
  if (cell)
    return `the name is cut short, and a Cell under a heading is called by that heading: \`the Cell containing ${cell.words.length > SAID_WHOLE ? starts(cell.words) : JSON.stringify(cell.words)}\` finds it`;
  // A step finds nothing by the whole one either, where nobody reads it (a link round a picture).
  if (whole.every(({ n }) => hoodName(n)))
    return `the name is cut short, and the whole of it is read by nobody: ${HOOD_NAME}`;
  const longer = whole.find((w) => w.words.length > SAID_WHOLE)?.words;
  const said = whole.filter((w) => w.words.length <= SAID_WHOLE).map((w) => JSON.stringify(w.words));
  return said.length
    ? `the name is cut short: the page has ${said.join(' and ')}`
    : `the name is cut short, and the page's own is ${longer!.length} letters long: \`whose name starts with ${starts(longer!)}\` finds it`;
}

/** The names a query looks for, with their types: its things' own, and those of what they are placed by. */
function namesIn(q: Query): { name: string; type?: string }[] {
  if (typeof q === 'string') {
    const { name, type } = aboutQuery(q);
    return name === undefined ? [] : [{ name, type }];
  }
  const of = (d: Description): { name: string; type?: string }[] =>
    d.held
      ? []
      : [
          ...(d.text !== undefined ? [{ name: d.text, type: d.category }] : []),
          ...d.context.flatMap((c) => of(c.target)),
        ];
  if (q.op === 'operand') return q.thing ? of(q.thing as Description) : [];
  if (q.op === 'within') return [...namesIn(q.scope), ...namesIn(q.inner)];
  return q.op === 'not' ? [] : q.args.flatMap(namesIn);
}

/** Whether a name is as long as an outline's cut leaves one, and marked so: a page's own `Loading…` is not. */
export const outlineCut = (name: string): boolean => {
  const { length } = normText(name).replace(/…$/, '');
  return (
    name.trimEnd().endsWith('…') && [NAME_LENGTH, VALUE_LENGTH].some((n) => length <= n && length > n - 4)
  );
};

/**
 * Why a name of a query that finds nothing is none a step takes, where it says the whole one: an outline
 * cuts a long name and marks it with `…`. `sure`: only a name cut as an outline cuts one, of which a line can
 * ask nothing, not that it is there and not that it is gone.
 */
export function cutName(snap: Snapshot, q: Query, sure = false): string | undefined {
  for (const { name, type } of namesIn(q)) {
    const whole = sure && !outlineCut(name) ? [] : goesOn(snap, name);
    if (!whole.length) continue;
    // A name the page itself cuts so is the whole of it.
    const itself = (n: SNode) => n.level !== 'hidden' && normText(n.name || n.text) === normText(name);
    if (!snap.nodes.some(itself)) return cutSaid(whole, type);
  }
  return undefined;
}

/** The thing a query asks for by itself, and what it is looked for in, where it says so: worked out when it is asked for. */
function askedFor(
  snap: Snapshot,
  q: Query,
  place?: () => SNode[],
): { d: Description; place?: () => SNode[] } | undefined {
  if (typeof q === 'string') return undefined;
  if (q.op === 'operand')
    return q.thing ? { d: q.thing as Description, ...(place ? { place } : {}) } : undefined;
  if (q.op === 'and') return askedFor(snap, q.args[0]!, place);
  if (q.op !== 'within') return undefined;
  return askedFor(snap, q.inner, () => {
    const round = query(snap, q.scope, { mode: 'full' }).map((m) => snap.node(m.ref).el);
    return (place?.() ?? snap.nodes).filter((n) => round.some((e) => e !== n.el && e.contains(n.el)));
  });
}

/** Why nothing tells what a line asks of a row: what is said of it, why, and the lines that say the row's words. */
interface Untold {
  said: string;
  possibleCause: string;
  candidates: string[];
}

/**
 * Why what a query finds none of can be told neither there nor gone: a row asked for by its words, or what is placed
 * by one, where the page marks nothing as a row and a line of it says them; or a thing in a row the page does not
 * mark, where one stands beside the words and nothing tells whether it is in the same row. Undefined for every
 * other query.
 */
export function unmarkedRow(snap: Snapshot, q: Query, mode: LookMode = 'human'): Untold | undefined {
  const { d, place: within } = askedFor(snap, q) ?? {};
  if (!d || !(isRowByWords(d) || byRow(d))) return undefined;
  const all = [...inLook(snap, mode)];
  const place = within?.();
  const pool = place ? place.filter((n) => mode !== 'human' || n.level !== 'hidden') : all;
  return isRowByWords(d) ? rowItself(snap, d, pool, mode, place) : besideRow(snap, d, all, pool, mode, place);
}

/** Whether a thing, or one it is placed by, is placed by a row told by words. */
const byRow = (d: Description): boolean => d.context.some((c) => isRowByWords(c.target) || byRow(c.target));

/** `unmarkedRow` of a row by itself. */
function rowItself(
  snap: Snapshot,
  d: Description,
  pool: SNode[],
  mode: LookMode,
  place?: SNode[],
): Untold | undefined {
  if (rowsIn(snap, d, pool, mode).length) return undefined;
  const lines = linesFor(snap, d, pool, mode, { place, said: false }).filter((l) => l.told);
  if (!lines.length) return undefined;
  return {
    said: `whether ${thingLabel(d)} is there cannot be told`,
    possibleCause: `this may be because the page draws its rows with no markup that says so: a line of it says ${JSON.stringify(d.text)}, and that is a Row only in front of what is in it (no "Delete" Button in the Row containing ${JSON.stringify(d.text)})`,
    candidates: lines.slice(0, 8).map((l) => lineSaid(snap, l)),
  };
}

/** `unmarkedRow` of a thing in a row, or of one that a row places. */
function besideRow(
  snap: Snapshot,
  d: Description,
  all: SNode[],
  pool: SNode[],
  mode: LookMode,
  place?: SNode[],
): Untold | undefined {
  const row = inRowByWords(d);
  for (const c of d.context) {
    if (c === row) continue;
    const why = isRowByWords(c.target)
      ? rowItself(snap, c.target, all, mode)
      : byRow(c.target)
        ? besideRow(snap, c.target, all, all, mode)
        : undefined;
    if (why) return why;
  }
  if (!row) return undefined;
  const any: Description = { ...d, ordinal: undefined, plural: true };
  const found = (of: Description, line?: Line['holds']) =>
    matchDescription(snap, of, pool, all, mode, line, place);
  const things = found({ ...any, context: d.context.filter((c) => c !== row) }, () => true);
  if (!things.length || found(any).length) return undefined;
  // Where a row the page marks says the words, that is the one: but one line of a list that says them too is as good.
  const elsewhere = rowsSaying(snap, row.target, all, mode).length > 0;
  const lines = linesFor(snap, row.target, all, mode, linesIn(d, place)).filter(
    elsewhere ? (l) => l.listed && things.some(l.holds) : mayHold(snap, things, row.target, all, mode),
  );
  if (!lines.length) return undefined;
  const words = JSON.stringify(row.target.text);
  const what = thingLabel({ ...d, context: [], ordinal: undefined });
  return {
    said: `whether ${what} is in ${thingLabel(row.target)} cannot be told`,
    possibleCause: `this may be because the page has no markup that says which row it is: a line of it says ${words} with ${what} beside it, and nothing tells whether they are one row. The place its list is in may tell it (in the Row containing ${words} in the "…" Section), or where it stands (right of the ${words} Text)`,
    candidates: lines.slice(0, 8).map((l) => lineSaid(snap, l)),
  };
}

/**
 * Names in the snapshot close to the quoted text of a query that matched nothing ("Archived" ->
 * "Archive"), for the error's fix.
 */
function closeNames(snap: Snapshot, name: string | undefined): string[] {
  if (!name) return [];
  const want = name.toLowerCase();
  const names = [...new Set(snap.nodes.map((n) => (n.name || '').trim()).filter((n) => n && n.length <= 80))];
  return (
    names
      // A name that differs only in letter case is offered too (first: its distance is 0).
      .filter((n) => n !== name.trim())
      .flatMap((n) => {
        const d = nearBy(want, n) ?? (n.toLowerCase().includes(want) ? n.length - want.length : undefined);
        return d === undefined ? [] : [{ n, d }];
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map(({ n }) => n)
  );
}
