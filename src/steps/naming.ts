// Naming an element: the words a step names it by, found from the element itself. Everything that
// turns an element into a step asks here (Pick in the flip book, the Page tab, the palette, the
// recorder, `point`), so all of them name it the same way.
//
// The one test: the thing written, read by the grammar and found in the frame by the query, finds
// exactly one element, and that element is the one picked. A name is never written with `a`, since a
// step that takes the first of two passes on a page where the wrong one comes first. What is tried,
// in order, the first that passes the test winning:
//   1. a defined type that fits it, with its name: the project's and the profiles' types before
//      PlayBlocks' own, a variant before its parent, a type told by its role alone before one told by
//      a look; a type told by its look needs no name (`the Edit Button`);
//   2. `Element` with the first key of the trusted list the name match reads;
//   3. each of those narrowed by where it sits: in its nearest named container, beside a named
//      neighbour, and last its position among those that fit, the first to break when a page changes.
// Nothing passes: nothing is written, and the answer says what was tried.
import {
  type Category,
  categoryList,
  type Description,
  getCategory,
  thingReader,
  typeTags,
} from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import {
  INTERACTIVE,
  markedBy,
  matchDescription,
  type Query,
  query,
  type Snapshot,
  type SNode,
  thingQuery,
} from '../snapshot/index.ts';
import { hasReference } from '../template/index.ts';
import { stepDefinitions } from './core.ts';
import { leadsAway, TABS } from './bind.ts';
import { parseSentence } from './grammar.ts';
import { trusted } from './held.ts';
import { inMainArea, mainAreaOf, saysWhere, within } from './lookin.ts';
import { profilesOn } from './packs.ts';
import { hasPicture } from './pagequery.ts';

type Box = NonNullable<SNode['box']>;

/** An element as a step names it. */
interface NamedElement {
  /** The thing a step writes (`the "Pay" Button`); none when nothing names it. */
  thing?: string;
  /** The type it was named by. */
  type?: string;
  /** What named it. */
  by?: 'name' | 'look' | 'key' | 'container' | 'neighbour' | 'position';
  /** What was tried, each with how many elements it found. */
  tried: { thing: string; finds: number }[];
}

interface NamingOptions {
  /** What a name may rest on: what a person sees (the default), or everything. */
  mode?: 'human' | 'full';
  /** The place the step stands in: the element its contexts name (`contextIn`). */
  scope?: SNode;
}

/** Longer words are what an element says, not what it is called. */
const NAME_WORDS = 80;
/** How far up the page a named container is looked for, and how many neighbours are tried. */
const CONTAINERS = 8;
const NEIGHBOURS = 6;

const oneLine = (s: string | undefined | null) => (s ?? '').replace(/\s+/g, ' ').trim();
const usable = (s: string) => !!s && s.length <= NAME_WORDS && !hasReference(s);

/** The names an element can go by: its own, the parts of it a person sees, and the words on it. */
function namesOf(n: SNode): string[] {
  const shown = (n.el?.getAttribute?.('data-pb-shown') ?? '').split(' | ');
  return [...new Set([n.name, ...shown, n.text].map(oneLine))].filter(usable);
}

/** The names of what holds others: its own, then the first words in it, which tell a row or a card. */
function containerNames(snap: Snapshot, n: SNode): string[] {
  const inside: string[] = [];
  for (const el of Array.from(n.el.querySelectorAll('*')).slice(0, 200)) {
    const t = oneLine(snap.byEl.get(el)?.text);
    if (usable(t) && !inside.includes(t)) inside.push(t);
    if (inside.length >= 6) break;
  }
  // A name made of the words in it (a row's) is the long way to say them.
  const own = [oneLine(n.name)].filter(usable);
  const made = !!inside[0] && !!own[0]?.includes(inside[0]);
  return [...new Set(made ? [...inside, ...own] : [...own, ...inside])];
}

interface TypeInForce {
  name: string;
  info: ReturnType<typeof categoryList>[number];
  def: Category;
}

const own = (t: TypeInForce) => t.info.source !== 'built-in';
/** Told by its role alone: no style, no query, no look, nothing it must lack. */
const plain = (d: Category) => !!d.roles?.length && !d.css && !d.query && !d.look && !d.wordless;

/** The tags of the types that say nothing of what an element is: told by where it sits, or by the moment. */
const NAMES_NOTHING = ['relative', 'momentary'];

