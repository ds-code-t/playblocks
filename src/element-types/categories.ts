// Element types: how a person names a kind of element, mapped to roles, a query, and the routes by
// which quoted words reach it.
//
// A type is a definition block as data: a node set in (the step's context), a node set out, so
// types nest (a query may name other types). It has:
// - what it is: roles, a CSS selector, a query, or variants (below), whose matches join in page order;
// - its names: its own, aliases, a declared plural (nothing guessed from a typed word);
// - its routes: how quoted words reach it, words first (on it, linked, shared box, flat run, column
//   band, row label, first cell, value beside, linked name, heading before, attributes, glyph, icon
//   name, picture);
// - a routing slot per comparison word (the words in front, contains, starts with, ends with,
//   matches): a query with $words in it; an empty slot uses the built-in meaning;
// - its settings: state looks, the hidden-name rule, the mouse path, where it looks.
// A type built on another places the built-in reference (principle 20): a variant
// `{ usual: 'checkbox' }` is "do the usual", carrying every setting of the referenced definition;
// a variant with `when` (or `unless`) is a conditional: use it only when that query holds on the
// page.
import { foundTwice, type SEVERITIES, type WAIT_FOR, type WHERE, WORD_SLOTS } from './typeparts.ts';
import {
  definitionOf,
  formByRule,
  type MemberDef,
  memberDef,
  type Members,
  plainOf,
  pluralOf,
  profilesInForce,
  readValue,
  wrongMembers,
} from '../lexicon/index.ts';
import { readFileSync } from 'node:fs';
import { definitionsInForce, PbError } from '../registry/index.ts';
import { CATALOG } from './catalog.ts';
import { stateRow } from './states.ts';
import { onBranchChange, treeTypes, treeValue } from './tree.ts';

/** The routes quoted words can take to an element of a type (words first). */
export const ROUTES = [
  'on it',
  // Its own words, but only when nothing else names it: a Cell with no column header above it.
  'on it without a header',
  'linked',
  'shared box',
  'flat run',
  'column band',
  // What stands in the title's own cell of a column header: what sorts or filters by the column.
  'in the header',
  // The value cells beside a row header, in a sideways table (a Cell is called by its column
  // header or its row header).
  'row band',
  'row label',
  // A row named by the text of its first cell, with no clue needed (a project's choice per type).
  'first cell',
  'value beside',
  'linked name',
  // A container called by the heading in front of it, which stands outside it.
  'heading before',
  'attributes',
  'glyph',
  'icon name',
  'picture',
] as const;
export type Route = (typeof ROUTES)[number];

/** The relations a type can read its own way, and the values each takes. */
const RELATION_SLOTS = ['in', 'near'] as const;
type RelationSlot = (typeof RELATION_SLOTS)[number];

type WordSlot = string;

/** One way a type matches: a reference to a built-in definition, or a query of its own. */
export interface Variant {
  /** A name for the branch ("depending on" picks verbs by it). Default: the reference or "own". */
  name?: string;
  /** "Do the usual": the built-in definition of this type, with every setting it carries. */
  usual?: string;
  /** The PlayBlocks version the reference was made against (pinned when set). */
  version?: string;
  /** Or a query of its own. */
  query?: string;
  /**
   * Or the find rule of another definition, by its path: a type (`dropdown`) or one of its variants
   * (`dropdown/searchable`, nested: `dropdown/multiselect/tag box`). Only the find rule is taken,
   * never the rest of the definition (a parent may use its variant's query). References are
   * followed through; one that comes back to itself is an error.
   */
  ref?: string;
  /** Use this variant only when this query matches something here (a conditional). */
  when?: string;
  /** Use this variant only when this query matches nothing here (the "else" of a conditional). */
  unless?: string;
  /** Keep only what also matches this query (AND). */
  keep?: string;
  /**
   * Verbs this variant does its own way ("depending on" the matched variant): verb to a
   * step sentence (`run "<key>"` runs a flow or step by key); "usual" hands back to the default.
   */
  verbs?: Record<string, string>;
  /** Tags it adds to its parent's: a variant keeps every tag of its parent and may add, never remove. */
  tags?: string[];
  /**
   * A variant is a named sub-definition, a map of the same slots as its type. Its find rule
   * (`query`, or roles/css) tells its elements; every other slot it sets overrides the type's for
   * the elements it matched (states, word meanings, routes, verbs).
   */
  roles?: string[];
  css?: string;
  states?: Record<string, string>;
  /** Its members said its own way, or more of them, as on a type. */
  members?: Members;
  words?: Partial<Record<WordSlot, string>>;
  /** What `of` means with this variant as the whole, as on a type. */
  of?: Record<string, string>;
  /** How a relation reads with this variant, as on a type. */
  relations?: Partial<Record<RelationSlot, string>>;
  routes?: Route[];
  hiddenNames?: boolean;
  /** One of the grammar's path adverbs (`straight` when unset), checked as the type loads. */
  mousePath?: string;
  /**
   * Sub-definitions: how each library builds this shape (a native select, an ARIA
   * combobox), matched by themselves and never named in steps. Their find rules join to make the
   * variant's when it has none of its own.
   */
  variants?: Variant[] | Record<string, Variant>;
}

/** A list of variants, or a map of them by name (definitions as maps). */
export type Variants = Variant[] | Record<string, Variant>;

/** Variants as a list, a map's keys becoming their names (sub-definitions too). */
export function variantList(v: Variants | undefined): Variant[] {
  if (!v) return [];
  const list = Array.isArray(v) ? v : Object.entries(v).map(([name, d]) => ({ ...d, name: d.name ?? name }));
  return list.map((x) => (x.variants ? { ...x, variants: variantList(x.variants) } : x));
}