/**
 * Every defined type, the first to try first. `Element`, `Thing` and the types told by where they sit
 * (a Parent, a Child) fit anything and name nothing; `Custom *` is the tag a line types, and none by itself; one told by the moment (what has the focus, what is
 * chosen) names another element as soon as a step moves it. Words alone (`Text`) are what is left when
 * no kind of element fits.
 */
function typesInOrder(): TypeInForce[] {
  const rank = (t: TypeInForce): number =>
    own(t) ? 0 : plain(t.def) ? 1 : t.def.look ? 2 : t.def.textOnly ? 4 : 3;
  // A variant is its parent's elements, narrowed: the more a type builds on, the nearer it is.
  const depth = (t: TypeInForce): number => {
    let n = 0;
    for (let d: Category | undefined = t.def; d?.base && n < 9; d = getCategory(d.base)) n++;
    return n;
  };
  return categoryList()
    .map((info) => ({ name: info.name, info, def: getCategory(info.name)! }))
    .filter(
      (t) =>
        t.def &&
        !/^(element|thing|custom \*)$/.test(t.name) &&
        !NAMES_NOTHING.some((tag) => typeTags(t.name).includes(tag)),
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (own(a) && own(b) ? depth(b) - depth(a) : 0) ||
        (a.def.roles?.length ?? 0) - (b.def.roles?.length ?? 0),
    );
}

/** Whether an element can be of a type at all, by what is cheap to ask: its role, or the page's own markup for it. */
function mayBe(t: TypeInForce, n: SNode, snap: Snapshot): boolean {
  // One told by a picture is told on the screen, never by the frame alone.
  if (t.def.query && hasPicture(t.def.query)) return false;
  const byRole = t.def.roles?.length && !t.def.css && !t.def.query;
  if (byRole && !t.def.roles.includes(n.role)) {
    const css = profilesOn(snap).marks[t.name];
    if (!css || !markedBy(snap, css).has(n)) return false;
  }
  // A list to choose from is typed into only where it is a box of text.
  return !(n.tag === 'select' && t.def.tags?.includes('typeable'));
}

const aThing = (d: Partial<Description>): Description => ({
  exact: false,
  states: [],
  context: [],
  ...d,
});

/** What an element is called: by its type and name, or by its look. */
interface Called {
  thing: string;
  type: string;
  by: 'name' | 'look';
}

/** Names one element of a frame, keeping what it tried. */
class Naming {
  readonly tried: NamedElement['tried'] = [];
  readonly types = typesInOrder();
  readonly snap: Snapshot;
  readonly mode: 'human' | 'full';
  readonly scope?: Query;
  /** The page's Main Area, where a step that gives no place looks. */
  readonly main?: SNode;
  readonly #found = new Map<string, string[]>();
  readonly #kinds = new Map<string, TypeInForce[]>();

  constructor(snap: Snapshot, o: NamingOptions) {
    this.snap = snap;
    this.mode = o.mode ?? 'human';
    if (o.scope) this.scope = `ref=${o.scope.ref}`;
    else this.main = mainAreaOf(snap);
  }

  /** The elements a thing finds, read by the grammar as a step reads it, where the step looks. */
  finds(thing: string): string[] {
    let refs = this.#found.get(thing);
    if (!refs) {
      try {
        const main = !saysWhere(thingReader()(thing)) && this.main;
        if (this.scope) refs = this.#ask(within(this.scope, thing));
        else refs = this.#ask(main ? inMainArea(this.snap, main, thing) : thing);
      } catch (e) {
        // Words the grammar reads another way, or not at all, name nothing.
        if (!(e instanceof PbError)) throw e;
        refs = [];
      }
      this.#found.set(thing, refs);
    }
    return refs;
  }