export interface Category {
  /** What a person calls this kind of element, in a sentence. */
  about?: string;
  /** A step that names one. */
  example?: string;
  /** ARIA roles that match. Empty means any role. */
  roles: string[];
  /**
   * What "wait for" means for this type (the whole defines it): until it appears
   * (the default) or until it is gone (Loading's built-in definition).
   */
  waitFor?: (typeof WAIT_FOR)[number];
  /** Optional CSS selector alternative (for projects with custom widgets). */
  css?: string;
  /** Match only by text (any element). */
  textOnly?: boolean;
  /**
   * Of two its rule finds, one in the other, only the inner one is of the type: for a rule that guesses
   * by a piece of a class, which finds the parts of a thing and what is round it too (`toast`,
   * `toast-body`). Without it each element the rule finds is one, also in another of its type.
   */
  innermost?: boolean;
  /**
   * What is drawn round one of the type, as a CSS selector, and is that same one: the inner one is it,
   * whichever of the two is found (a grid's frame round its table). Round none, it is one itself.
   */
  round?: string;
  /**
   * A query (AND, OR, NOT, >>, colours, named selectors) that finds this kind of element.
   * Set either query or roles/css, not both; roles and css are shorthand for a simple query.
   */
  query?: string;
  /**
   * The unrestricted query (two queries per definition): what may also find
   * this kind of element outside human mode, using what a person cannot see (an aria-label, a test
   * id, any attribute). Human mode uses only the type's own (human) query; a sentence that starts
   * `under the hood, …` may use this one too.
   */
  unrestricted?: string;
  /**
   * Variants: a list or a map of named sub-definitions. When the type has no
   * find rule of its own, their find rules join in page order (references to built-ins and queries
   * of its own). When it has one, they narrow it: each tells a kind of the type's elements, and the
   * one an element matched first brings its own slots (states, words, routes, verbs) with it.
   */
  variants?: Variant[];
  /**
   * Where to look: here only (the current frame or context), or anywhere
   * on the page (start here, work outwards to the top document, then every other frame and shadow
   * root; the step returns to where it was afterwards).
   */
  where?: (typeof WHERE)[number];
  /** Other names for the same type (Text box for Textbox). */
  aliases?: string[];
  /** Its declared plural (Checkboxes; nothing is guessed from a typed word). */
  plural?: string;
  /**
   * A person confirmed its word forms: a plural the dictionary had to guess is
   * marked unsure by the save check until then.
   */
  formsConfirmed?: boolean;
  /**
   * How this type shows a state, when not the standard way: a CSS
   * selector per state name, e.g. { required: '.is-required', invalid: '.has-error' }.
   */
  states?: Record<string, string>;
  /**
   * Names a person cannot see (an icon button's aria-label) count in human mode for this type
   * (only when a profile says so). Off by default; on for the look-named
   * buttons and icons of the catalog, and the run log says what named them.
   */
  hiddenNames?: boolean;
  /**
   * The path the mouse takes to this type of element when a step does not say: one of the grammar's
   * path adverbs (`straight` when unset), checked as the type loads. A menu item goes horizontally,
   * so a submenu stays open on the way.
   */
  mousePath?: string;
  /**
   * The parts it names, read off it with a possessive (`the "Email" Textbox's label`), each by how
   * it is read: a query for the text of what it finds inside the element (`status: 'css=.status'`),
   * or a whole definition (`MemberDef`). A type keeps the members of the type it is a kind of, and
   * may say one its own way.
   */
  members?: Members;
  /**
   * What the conversion `value` gives for this type, where the usual order does not say it (what is
   * in the field now, then its accessibility value, then the text on it): `field` (what is typed or
   * chosen), `checked` (ticked or not), `text` (the words on it) or `attribute:<name>`.
   */
  value?: string;
  /** What the conversions `text` and `content` give for this type, said in the same way. Unset: the words on it. */
  text?: string;
  /** How quoted words reach it, in order (words first). Unset: the built-in's, else "on it". */
  routes?: Route[];
  /**
   * The type whose name it goes by, when it is called by what it is in: the words in front of a
   * Dropdown Selection name its Dropdown. Its own words then say only what it holds.
   */
  namedBy?: string;
  /** A routing block per comparison word: a query in which $words stands for the quoted words. */
  words?: Partial<Record<WordSlot, string>>;
  /**
   * What `of` means with this type as the whole (`of` is for belonging, defined by the whole): per
   * part type, how a part belongs to it: `builtin:label` (the label tied to it), `builtin:header`
   * (the column header above it), `builtin:parent`, `builtin:child`, `builtin:ancestor` and
   * `builtin:descendant` (what holds it, or is inside it, directly or however far), `in` (inside
   * it). A part type the whole does not name falls back to `in`.
   */
  of?: Record<string, string>;
  /**
   * How a relation reads with this type (one rule: the whole owns the word). `in`, owned by the whole
   * on its right: `opens` takes what it opens too (`aria-controls`, `aria-owns`: a menu drawn
   * elsewhere on the page is in its Combobox). `near`, owned by the thing on its left: how close
   * counts, in pixels between centres (`300`; unset 200).
   */
  relations?: Partial<Record<RelationSlot, string>>;
  /**
   * The type it is a kind of: it carries that type's tags and reads its slots where it sets none.
   * Unset: `element`, anything on a screen. What does not live on a screen (a row of stored data)
   * says `thing`, the root, and so does not carry `placed`.
   */
  base?: string;
  /**
   * Its tags, from the tag library in force (the grammar's, a profile adding its own): what can be
   * asked of it and done to it. A word that needs a tag fits only a type carrying it (`drag` needs
   * `draggable`, `checked` needs `checkable`); a tag says the question makes sense for the type,
   * never that it holds for an element. A tag may do a verb its own way, after the type's own. A
   * type keeps the tags of its base, and a variant those of its type; each may add more.
   */
  tags?: string[];
  /** Named by its look: an icon meaning (`ICON_MEANINGS`: menu, more, close, ...). */
  look?: string;
  /**
   * Whole class tokens (any case) that show the look on an element that is in fact a button (Close
   * Button counts a whole `x` class on a real button; never `x` as a prefix, as Ext JS's `x-tool`,
   * and never on things that are not buttons).
   */
  lookTokens?: string[];
  /** Path fingerprints (svgFingerprint) that mean this type in an app (a profile sets them). */
  fingerprints?: string[];
  /** The severity it stands for (Error, Warning, Info, Success; banners and icons). */
  severity?: (typeof SEVERITIES)[number];
  /** Elements with no words of their own (an icon button). */
  wordless?: boolean;
  /** Named only through a column header (Column: the value cells under it). */
  columnOnly?: boolean;
  /** A copy's short history (principle 20): copied from which definition, which version, when. */
  copied?: { from: string; version: string; at: string };
  /**
   * Verbs the type does its own way, as a variant's: verb to a step sentence in
   * which `it` is the element (`run "<key>"` runs a flow or step by key). A matched variant's verb comes first.
   */
  verbs?: Record<string, string>;
  /** A built-in profile or profile it came from (logged when it decides a find). */
  pack?: string;
}

let version: string | undefined;
/** The installed PlayBlocks version, stamped on references (principle 20). */
export function catalogVersion(): string {
  if (process.env.PLAYBLOCKS_VERSION_OVERRIDE) return process.env.PLAYBLOCKS_VERSION_OVERRIDE;
  if (version) return version;
  try {
    version = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
      .version as string;
  } catch {
    version = '0.0.0';
  }
  return version;
}

/**
 * The plural of a type name that declares none (box -> boxes, entry -> entries, button -> buttons):
 * its last word by the usual rules, as the grammar makes it.
 */
export function suggestPlural(name: string): string {
  return name.trim().replace(/\S+$/, (w) => formByRule(w, 'plural'));
}

/** The query a category stands for: its own query, or its roles/css written as one. */
export function categoryQuery(cat: Category): string | undefined {
  if (cat.query) return cat.query;
  if (cat.css) return `css=${cat.css}`;
  if (cat.roles.length) return cat.roles.map((r) => `role=${r}`).join(' OR ');
  return undefined;
}

const builtins: Record<string, Category> = CATALOG;

/**
 * Older built-in definitions kept so a reference pinned to a version always resolves (principle 20).
 * Only this version is shipped so far.
 */
const shipped = new Map<string, Record<string, Category>>();

const custom = new Map<string, Category>();
/**
 * Types from the profile in force: the most specific layer, above the project's own
 * top-level definitions (lookup goes app, profile, project, built-ins; docs/plan.md, "Profiles").
 */
const profileTypes = new Map<string, Category>();
/**
 * Types the profile in force deleted ("deleted so it is not there at all"): no
 * layer below gives them while that profile is in force.
 */
const profileRemoved = new Set<string>();

/** Put the profile's deleted types in force, replacing the set before. */
/**
 * The types the built-in profile tree's branch in force defines: browser, a browser,
 * desktop or a system, over the catalog (global) and under the project's own.
 */
const branchTypes = new Map<string, Category>();
function refreshBranchTypes(): void {
  branchTypes.clear();
  for (const { node, types } of treeTypes())
    for (const [n, def] of Object.entries(types))
      branchTypes.set(key(n), {
        roles: [],
        ...def,
        ...(def.variants ? { variants: variantList(def.variants as Variants) } : {}),
        pack: `built-in profile ${node}`,
      } as Category);
  index = undefined;
}
onBranchChange(refreshBranchTypes);

export function setProfileRemoved(names: string[]): void {
  profileRemoved.clear();
  for (const n of names) profileRemoved.add(key(n));
  index = undefined;
}

function key(name: string): string {
  // Spaces collapse to one and an underscore counts as a space; a dash stays.
  return name.trim().toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ');
}

/** Every name a type answers to: its own, its aliases, and each one's plural (declared or suggested). */
function namesOf(own: string, c: Category): { singular: string[]; plural: string[] } {
  const singular = [own, ...(c.aliases ?? [])].map(key);
  const plural = singular.map((n, i) => key(i === 0 && c.plural ? c.plural : suggestPlural(n)));
  return { singular, plural };
}

let index: Map<string, { own: string; plural: boolean }> | undefined;

/** A type's name as a step writes it: each word with a capital (`sort control` is `Sort Control`). */
export const titled = (own: string): string =>
  own
    .split(' ')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

/**
 * Name -> type, rebuilt when a project registers a type. A source higher up gives its own definition
 * of a type (the same name), never another type's name: one name is one definition, so a name (an
 * alias, a plural) that two types answer to is refused here, as the set that brings it loads.
 */
function names(): Map<string, { own: string; plural: boolean }> {
  // The types in force are those of the profile where one is looked up.
  definitionsInForce();
  if (index) return index;
  const m = new Map<string, { own: string; plural: boolean }>();
  const sources = [Object.entries(builtins), branchTypes, custom, profileTypes];
  const live = (own: string) => !profileRemoved.has(own);
  // Each type in force by its own name, its definition the highest source's.
  const inForce = new Map<string, Category>();
  for (const src of sources) for (const [k, c] of src) if (live(k)) inForce.set(k, c);
  for (const [own, c] of inForce) {
    const n = namesOf(own, c);
    const put = (x: string, plural: boolean) => {
      const had = m.get(x);
      if (had && had.own !== own)
        throw new PbError(
          'E_INPUT',
          `"${titled(x)}" names two element types, ${titled(had.own)} and ${titled(own)}: one name is one definition`,
          {
            possibleCause:
              "this may be because an alias or a plural of one type is another type's name or alias; an alias is the same type under another name, and two types are two definitions (make one a variant of the other to match both)",
          },
        );
      m.set(x, { own, plural });
    };
    for (const x of n.singular) put(x, false);
    for (const x of n.plural) if (!n.singular.includes(x)) put(x, true);
  }
  index = m;
  return m;
}

/** Put a set of types in force, or leave the one before in force when its names clash. */
function refusingClashes(undo: () => void): void {
  index = undefined;
  try {
    names();
  } catch (e) {
    undo();
    index = undefined;
    throw e;
  }
}

/**
 * Register or override a category, for example registerCategory('Card', { roles: [], css: '.card' }).
 * With aliases, a declared plural, routes, word slots, and variants (references and queries).
 */
/**
 * What an element type name may hold: it starts with a capital; letters,
 * digits, underscores and dashes after the first letter; spaces between words; no dots, slashes,
 * apostrophes or other punctuation; a lone `I` is the actor, never a type. (Each word starting with a
 * capital is the rule for new names; names already written with a small second word still load.)
 */
export function checkTypeName(name: string): void {
  const n = name.trim();
  if (n === 'I') throw new PbError('E_INPUT', 'a type cannot be called "I": a lone I is the actor of a step');
  if (!/^[A-Z][A-Za-z0-9_-]*(?: [A-Za-z0-9][A-Za-z0-9_-]*)*$/.test(n))
    throw new PbError('E_INPUT', `"${name}" is not a type name`, {
      possibleCause:
        'this may be because a type name starts with a capital and holds only letters, digits, underscores, dashes and single spaces between words (no dots, slashes, apostrophes or other punctuation)',
    });
}

/** What finds a type's elements: a query, roles, CSS or variants; a type found by its text alone has none of them. */
const ruled = (d: Record<string, unknown>): boolean =>
  typeof d.query === 'string' ||
  Array.isArray(d.variants) ||
  (!!d.variants && typeof d.variants === 'object') ||
  typeof d.css === 'string' ||
  (Array.isArray(d.roles) && d.roles.length > 0) ||
  !!d.textOnly;

/**
 * Whether a definition given for a type says nothing of what it finds, and has to: only the two types
 * that are anything at all (Thing, Element) have no rule to give.
 */
export function lacksRule(name: string, def: unknown): boolean {
  const shipped = builtinCategory(name);
  return (
    !ruled((def ?? {}) as Record<string, unknown>) &&
    !(shipped && !ruled(shipped as unknown as Record<string, unknown>))
  );
}

export function registerCategory(
  name: string,
  input: Omit<Category, 'roles' | 'variants'> & { roles?: string[]; variants?: Variants },
): void {
  const cat = { ...input, ...(input.variants ? { variants: variantList(input.variants) } : {}) } as Omit<
    Category,
    'roles'
  > & { roles?: string[] };
  const twice = foundTwice(cat as Record<string, unknown>);
  if (twice) throw new PbError('E_INPUT', `category "${name}": ${twice}`);
  checkVariants(name, cat.variants ?? []);
  checkSlots(name, cat);
  const had = custom.get(key(name));
  custom.set(key(name), {
    ...cat,
    roles: cat.roles ?? [],
    ...(cat.plural ? { plural: key(cat.plural) } : {}),
  });
  refusingClashes(() => (had ? custom.set(key(name), had) : custom.delete(key(name))));
}

/** Each variant has a find rule: a reference, a query, roles or css, or sub-definitions that do. */
function checkVariants(name: string, vs: Variant[]): void {
  for (const v of vs) {
    if (!v.usual && !v.ref && !v.query && !v.roles?.length && !v.css && !v.variants)
      throw new PbError(
        'E_INPUT',
        `category "${name}": each variant has a find rule (a reference with usual, a query, roles or css)`,
      );
    if (v.usual && !builtins[key(v.usual)] && !custom.has(key(v.usual)) && !builtinOf(v.usual))
      throw new PbError('E_INPUT', `category "${name}" refers to "${v.usual}", which is no element type`);
    const twice = foundTwice(v as Record<string, unknown>);
    if (twice) throw new PbError('E_INPUT', `category "${name}", variant ${v.name ?? '?'}: ${twice}`);
    checkSlots(`${name}, variant ${v.name ?? '?'}`, v);
    if (v.variants) checkVariants(name, variantList(v.variants));
  }
}

/** What a type may say it gives as its value or its text. */
const GIVES = /^(?:field|checked|text|attribute:[\w:-]+)$/;

/**
 * A definition's slots are the known ones: a word slot by another name is a typo. Its state slots
 * are state words of the grammar in force, which the loader checks there (`checkType` in
 * src/steps/tags.ts): no list of states is kept here to check against.
 */