  #ask(q: Query): string[] {
    return query(this.snap, q, { mode: this.mode }).map((m) => m.ref);
  }

  /** Whether a thing finds exactly this element. */
  is(thing: string, n: SNode): boolean {
    const refs = this.finds(thing);
    this.tried.push({ thing, finds: refs.length });
    return refs.length === 1 && refs[0] === n.ref;
  }

  /** The types an element is of, the first to name it by first. */
  kindsOf(n: SNode): TypeInForce[] {
    let kinds = this.#kinds.get(n.ref);
    if (!kinds) {
      kinds = this.types.filter((t) => {
        if (!mayBe(t, n, this.snap)) return false;
        const d = aThing({ category: t.name, every: true });
        return matchDescription(this.snap, d, [n], undefined, this.mode === 'human').length > 0;
      });
      // Of two types told by the same roles, the one that is that role first (Table before Grid).
      const first = (t: TypeInForce) => t.def.roles.indexOf(n.role);
      kinds.sort((a, b) =>
        plain(a.def) && plain(b.def) && !own(a) && !own(b) && a.def.roles.length === b.def.roles.length
          ? first(a) - first(b)
          : 0,
      );
      this.#kinds.set(n.ref, kinds);
    }
    return kinds;
  }

  /** The things that call an element by its type and name, or by its look, best first. */
  calls(n: SNode, names = namesOf(n)): Called[] {
    return this.kindsOf(n).flatMap((t): Called[] =>
      t.def.look
        ? [{ thing: say(t.name), type: t.name, by: 'look' }]
        : names.map((text) => ({ thing: say(t.name, text), type: t.name, by: 'name' })),
    );
  }

  /** What calls an element by its type and name alone, when it finds just that one. */
  plainly(n: SNode, names?: string[]): Called | undefined {
    return this.calls(n, names).find((c) => {
      const refs = this.finds(c.thing);
      return refs.length === 1 && refs[0] === n.ref;
    });
  }
}

/** A type's element in a step's words: `the "Pay" Button`, `the Edit Button`. */
function say(type: string, text?: string): string {
  return ['the', ...(text === undefined ? [] : [quote(text)]), typeWord(type)].join(' ');
}

/** A type's name as the grammar writes it: Button, Tree Item. */
function typeWord(type: string): string {
  const same = type.toLowerCase();
  return stepDefinitions().words.find((w) => w.kind === 'type' && w.key.toLowerCase() === same)?.key ?? type;
}

/** The elements around one, from the nearest out, as far as the step's place reaches. */
function around(snap: Snapshot, n: SNode, scope?: SNode): SNode[] {
  const out: SNode[] = [];
  for (let up = n.parent; up && out.length < CONTAINERS; ) {
    const p = snap.byRef.get(up);
    if (!p || p.ref === scope?.ref || /^(body|html)$/.test(p.tag)) break;
    if (p.role && !/^(generic|none|presentation|document)$/.test(p.role)) out.push(p);
    else if (p.el.matches?.('[class], [id], form, fieldset')) out.push(p);
    up = p.parent;
  }
  return out;
}

/** Where a neighbour stands, in the place word a step says it with. */
function placeWord(n: Box, of: Box): string | undefined {
  const across = Math.min(n.x + n.w, of.x + of.w) - Math.max(n.x, of.x) > 0;
  const level = Math.min(n.y + n.h, of.y + of.h) - Math.max(n.y, of.y) > 0;
  if (level && of.x + of.w <= n.x + 1) return 'right of';
  if (level && n.x + n.w <= of.x + 1) return 'left of';
  if (across && of.y + of.h <= n.y + 1) return 'below';
  if (across && n.y + n.h <= of.y + 1) return 'above';
  return undefined;
}

/** The named elements nearest to one, each with the place word between them. */
function neighbours(o: Naming, n: SNode, scope?: SNode): { word: string; thing: string }[] {
  if (!n.box) return [];
  const at = n.box;
  const far = (b: Box) =>
    Math.max(0, b.x - (at.x + at.w), at.x - (b.x + b.w)) +
    Math.max(0, b.y - (at.y + at.h), at.y - (b.y + b.h));
  const near = o.snap.nodes
    .filter(
      (x) =>
        x.box &&
        x.level === 'visible' &&
        (x.role === 'heading' || INTERACTIVE.has(x.role)) &&
        usable(oneLine(x.name)) &&
        !x.el.contains(n.el) &&
        !n.el.contains(x.el) &&
        (!scope || scope.el.contains(x.el)),
    )
    .sort((a, b) => far(a.box!) - far(b.box!))
    .slice(0, NEIGHBOURS);
  return near.flatMap((x) => {
    const word = placeWord(at, x.box!);
    const thing = word && o.plainly(x)?.thing;
    return word && thing ? [{ word, thing }] : [];
  });
}

/**
 * Name an element of a frame as a step would, in the place the step stands in. One outside the page's
 * Main Area, where a step that says no place does not look, is named on the whole page, and says so.
 */
export function nameElement(snap: Snapshot, n: SNode, opts: NamingOptions = {}): NamedElement {
  const o = new Naming(snap, opts);
  const all = o.main && !o.main.el.contains(n.el) ? snap.nodes.find((x) => x.tag === 'body') : undefined;
  if (!all) return nameBy(o, n, opts.scope);
  const at = nameBy(o, n);
  if (at.thing) return at;
  const whole = nameBy(new Naming(snap, { ...opts, scope: all }), n);
  return { ...whole, ...(whole.thing ? { thing: `${whole.thing} in the Default Context` } : {}) };
}