function checkSlots(
  name: string,
  d: {
    states?: Record<string, string>;
    members?: unknown;
    value?: unknown;
    text?: unknown;
    words?: Record<string, unknown>;
    relations?: Record<string, string>;
    tags?: unknown;
    base?: unknown;
    namedBy?: unknown;
    routes?: readonly string[];
  },
): void {
  for (const r of d.routes ?? [])
    if (!(ROUTES as readonly string[]).includes(r))
      throw new PbError('E_INPUT', `category "${name}": unknown route "${r}"`, { candidates: [...ROUTES] });
  for (const [r, v] of Object.entries(d.relations ?? {})) {
    if (!(RELATION_SLOTS as readonly string[]).includes(r))
      throw new PbError('E_INPUT', `category "${name}": "${r}" is not a relation a type reads its own way`, {
        candidates: [...RELATION_SLOTS],
      });
    if (r === 'in' && v !== 'opens')
      throw new PbError('E_INPUT', `category "${name}": in is "opens" (what it opens is in it too)`);
    const near = r === 'near' ? readValue(v, 'number') : undefined;
    if (near && !(near.ok && (near.plain as number) >= 0))
      throw new PbError('E_INPUT', `category "${name}": near is a distance in pixels (300)`);
  }
  // What PlayBlocks says of a member of its own (`alone`, `changes`) is no part a file may hold of another.
  const ours = builtinCategory(name)?.members ?? {};
  const given = d.members && typeof d.members === 'object' ? Object.entries(d.members) : undefined;
  const same = ([k, m]: [string, unknown]) => JSON.stringify(m) === JSON.stringify(ours[k]);
  const members = given ? Object.fromEntries(given.filter((e) => !same(e))) : d.members;
  const wrong = members === undefined ? undefined : wrongMembers(members, 'thing');
  if (wrong) throw new PbError('E_INPUT', `category "${name}": ${wrong}`);
  for (const part of ['value', 'text'] as const)
    if (d[part] !== undefined && !(typeof d[part] === 'string' && GIVES.test(d[part])))
      throw new PbError(
        'E_INPUT',
        `category "${name}": its ${part} is field, checked, text or attribute:<name>`,
      );
  if (
    d.tags !== undefined &&
    (!Array.isArray(d.tags) || d.tags.some((x) => typeof x !== 'string' || !x.trim()))
  )
    throw new PbError('E_INPUT', `category "${name}": tags is a list of tag names`);
  if (d.base !== undefined && (typeof d.base !== 'string' || !names().has(key(d.base))))
    throw new PbError('E_INPUT', `category "${name}": its base "${String(d.base)}" is no element type`, {
      possibleCause:
        'this may be because the base is the type it is a kind of (element when unset; thing for what does not live on a screen)',
    });
  // Called by another type's name, which has a name of its own in the end.
  for (let by = d.namedBy, up = 0; by !== undefined; up++) {
    const own = typeof by === 'string' ? names().get(key(by))?.own : undefined;
    if (!own || own === key(name) || up > 8)
      throw new PbError(
        'E_INPUT',
        `category "${name}": namedBy is the type whose name it goes by, and "${String(by)}" is ${own ? 'called by this one' : 'no element type'}`,
      );
    by = rawOf(own)?.namedBy;
  }
  for (const w of Object.keys(d.words ?? {}))
    if (!WORD_SLOTS.includes(w))
      throw new PbError('E_INPUT', `category "${name}": unknown comparison word "${w}"`, {
        candidates: [...WORD_SLOTS],
      });
}

/** A built-in by any of its names (aliases included), never a project's. */
function builtinOf(name: string, at?: string): Category | undefined {
  const k = key(name);
  const from = at && at !== catalogVersion() ? shipped.get(at) : undefined;
  const table = from ?? builtins;
  if (table[k]) return table[k];
  for (const [own, c] of Object.entries(table)) if (namesOf(own, c).singular.includes(k)) return table[own];
  return undefined;
}

/** Whether a conditional variant applies: a callback that runs a query here (page or snapshot). */
type Holds = (query: string) => boolean;

/** The variants that apply (conditionals checked with holds; without it, every variant counts). */
export function activeVariants(c: Category, holds?: Holds): Variant[] {
  return (c.variants ?? []).filter((v) => {
    if (!holds) return true;
    if (v.when && !holds(v.when)) return false;
    if (v.unless && holds(v.unless)) return false;
    return true;
  });
}

/** What any of some find rules finds, as one rule. */
function anyOf(rules: (string | undefined)[]): string | undefined {
  const said = rules.filter((r) => !!r);
  return said.length > 1 ? said.map((r) => `(${r})`).join(' OR ') : said[0];
}

/**
 * A type with its references folded in: one query (variants in page order, each with its keep),
 * and the settings of the first reference unless the type sets its own (CS 36: a reference carries
 * every setting: state looks, the hidden-name rule, the mouse path, routes, word slots).
 */
function resolved(c: Category, holds?: Holds, seen = new Set<Category>()): Category {
  if (!c.variants?.length) return c;
  // A type with a find rule of its own: its variants narrow it, they do not join.
  if (categoryQuery({ ...c, variants: undefined })) return c;
  if (seen.has(c)) throw new PbError('E_INPUT', 'element types refer to each other in a loop');
  seen.add(c);
  const parts: string[] = [];
  const own = categoryQuery({ ...c, variants: undefined });
  if (own) parts.push(own);
  let base: Category | undefined;
  for (const v of activeVariants(c, holds)) {
    let q: string | undefined;
    if (v.usual) {
      const b = builtinOf(v.usual, v.version);
      if (!b) throw new PbError('E_INPUT', `the reference "${v.usual}" is no built-in element type`);
      const r = resolved(b, holds, seen);
      base ??= r;
      q = categoryQuery(r);
    } else q = variantFind(v, holds, seen);
    if (!q) continue;
    parts.push(v.keep ? `(${q}) AND (${v.keep})` : q);
  }
  const query = anyOf(parts);
  const from: Partial<Category> = base ?? {};
  return {
    roles: [],
    ...(query ? { query } : {}),
    variants: c.variants,
    where: c.where ?? from.where,
    ...(c.aliases ? { aliases: c.aliases } : {}),
    ...(c.plural ? { plural: c.plural } : {}),
    ...(from.states || c.states ? { states: { ...from.states, ...c.states } } : {}),
    ...(from.members || c.members ? { members: { ...from.members, ...c.members } } : {}),
    ...((c.value ?? from.value) ? { value: c.value ?? from.value } : {}),
    ...((c.text ?? from.text) ? { text: c.text ?? from.text } : {}),
    ...((c.hiddenNames ?? from.hiddenNames) !== undefined
      ? { hiddenNames: c.hiddenNames ?? from.hiddenNames }
      : {}),
    ...((c.mousePath ?? from.mousePath) ? { mousePath: c.mousePath ?? from.mousePath } : {}),
    ...((c.routes ?? from.routes) ? { routes: c.routes ?? from.routes } : {}),
    ...((c.namedBy ?? from.namedBy) ? { namedBy: c.namedBy ?? from.namedBy } : {}),
    ...(from.words || c.words ? { words: { ...from.words, ...c.words } } : {}),
    ...((c.look ?? from.look) ? { look: c.look ?? from.look } : {}),
    ...((c.severity ?? from.severity) ? { severity: c.severity ?? from.severity } : {}),
    ...(c.fingerprints ? { fingerprints: c.fingerprints } : {}),
    ...(c.pack ? { pack: c.pack } : {}),
  };
}

/**
 * The definition in force for a type, by source, lowest to highest: PlayBlocks' default profile
 * (the built-ins), the project's default profile (its own top-level types), the profile in force. What
 * the built-in profiles a page switches on add to it stands apart, by the page (`countMarkers`).
 */
function rawOf(own: string): Category | undefined {
  return profileTypes.get(own) ?? custom.get(own) ?? branchTypes.get(own) ?? builtins[own];
}

/** Every source's definition of a type, most specific source first, with the source's name. */
function sourcesOf(own: string): { c: Category; from: string }[] {
  const out: { c: Category; from: string }[] = [];
  const p = profileTypes.get(own);
  if (p) out.push({ c: p, from: p.pack ?? 'the profile in force' });
  const c = custom.get(own);
  if (c) out.push({ c, from: "the project's default profile" });
  const t = branchTypes.get(own);
  if (t) out.push({ c: t, from: t.pack! });
  if (builtins[own]) out.push({ c: builtins[own], from: "PlayBlocks' default profile" });
  return out;
}

/**
 * Every source's definition of a type in force now, most specific first (the effective view of a
 * profile): which layer each came from and its definition as written.
 */
export function typeSources(name: string): { from: string; def: Category }[] {
  const hit = names().get(key(name));
  return hit ? sourcesOf(hit.own).map(({ c, from }) => ({ from, def: c })) : [];
}

/**
 * The type PlayBlocks ships under a name, as it is written: its references not followed and nothing
 * folded in, whatever the project says over it. One that only a built-in profile ships is that one's.
 */
export function shippedType(name: string): Record<string, unknown> | undefined {
  const ours = builtins[key(name)] ?? branchTypes.get(key(name));
  if (!ours) return undefined;
  const { pack: _p, roles, ...rest } = structuredClone(ours);
  return { ...(roles?.length ? { roles } : {}), ...rest };
}

/** The variants of a type built on one PlayBlocks ships: that one, then its own find rule beside it. */
export function builtOn(usual: string, own: { query?: string; keep?: string } = {}): Variant[] {
  const keep = own.keep ? { keep: own.keep } : {};
  return [{ usual, ...keep }, ...(own.query ? [{ query: own.query, ...keep }] : [])];
}

/**
 * A type's parts as the registry holds them: one built on a type PlayBlocks ships (`usual`) is a variant
 * of it, and `keep` narrows its own query.
 */
export function typeOf(parts: Record<string, unknown>): Partial<Category> {
  const { usual, keep, ...own } = parts as Partial<Category> & { usual?: string; keep?: string };
  if (usual) {
    const { query, variants, ...rest } = own;
    return { ...rest, variants: [...builtOn(usual, { query, keep }), ...variantList(variants)] };
  }
  return own.query && keep ? { ...own, query: `(${own.query}) AND (${keep})` } : own;
}

/** A type's parts as a file keeps them: each reference to a type PlayBlocks ships says the version it was made against. */
export function keptType(parts: Record<string, unknown>): Record<string, unknown> {
  // What is no variant stays as it is: the check of the kind says so.
  const stamp = (x: unknown): unknown => {
    if (!x || typeof x !== 'object') return x;
    const v = x as Record<string, unknown>;
    return {
      ...v,
      ...(v.usual && !v.version ? { version: catalogVersion() } : {}),
      ...(v.variants ? { variants: each(v.variants) } : {}),
    };
  };
  const each = (vs: unknown): unknown =>
    Array.isArray(vs)
      ? vs.map(stamp)
      : vs && typeof vs === 'object'
        ? Object.fromEntries(Object.entries(vs).map(([k, x]) => [k, stamp(x)]))
        : vs;
  const own = parts.usual ? (typeOf(parts) as Record<string, unknown>) : parts;
  return own.variants ? { ...own, variants: each(own.variants) } : own;
}

/** A variant's find rule as one query: its own, its reference's, or its sub-definitions' joined. */
/** The references being followed now, to stop a loop (a find rule that leads back to itself). */
const refStack: string[] = [];

/** The find rule a reference names: a type's whole query, or one variant's find rule. */
function refFind(ref: string, holds?: Holds): string | undefined {
  const flat = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const segs = ref
    .split('/')
    .map((x) => x.trim())
    .filter(Boolean);
  const k = segs.map(flat).join('/');
  if (refStack.includes(k))
    throw new PbError(
      'E_INPUT',
      `element types refer to each other in a loop: ${[...refStack, k].join(' → ')}`,
      {
        possibleCause:
          "this may be because a variant's find rule refers back to the type or variant that refers to it",
      },
    );
  refStack.push(k);
  try {
    const [type, ...path] = segs;
    const hit = type ? names().get(key(type)) : undefined;
    const raw = hit ? rawOf(hit.own) : undefined;
    if (!raw) throw new PbError('E_INPUT', `the reference "${ref}" names no element type`);
    if (!path.length) return categoryQuery(resolved(raw, holds));
    let vs = raw.variants ?? [];
    let node: Variant | undefined;
    for (const seg of path) {
      const at = vs.findIndex((x, n) => flat(variantName(x, n)) === flat(seg));
      if (at < 0)
        throw new PbError('E_INPUT', `the reference "${ref}" names no variant "${seg}"`, {
          candidates: vs.map((x, n) => variantName(x, n)),
        });
      node = vs[at];
      vs = variantList(node.variants) ?? [];
    }
    return variantFind(node!, holds);
  } finally {
    refStack.pop();
  }
}

export function variantFind(v: Variant, holds?: Holds, seen = new Set<Category>()): string | undefined {
  let q: string | undefined;
  if (v.ref) q = refFind(v.ref, holds);
  else if (v.usual) {
    const b = builtinOf(v.usual, v.version);
    q = b ? categoryQuery(resolved(b, holds, seen)) : undefined;
  } else
    q =
      v.query ??
      categoryQuery({ roles: v.roles ?? [], ...(v.css ? { css: v.css } : {}) }) ??
      anyOf(
        activeVariants({ roles: [], variants: variantList(v.variants) }, holds).map((x) =>
          variantFind(x, holds, seen),
        ),
      );
  if (!q) return undefined;
  return v.keep ? `(${q}) AND (${v.keep})` : q;
}

/** Each rule PlayBlocks ships a type with, as it is written: one that a copy leaves as it was is still that rule. */
const SHIPPED_RULES = new Set(
  Object.values(builtins).map((b) => categoryQuery({ ...b, variants: undefined })),
);

/**
 * What a project or a profile says itself that a type is found by: its rule without what it takes over from a type
 * PlayBlocks ships (a reference to one, a rule a copy leaves as it was), but where that one is the page itself.
 * Undefined where it says nothing itself, and of a type PlayBlocks ships.
 */
export function ownRule(type: string): string | undefined {
  const isOwn = (own: string) => profileTypes.has(own) || custom.has(own);
  const isPage = (name: string) => !!builtinOf(name)?.tags?.includes('context');
  const said = (v: Variant): string | undefined => {
    const [of] = v.ref?.split('/') ?? [];
    const rule = categoryQuery({ ...v, roles: v.roles ?? [], variants: undefined });
    if (v.usual) return isPage(v.usual) ? variantFind(v) : undefined;
    if (of) return isOwn(names().get(key(of))?.own ?? '') || isPage(of) ? variantFind(v) : undefined;
    if (rule) return SHIPPED_RULES.has(rule) ? undefined : variantFind(v);
    const all = anyOf(variantList(v.variants).map(said));
    return all && v.keep ? `(${all}) AND (${v.keep})` : all;
  };
  const own = names().get(key(type))?.own ?? '';
  return isOwn(own) ? said(rawOf(own) as Variant) : undefined;
}

/** Which kind of slot a lookup asks for: a state's meaning or a comparison word's. */
type SlotKind = 'states' | 'members' | 'words' | 'of' | 'relations';

/**
 * One layered slot lookup: the matched variant, then the type, then the default
 * element (the base, the type named Element), each level by source (the project's edits of a
 * loaded profile, the loaded profile, the project's default profile, PlayBlocks' default profile).
 * The more specific level wins; within it the higher source; an empty slot falls through. Undefined:
 * the built-in meaning.
 */
/** A slot's entry by its key, in any case (`of` is looked up by a part type's name, `Label` or `label`). */
function inSlot(m: Record<string, string> | undefined, slot: string): string | undefined {
  if (!m) return undefined;
  if (m[slot] !== undefined) return m[slot];
  const k = Object.keys(m).find((x) => x.toLowerCase() === slot.toLowerCase());
  return k === undefined ? undefined : m[k];
}