function nameBy(o: Naming, n: SNode, scope?: SNode): NamedElement {
  const { snap } = o;
  const calls = o.calls(n);
  const done = (thing: string, type: string, by: NamedElement['by']): NamedElement => ({
    thing,
    type: typeWord(type),
    by,
    tried: o.tried,
  });
  for (const c of calls) if (o.is(c.thing, n)) return done(c.thing, c.type, c.by);
  // The trusted keys, in their order, as the name match reads them in the mode in force.
  const keys = trusted()
    .trusted.map((k) => oneLine(n.el?.getAttribute?.(k)))
    .filter(usable)
    .map((v) => ({ thing: say('element', v), type: 'element' }));
  for (const c of keys) if (o.is(c.thing, n)) return done(c.thing, c.type, 'key');
  // What it is called, without its name where it has none: the parts a place can still narrow.
  const kinds = o.kindsOf(n);
  const bare = kinds.filter((t) => !t.def.textOnly).map((t) => ({ thing: say(t.name), type: t.name }));
  const some = [...calls, ...keys, ...(calls.length ? [] : bare)].filter((c) =>
    o.finds(c.thing).includes(n.ref),
  );
  for (const box of around(snap, n, scope)) {
    const holds = o.plainly(box, containerNames(snap, box));
    if (!holds) continue;
    // `in the "Orders" Tab` is a tab of the browser: what stands on a page's own is `of` it.
    const own = snap.file.kind === 'browser' && TABS.includes(typeWord(holds.type));
    const place = `${own ? 'of' : 'in'} ${holds.thing}`;
    for (const c of some.slice(0, 4))
      if (o.is(`${c.thing} ${place}`, n)) return done(`${c.thing} ${place}`, c.type, 'container');
  }
  for (const by of neighbours(o, n, scope))
    for (const c of some.slice(0, 2)) {
      const thing = `${c.thing} ${by.word} ${by.thing}`;
      if (o.is(thing, n)) return done(thing, c.type, 'neighbour');
    }
  // Its position, last. The only one of its kind needs none: `the Dialog`.
  for (const c of [...some, ...bare]) {
    const all = o.finds(c.thing);
    const i = all.indexOf(n.ref);
    if (i < 0) continue;
    const thing = all.length === 1 ? c.thing : c.thing.replace(/^the /, `the ${nth(i + 1)} `);
    if (o.is(thing, n)) return done(thing, c.type, 'position');
  }
  return { tried: o.tried };
}

/** A place in an order, in words: `1st`, `22nd`, `113th`. */
export const nth = (i: number): string => {
  const end = i % 100 > 10 && i % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][i % 10] ?? 'th');
  return `${i}${end}`;
};

/** What kind of thing an element is, in a step's words (Button, Dropdown, a project's own Toggle); undefined for none. */
export function typeOf(snap: Snapshot, n: SNode): string | undefined {
  const t = new Naming(snap, { mode: 'full' }).kindsOf(n)[0];
  return t && typeWord(t.name);
}

/**
 * What an element that is gone was called: the page moved on with the action, so nothing can be
 * tested. The first type its role alone tells, with the name a person saw.
 */
export function nameOfGone(role: string, name: string): string | undefined {
  const t = usable(oneLine(name)) && typesInOrder().find((x) => plain(x.def) && x.def.roles.includes(role));
  return t ? say(t.name, oneLine(name)) : undefined;
}

/**
 * The element a person means by a point on a page, or by the part of it clicked: the smallest thing
 * there with a role or a name, and the control it is a part of when it is one (the words on a button,
 * the picture in a link).
 */
export function pickedNode(
  snap: Snapshot,
  at: { ref: string } | { x: number; y: number },
): SNode | undefined {
  let n: SNode | undefined;
  if ('ref' in at) n = snap.byRef.get(at.ref);
  else {
    const there = ({ box: b }: SNode) =>
      !!b && at.x >= b.x && at.y >= b.y && at.x <= b.x + b.w && at.y <= b.y + b.h;
    const size = ({ box: b }: SNode) => b!.w * b!.h;
    n = snap.nodes
      .filter((x) => there(x) && x.level !== 'hidden' && (x.role || x.name))
      .sort((a, b) => size(a) - size(b))[0];
  }
  for (let up = n, far = 0; up && far < 6; up = up.parent ? snap.byRef.get(up.parent) : undefined, far++)
    if (INTERACTIVE.has(up.role) || up.role === 'heading') return up;
  // Nothing to work: the thing itself, or the nearest around it that says what it is.
  for (let up = n, far = 0; up && far < 4; up = up.parent ? snap.byRef.get(up.parent) : undefined, far++)
    if (up.text || (up.name && up.role !== 'generic')) return up;
  return n;
}

/** What a set of contexts leaves on a frame: the one element they name, or why there is none. */
type ContextFound = { scope?: SNode; in?: string } | { problem: string };

/**
 * The place a step's contexts give on a frame (`in the "Orders" Table:`, nested ones in turn): the
 * element the innermost names. A context that finds nothing there, or more than one, is said.
 */
export function contextIn(
  snap: Snapshot,
  contexts: string[],
  mode: 'human' | 'full' = 'human',
): ContextFound {
  let scope: SNode | undefined;
  let said: string | undefined;
  for (const line of contexts) {
    const target = contextTarget(line, snap.file.kind === 'browser');
    if (!target) continue;
    const q = thingQuery(target);
    const all = query(snap, scope ? within(`ref=${scope.ref}`, q) : q, { mode });
    const words = line.replace(/\s*:\s*$/, '');
    if (all.length !== 1)
      return { problem: `the context finds ${all.length || 'nothing'} on this page: ${words}` };
    scope = snap.node(all[0]!.ref);
    said = words;
  }
  return scope ? { scope, in: said } : {};
}

/** The thing a context line names, when the line is one (`in the "Orders" Table:`). */
function contextTarget(line: string, onPage: boolean): Description | undefined {
  let actions: ReturnType<typeof parseSentence>['actions'];
  try {
    // The browser, its tab or the app the place is in is the page itself here (`in the "Orders" Table in the "Alice" Browser:`).
    actions = parseSentence(line).actions.filter(
      (x) => !leadsAway(x) && !(onPage && x.word === 'in' && x.kind),
    );
  } catch {
    // The title of a named step, no sentence of the grammar.
    return undefined;
  }
  const a = actions.at(-1);
  return actions.length === 1 && a?.word === 'in' && a.target && !('it' in a.target) ? a.target : undefined;
}

/** What a person did to an element, for the step that says it. */
export type PickedAct = 'click' | 'fill' | 'select' | 'check' | 'uncheck' | 'press' | 'require';

const quote = (s: string) => JSON.stringify(s);

/** The step a person's act on a named thing is, as the grammar says it. */
export function stepSaying(act: PickedAct, thing: string, value = ''): string {
  switch (act) {
    case 'fill':
      return `enter ${quote(value)} into ${thing}`;
    case 'select':
      return `select ${quote(value)} from ${thing}`;
    case 'press':
      return `press ${quote(value || 'Enter')}`;
    case 'require':
      return `ensure ${thing} is visible`;
    // A box ticked or cleared was clicked.
    default:
      return `click ${thing}`;
  }
}

/** A member of a named thing, in a step's words: one described further goes in parentheses, for its own member to be meant. */
const memberSaid = (thing: string, member: string): string =>
  /^\w+ (?:"(?:[^"\\]|\\.)*" )?[A-Z][\w-]*(?: [A-Z][\w-]*)*$/.test(thing)
    ? `${thing}'s ${member}`
    : `(${thing})'s ${member}`;

/** The step that asks a list for its options: these at least, or exactly these in this order. */
export function optionsStep(thing: string, options: string[], exact: boolean, anyCase: boolean): string {
  const said = options.map((v) => (anyCase ? `'${v.replaceAll("'", '')}'` : quote(v)));
  return `ensure ${memberSaid(thing, 'options')} ${exact ? 'equal' : 'contain'} ${said.join(' and ')}`;
}

/** The step that asks the page for a likeness to the one kept under a name. */
export function likenessStep(name: string, atLeast = 70): string {
  return `ensure the ${quote(name.replaceAll('"', "'"))} Frozen Page's likeness is at least ${atLeast}`;
}

/** What a person most likely does with an element: type in a field, choose from a list, click a control, else look at it. */
export function likelyAct(n: SNode, type?: string): PickedAct {
  const can = (tag: string) => !!type && !!getCategory(type)?.tags?.includes(tag);
  if (/^(checkbox|radio|switch)$/.test(n.role)) return 'click';
  if (can('typeable') && n.tag !== 'select') return 'fill';
  if (can('choosable')) return 'select';
  return INTERACTIVE.has(n.role) ? 'click' : 'require';
}