export function slotOf(
  type: string | undefined,
  kind: SlotKind,
  slot: string,
  variant?: string,
): { value: string; from: string } | undefined {
  const own = type ? names().get(key(type))?.own : undefined;
  const levels: { own: string; variant?: string }[] = [];
  if (own) {
    if (variant) levels.push({ own, variant });
    levels.push({ own });
  }
  for (const b of own ? basesOf(own) : [DEFAULT_BASE, ROOT]) levels.push({ own: b });
  for (const lv of levels)
    for (const { c, from } of sourcesOf(lv.own)) {
      if (lv.variant) {
        const vs = c.variants ?? [];
        const k = vs.findIndex((v, i) => variantName(v, i) === lv.variant);
        const val = k >= 0 ? inSlot(vs[k][kind] as Record<string, string> | undefined, slot) : undefined;
        if (val) return { value: val, from: `${lv.own} variant ${lv.variant} (${from})` };
        // A reference's own definition counts as the variant's (its usual).
        continue;
      }
      const val = inSlot(c[kind] as Record<string, string> | undefined, slot);
      if (val)
        return { value: val, from: `${lv.own === 'element' ? 'the default element' : lv.own} (${from})` };
    }
  return undefined;
}

/**
 * How a state shows here, when something nearer than its shipped row says, nearest first: the
 * variant's `states` part, the type's, a type it is a kind of, then the meaning a profile in force
 * or the project gives the state word (`state:<word>` in a grammar file). The value is a CSS
 * selector, a query, or `builtin:<state>` for another state's shipped row. Undefined: the shipped
 * row of the state table.
 */
export function stateShows(
  state: string,
  type?: string,
  variant?: string,
): { value: string; from: string } | undefined {
  const slot = slotOf(type, 'states', state, variant);
  if (slot) return slot;
  const meant = definitionOf('state', state, { type, variant, profiles: profilesInForce() });
  return meant ? { value: meant.def.shows, from: meant.from } : undefined;
}

/** A member as the types in force define it, nearest first: the variant's, the type's, a type it is a kind of. */
export function memberShows(
  member: string,
  type?: string,
  variant?: string,
): { def: MemberDef; from: string } | undefined {
  const slot = slotOf(type, 'members', member, variant);
  return slot && { def: memberDef(slot.value as MemberDef | string, 'thing'), from: slot.from };
}

/** Every member a type has: its own, its variants' and those of each type it is a kind of. */
export function typeMembers(
  type: string | undefined,
  which: 'shipped' | 'in force' = 'in force',
): Record<string, MemberDef> {
  const own = type ? names().get(key(type))?.own : undefined;
  if (!own) return {};
  const at = (t: string) => (which === 'shipped' ? builtins[t] : rawOf(t));
  const out: Record<string, MemberDef> = {};
  const add = (m: Members | undefined) => {
    for (const [name, d] of Object.entries(m ?? {})) out[name] = memberDef(d, 'thing');
  };
  const variants = (vs: Variant[]): void => {
    for (const v of vs) {
      add(v.members);
      variants(variantList(v.variants));
    }
  };
  for (const t of [...basesOf(own).reverse(), own]) add(at(t)?.members);
  variants(variantList(at(own)?.variants));
  add(at(own)?.members);
  return out;
}

/** The types in force that define a member themselves, or a variant of theirs does: which an element may be of when a line names none. */
export function typesWithMember(member: string): string[] {
  const inVariants = (vs: Variant[]): boolean =>
    vs.some((v) => !!v.members?.[member] || inVariants(variantList(v.variants)));
  return categoryNames().filter((t) => {
    const raw = rawOf(t);
    return !!raw && (!!raw.members?.[member] || inVariants(raw.variants ?? []));
  });
}

/** The variants of a type in force, when one of them has members of its own: an element takes the first it matches. */
export function memberVariants(type: string | undefined): { name: string; find: string }[] {
  const all = type ? variantsOf(type) : [];
  return all.some((x) => x.v.members) ? all.map(({ name, find }) => ({ name, find })) : [];
}

/** Whether a way of showing a state leads anywhere: `builtin:<state>` to a state with a shipped row. */
const leads = (way: string): boolean => {
  if (!way.startsWith('builtin:')) return true;
  const other = way.slice('builtin:'.length);
  return other === 'pickable' || !!stateRow(other)?.snapshot;
};

/**
 * Whether anything tells a state of an element of a type: the shipped row, the type or one of its
 * variants, a type it is a kind of, a profile in force or the project. With no type: whether
 * anything tells it of any element.
 */
export function tellsState(state: string, type?: string): boolean {
  const way = stateShows(state, type);
  if (way) return leads(way.value);
  return !!stateRow(state)?.snapshot || stateByVariant(state, type).own.size > 0;
}

/** The types in force that say how a state shows where that is not said of every element, by themselves or by a variant. */
export function typesTelling(state: string): string[] {
  const ofAll = slotOf(undefined, 'states', state)?.from;
  return typeNames('in force')
    .map((t) => t.name)
    .filter((t) => {
      const way = slotOf(t, 'states', state);
      return (!!way && way.from !== ofAll) || stateByVariant(state, t).own.size > 0;
    });
}

/** Whether a definition in force says how a state shows, on any type at all. */
export const isStateTold = (state: string): boolean => tellsState(state) || typesTelling(state).length > 0;

/** The root of the element types: every type is a kind of it. */
const ROOT = 'thing';
/** What a type is a kind of when it names no base: anything on a screen. */
const DEFAULT_BASE = 'element';

/** The types a type is a kind of, nearest first, up to the root (a base that loops back ends there). */
function basesOf(own: string): string[] {
  const out: string[] = [];
  for (let at = own; at !== ROOT; ) {
    const said = rawOf(at)?.base;
    const next =
      (said ? names().get(key(said))?.own : undefined) ?? (at === DEFAULT_BASE ? ROOT : DEFAULT_BASE);
    if (next === own || out.includes(next)) break;
    out.push(next);
    at = next;
  }
  return out;
}

/** An element type as the grammar names it: its name, a declared plural, its other names, its tags. */
export interface TypeNames {
  name: string;
  plural?: string;
  also?: string[];
  tags?: string[];
  members?: Record<string, MemberDef>;
}

/**
 * The element types as words of the grammar, each by its name as a step writes it: PlayBlocks' own
 * as it ships them (`shipped`: their tags come down the catalog's own bases, whatever a project or a
 * profile defines), or every type in force with its tags in force. The fallback for a name no
 * definition has is no word.
 */
export function typeNames(which: 'shipped' | 'in force'): TypeNames[] {
  const shippedTags = (own: string): string[] => {
    const chain = [own];
    for (let at = own; at !== ROOT; ) {
      const said = builtins[at]?.base;
      const next = said
        ? key(said) in builtins
          ? key(said)
          : undefined
        : at === DEFAULT_BASE
          ? ROOT
          : DEFAULT_BASE;
      if (!next || chain.includes(next)) break;
      chain.push(next);
      at = next;
    }
    return [...new Set(chain.reverse().flatMap((b) => builtins[b]?.tags ?? []))];
  };
  const entries: [string, Category | undefined][] =
    which === 'shipped' ? Object.entries(builtins) : categoryNames().map((k) => [k, rawOf(k)]);
  const out: TypeNames[] = [];
  for (const [own, c] of entries) {
    if (own.includes('*') || !c) continue;
    const tags = which === 'shipped' ? shippedTags(own) : typeTags(own);
    const also = (c.aliases ?? []).map(titled);
    const members = typeMembers(own, which);
    out.push({
      name: titled(own),
      ...(c.plural ? { plural: titled(c.plural) } : {}),
      ...(also.length ? { also } : {}),
      ...(tags.length ? { tags } : {}),
      ...(Object.keys(members).length ? { members } : {}),
    });
  }
  return out;
}

/**
 * A type's tags in force: those of every type it is a kind of (its base, up to the root), its own,
 * and with a variant (`searchable`, nested `multiselect/tag box`) the tags each variant on the way
 * down adds. A type keeps its base's tags and a variant its type's: each may add, never remove.
 */
export function typeTags(type: string | undefined, variant?: string): string[] {
  const own = type ? names().get(key(type))?.own : undefined;
  const raw = own ? rawOf(own) : undefined;
  if (!own || !raw) return [];
  const out = [
    ...basesOf(own)
      .reverse()
      .flatMap((b) => rawOf(b)?.tags ?? []),
    ...(raw.tags ?? []),
  ];
  const flat = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  let vs = variantList(raw.variants);
  for (const step of variant ? variant.split('/') : []) {
    const v = vs.find((x, i) => flat(variantName(x, i)) === flat(step));
    if (!v) break;
    out.push(...(v.tags ?? []));
    vs = variantList(v.variants);
  }
  return [...new Set(out)];
}

const rolesBy = new WeakMap<object, Map<string, Set<string>>>();

/**
 * The roles of the types in force that carry a tag, or whose value is a given part of them
 * (`value:checked`: the controls whose value is whether they are ticked). A snapshot notes a state
 * a node is not in (`unchecked`, `collapsed`) only for these roles. Kept until a type changes.
 */
export function rolesOfTypes(having: string): Set<string> {
  const index = names();
  const by = rolesBy.get(index) ?? new Map<string, Set<string>>();
  rolesBy.set(index, by);
  let roles = by.get(having);
  if (!roles) {
    roles = new Set<string>();
    for (const { own } of new Set(index.values())) {
      const raw = rawOf(own);
      if (!raw) continue;
      const has = having.startsWith('value:')
        ? raw.value === having.slice('value:'.length)
        : typeTags(own).includes(having);
      if (has) for (const r of raw.roles ?? []) roles.add(r);
    }
    by.set(having, roles);
  }
  return roles;
}

/**
 * Whether nothing is of both of two types: each is told by its roles and nothing else, and they share none
 * (a Button is no Row). Of any other two, the page alone tells.
 */
export function neverBoth(a: string, b: string): boolean {
  const [x, y] = [a, b].map((name) => {
    const t = getCategory(name);
    return t?.roles.length && !t.css && !t.query && !t.textOnly ? t.roles : undefined;
  });
  return !!x && !!y && !x.some((role) => y.includes(role));
}

/** How close `near` counts when nothing says otherwise: pixels between the centres. */
const NEAR_PIXELS = 300;

/** How close `near` counts for the thing placed (the word's owner): its type's relations part, else 300. */
export function nearPixels(type?: string): number {
  const v = type ? slotOf(type, 'relations', 'near')?.value : undefined;
  return v ? (plainOf(v, 'number') as number) : NEAR_PIXELS;
}

/** The variants of a type in force (narrowing ones), each with its find rule: for telling which matched. */
function variantsOf(type: string, holds?: Holds): { name: string; find: string; v: Variant }[] {
  const own = names().get(key(type))?.own;
  const raw = own ? rawOf(own) : undefined;
  if (!raw?.variants?.length) return [];
  return activeVariants(raw, holds)
    .map((v) => {
      const i = raw.variants!.indexOf(v);
      return { name: variantName(v, i), find: variantFind(v, holds) ?? '', v };
    })
    .filter((x) => x.find);
}

/**
 * How a state shows by variant, for the page's engine and the frame's query alike: the type's
 * variants in force in order (an element takes the first it matches), and the names of those whose
 * own `states` part says how this state shows. An element of any other variant, or of none, takes
 * the type's way (`stateShows` without a variant).
 */
export function stateByVariant(
  state: string,
  type: string | undefined,
  holds?: Holds,
): { variants: { name: string; find: string }[]; own: Set<string> } {
  const variants = type ? variantsOf(type, holds) : [];
  const own = new Set(
    variants
      .filter((v) => slotOf(type, 'states', state, v.name)?.from.includes(' variant '))
      .map((v) => v.name),
  );
  return { variants: own.size ? variants : [], own };
}

/** Look up a category by any name it answers to: its own, an alias, or a declared plural. */
export function getCategory(name: string, holds?: Holds): Category | undefined {
  const hit = names().get(key(name));
  if (!hit) return undefined;
  const c = rawOf(hit.own);
  return c ? resolved(c, holds) : undefined;
}

/**
 * Whether what a type finds may stand in all that is round it (words in a cell and in its row), so that the
 * innermost is the one meant. What a role or a type's own rule finds is each one of it, unless the rule
 * guesses (`innermost`).
 */
export const nests = (cat: Category | undefined): boolean =>
  !cat?.roles.length && (!(cat?.query || cat?.css) || !!cat.innermost);

/**
 * The editor's guess at the plural of a type name nobody confirmed: the dictionary's, or the rules'.
 * The rules' is unsure, unless the last word ends a type PlayBlocks ships, whose plural the grammar
 * already makes by them (`Gadget Box` is sure, as `Date Box` is).
 */
export function guessPlural(name: string): { word: string; unsure?: boolean } {
  const guess = pluralOf(name);
  if (!guess.unsure) return guess;
  const last = key(name).split(' ').pop() ?? '';
  return Object.keys(builtins).some((k) => k === last || k.endsWith(` ${last}`))
    ? { word: guess.word }
    : guess;
}

/**
 * The project's types whose plural is still a guess: the stored plural is what the
 * dictionary's rules made for a word it does not know, and nobody confirmed it (`formsConfirmed`).
 */
export function unsureTypeForms(): { type: string; plural: string }[] {
  definitionsInForce();
  const out: { type: string; plural: string }[] = [];
  for (const [own, c] of [...custom, ...profileTypes]) {
    if (c.formsConfirmed || builtins[own]) continue;
    const guess = guessPlural(own);
    if (!guess.unsure) continue;
    const plural = (c.plural ?? guess.word).toLowerCase();
    if (plural === guess.word.toLowerCase()) out.push({ type: own, plural });
  }
  return out;
}

/** A type name as the tag a custom element would use: `Order Card` is `order-card`. */
export function customTagOf(name: string): string {
  return name
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * The explicit fallback for unknown type names: the `Custom *`
 * type in PlayBlocks' default profile, which any profile can change or remove, and the built-in
 * profile tree can switch off (`unknownTypes: 'off'`). By default it tries the typed name as a
 * custom tag (`Order Card` finds `order-card`): `$tag` in its css or query stands for that tag.
 * Undefined when the fallback is off or the name is a known type.
 */
export function customCategory(name: string): Category | undefined {
  if (!name || names().has(key(name))) return undefined;
  // Main Area is a reserved name: never a custom type.
  if (key(name) === 'main area') return undefined;
  // Only a name written as a type: every word capitalised (`Order Card`, `E-Mail Box`).
  if (!/^[A-Z][\w-]*(?: [A-Z0-9][\w-]*)*$/.test(name.trim())) return undefined;
  if ((treeValue('unknownTypes') ?? 'custom') === 'off') return undefined;
  const raw = profileRemoved.has('custom *') ? undefined : rawOf('custom *');
  if (!raw) return undefined;
  const r = resolved(raw);
  const tag = customTagOf(name);
  if (!/^[a-z][a-z0-9-]*$/.test(tag)) return undefined;
  const sub = (x?: string) => x?.replaceAll('$tag', tag);
  return {
    ...r,
    ...(r.css ? { css: sub(r.css) } : {}),
    ...(r.query ? { query: sub(r.query) } : {}),
    aliases: [],
    pack: `Custom * (${name})`,
  };
}

/** Whether a typed type name is a plural ("Buttons"), and the singular and plural it stands for. */
export function categoryWord(
  name: string,
): { own: string; plural: boolean; singular: string; pluralWord: string } | undefined {
  const k = key(name);
  const hit = names().get(k);
  if (!hit) return undefined;
  const c = rawOf(hit.own);
  const n = namesOf(hit.own, c!);
  // The name as typed (an alias stays an alias), in its singular and plural.
  const at = hit.plural ? n.plural.indexOf(k) : n.singular.indexOf(k);
  const i = Math.max(at, 0);
  return { own: hit.own, plural: hit.plural, singular: n.singular[i], pluralWord: n.plural[i] };
}

/** The roles of elements that hold a value of their own: what is typed in them, or chosen. */
const VALUE_ROLES = new Set(['textbox', 'searchbox', 'spinbutton', 'combobox', 'listbox', 'slider']);

/**
 * Whether a type's elements hold a value of their own, apart from what they are called: a Textbox
 * holds what is typed in it and a Dropdown the option chosen, while a Button, a Row or a Cell holds
 * its text. A type says so with `value: field`, or by its roles.
 */
export function holdsValue(cat: Pick<Category, 'value' | 'roles'> | undefined): boolean {
  return !!cat && (cat.value === 'field' || !!cat.roles?.some((r) => VALUE_ROLES.has(r)));
}

/**
 * Whether what a type is called is something other than what its elements hold: a Textbox is called
 * by its label and holds what is typed; a Cell, and one of a Column, is called by its column's header and
 * holds its text. On such a type a comparison word with no part named reads what the element holds, and only the
 * text in front of the type (its identifier) reads what it is called.
 */
export function namedApart(
  cat: Pick<Category, 'value' | 'roles' | 'routes' | 'columnOnly'> | undefined,
): boolean {
  return holdsValue(cat) || !!cat?.columnOnly || !!cat?.routes?.includes('on it without a header');
}

/** The same of an element by its role alone, where no type is said (`it`). */
export const roleNamedApart = (role: string): boolean =>
  VALUE_ROLES.has(role) ||
  categoryNames().some((t) => {
    const cat = getCategory(t);
    return !!cat?.roles.includes(role) && namedApart(cat) && !holdsValue(cat);
  });

/** A built-in category as PlayBlocks ships it (for "reset to defaults"). */
export function builtinCategory(name: string): Category | undefined {
  const b = builtins[key(name)] ?? builtins[names().get(key(name))?.own ?? ''] ?? builtinOf(name);
  return b ? resolved(b) : undefined;
}

/** Whether the project defines this type itself (its own definition replaces built-in rules). */
export function hasProjectCategory(name: string): boolean {
  return custom.has(names().get(key(name))?.own ?? '') || custom.has(key(name));
}

/** Forget a project's own definition, so the built-in one (if any) is back (reset). */
export function unregisterCategory(name: string): void {
  custom.delete(key(name));
  index = undefined;
}

/**
 * The types of the profile in force, replacing the set before. Each carries `pack:
 * profile:<name>` so the run log says where a definition came from.
 */
export function setProfileTypes(types: { name: string; def: Partial<Category>; from: string }[]): void {
  const had = [...profileTypes];
  profileTypes.clear();
  for (const t of types) {
    const def = t.def as Category;
    const variants = def.variants ? variantList(def.variants as Variants) : undefined;
    if (variants) checkVariants(t.name, variants);
    checkSlots(t.name, def);
    profileTypes.set(key(t.name), {
      ...def,
      roles: def.roles ?? [],
      ...(variants ? { variants } : {}),
      pack: def.pack ?? t.from,
    });
  }
  refusingClashes(() => {
    profileTypes.clear();
    for (const [k, c] of had) profileTypes.set(k, c);
  });
}

/** The name of a variant ("depending on" picks verbs by it): its own, its reference, or its place. */
export function variantName(v: Variant, i: number): string {
  return v.name ?? v.usual ?? `variant ${i + 1}`;
}

/** Every category with where it comes from: built-in, or the project's (overriding a built-in or new). */
export function categoryList(): {
  name: string;
  query?: string;
  where: 'here' | 'anywhere';
  source: 'built-in' | 'project';
  aliases?: string[];
  plural: string;
  routes?: Route[];
}[] {
  return categoryNames().map((n) => {
    const c = getCategory(n)!;
    const raw = profileTypes.get(n) ?? custom.get(n) ?? builtins[n];
    return {
      name: n,
      query: categoryQuery(c),
      where: c.where ?? 'here',
      source: ['profile', 'project'].includes(categorySource(n) ?? '') ? 'project' : 'built-in',
      ...(raw?.aliases?.length ? { aliases: raw.aliases } : {}),
      plural: namesOf(n, raw ?? c).plural[0],
      ...(c.routes ? { routes: c.routes } : {}),
    };
  });
}

export function categoryNames(): string[] {
  definitionsInForce();
  return [
    ...new Set([
      ...Object.keys(builtins),
      ...[...branchTypes.keys()],
      ...custom.keys(),
      ...profileTypes.keys(),
    ]),
  ]
    .filter((k) => !profileRemoved.has(k))
    .sort();
}

/** Where the definition in force for a type comes from: the profile, the project, or built in. */
export function categorySource(name: string): 'profile' | 'project' | 'built-in' | undefined {
  const own = names().get(key(name))?.own;
  if (!own) return undefined;
  if (profileTypes.has(own)) return 'profile';
  if (custom.has(own)) return 'project';
  return builtins[own] ? 'built-in' : undefined;
}

/**
 * The definition block of a type as listed data: what it is, its names, routes, word
 * slots, variants and settings, and whether it is the built-in, the project's copy or its own.
 */
export function typeDefinition(name: string): Record<string, unknown> | undefined {
  const hit = names().get(key(name));
  if (!hit) return undefined;
  const own = profileTypes.get(hit.own) ?? custom.get(hit.own);
  const raw = own ?? builtins[hit.own];
  if (!raw) return undefined;
  const r = resolved(raw);
  const n = namesOf(hit.own, raw);
  return {
    name: hit.own,
    source: own ? (builtins[hit.own] ? 'project copy' : 'project') : 'built-in',
    version: catalogVersion(),
    names: n.singular,
    plurals: n.plural,
    query: categoryQuery(r),
    // Its own find rule, without what its variants add (the definition editor shows both).
    own: categoryQuery({ ...raw, variants: undefined }),
    routes: r.routes ?? ['on it'],
    words: Object.fromEntries(WORD_SLOTS.map((w) => [w, r.words?.[w] ?? 'built-in'])),
    ...(raw.variants ? { variants: raw.variants } : {}),
    settings: {
      where: r.where ?? 'here',
      hiddenNames: !!r.hiddenNames,
      mousePath: r.mousePath ?? 'straight',
      ...(r.states ? { states: r.states } : {}),
    },
    ...(r.look ? { look: r.look } : {}),
    ...(r.severity ? { severity: r.severity } : {}),
    ...(raw.copied ? { copied: raw.copied } : {}),
    ...(raw.pack ? { pack: raw.pack } : {}),
  };
}

/**
 * Every element type in force, each with its references followed (checked like the grammar, so a
 * definition can never loop or name what is not there). The problems, one line each; none means
 * every type resolves.
 */
export function checkCategories(holds?: Holds): string[] {
  const out: string[] = [];
  for (const n of categoryNames()) {
    if (n.includes('*')) continue;
    try {
      needFound(n, holds);
    } catch (e) {
      out.push(`${n}: ${(e as Error).message}`);
    }
  }
  return [...new Set(out)];
}

/** Refuses a type that a reference of leads nowhere: its own find rule, or that of one of its variants. */
export function needFound(name: string, holds?: Holds): void {
  for (const v of getCategory(name, holds)?.variants ?? []) variantFind(v, holds);
}
