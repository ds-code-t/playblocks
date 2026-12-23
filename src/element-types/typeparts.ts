// The parts of an element type: what a type definition is made of (principle 25: the one
// description of it). Each part says what it is in words (its label reads as a sentence with the
// type's name in front: "Button: also called …"), how it is written in a file (its key, a dotted
// path for a nested part), what kind of value it holds, its choices, and whether a type, a variant
// or both may have it. The loader refuses any other key, the editor draws exactly these parts,
// and a project's own types are read and drawn by the same table.
//
// kind: text (one value), list (each value its own block), csv (a list in one field), query (query
// blocks), map-query (a key and a query per block), map-choice, map-member (a member's name and its
// parts, `MEMBER_PARTS` of the lexicon), choice, number, fixed (present or
// not), flag (true when present), verb (a verb and its lines). on: type, variant or both.
import { TEXT_WORDS } from '../lexicon/index.ts';

interface TypePart {
  id: string;
  label: string;
  kind:
    | 'text'
    | 'list'
    | 'csv'
    | 'query'
    | 'map-query'
    | 'map-choice'
    | 'map-member'
    | 'choice'
    | 'number'
    | 'fixed'
    | 'flag'
    | 'verb';
  key: string;
  on: 'type' | 'variant' | 'both';
  /** The choices (a choice), or the [label, value] pairs (a map-choice). */
  values?: readonly (string | readonly [string, string])[];
  /**
   * The choices are the grammar's words carrying this tag (a choice): the grammar in force says them,
   * a project's own word with the tag included, and the steps module serves them as `values`.
   */
  words?: string;
  /** The keys a map-query takes. */
  keys?: readonly string[];
  /** Words after the value. */
  after?: string;
  /** A fixed part's value. */
  value?: string;
  /** Its own words in the Add a part menu, when the label alone does not say it. */
  menu?: string;
  /** A list the editor picks its words from (the tag library in force). */
  pick?: 'tags';
}

/** Where a type looks: here only, or anywhere. */
export const WHERE = ['here', 'anywhere'] as const;
/** What waiting for an element waits until. */
export const WAIT_FOR = ['appears', 'gone'] as const;
/** What a type may stand for. */
export const SEVERITIES = ['error', 'warning', 'info', 'success'] as const;
/**
 * The comparison words a type can route itself: the lexicon's words that compare text, by their keys,
 * and `pattern` for a written pattern (`/…/`), which no word names.
 */
export const WORD_SLOTS: readonly string[] = [
  ...Object.keys(TEXT_WORDS).filter((w) => w !== 'with'),
  'pattern',
];

export const TYPE_PARTS: TypePart[] = [
  { id: 'about', label: 'what it is', kind: 'text', key: 'about', on: 'type' },
  { id: 'example', label: 'an example step', kind: 'text', key: 'example', on: 'type' },
  { id: 'alias', label: 'also called', kind: 'list', key: 'aliases', on: 'type' },
  { id: 'plural', label: 'more than one is called', kind: 'text', key: 'plural', on: 'type' },
  { id: 'find', label: 'found on the page by', kind: 'query', key: 'query', on: 'both' },
  { id: 'roles', label: 'found by the roles', kind: 'csv', key: 'roles', on: 'both' },
  { id: 'css', label: 'found by the CSS selector', kind: 'text', key: 'css', on: 'both' },
  {
    id: 'unrestricted',
    label: 'outside human mode, also found by',
    kind: 'query',
    key: 'unrestricted',
    on: 'type',
  },
  { id: 'usual', label: 'is found as PlayBlocks finds the', kind: 'text', key: 'usual', on: 'variant' },
  { id: 'ref', label: 'uses the find rule of', kind: 'text', key: 'ref', on: 'variant' },
  { id: 'when', label: 'only where this is on the page', kind: 'query', key: 'when', on: 'variant' },
  {
    id: 'unless',
    label: 'only where this is not on the page',
    kind: 'query',
    key: 'unless',
    on: 'variant',
  },
  { id: 'keep', label: 'keeping only what also matches', kind: 'query', key: 'keep', on: 'both' },
  {
    id: 'where',
    menu: 'where it looks: here, or anywhere on the page',
    label: 'looks',
    kind: 'choice',
    key: 'where',
    values: WHERE,
    on: 'type',
  },
  {
    id: 'state',
    menu: 'a state: how it shows it is checked, selected …',
    label: 'it is',
    kind: 'map-query',
    key: 'states',
    after: 'when it matches',
    on: 'both',
  },
  {
    id: 'word',
    menu: 'a comparison word: how quoted words find it',
    label: 'quoted words it',
    kind: 'map-query',
    key: 'words',
    keys: WORD_SLOTS,
    after: 'are found by',
    on: 'both',
  },
  {
    id: 'of',
    menu: 'a part of it (of): how a Label or a Header belongs to it',
    label: 'a',
    kind: 'map-choice',
    key: 'of',
    after: 'is one of it by',
    values: [
      ['its label', 'builtin:label'],
      ['the column header above it', 'builtin:header'],
      ['what directly holds it', 'builtin:parent'],
      ['being directly inside it', 'builtin:child'],
      ['what holds it, however far up', 'builtin:ancestor'],
      ['being inside it, however deep', 'builtin:descendant'],
      ['being inside it', 'in'],
    ],
    on: 'both',
  },
  {
    id: 'in',
    menu: 'in: what it opens is in it too',
    label: 'what it opens is in it too',
    kind: 'fixed',
    key: 'relations.in',
    value: 'opens',
    on: 'both',
  },
  {
    id: 'near',
    menu: 'near: how close counts, in pixels',
    label: 'near it means within',
    kind: 'number',
    key: 'relations.near',
    after: 'pixels',
    on: 'both',
  },
  {
    id: 'verb',
    menu: 'a verb done its own way: the steps it runs',
    label: 'to',
    kind: 'verb',
    key: 'verbs',
    on: 'both',
  },
  {
    id: 'member',
    menu: 'a member: a part of it a step reads by name (its status)',
    label: 'its',
    kind: 'map-member',
    key: 'members',
    on: 'both',
  },
  {
    id: 'value',
    menu: 'its value: field, checked, text or attribute:<name>, where the usual order does not say it',
    label: 'its value is',
    kind: 'text',
    key: 'value',
    on: 'type',
  },
  {
    id: 'text',
    menu: 'its text: field, checked, text or attribute:<name>, when it is not the words on it',
    label: 'its text is',
    kind: 'text',
    key: 'text',
    on: 'type',
  },
  { id: 'routes', label: 'quoted words reach it by', kind: 'csv', key: 'routes', on: 'both' },
  {
    id: 'namedBy',
    menu: 'called by the name of the type it is in (a Dropdown Selection by its Dropdown)',
    label: 'called by the name of the',
    kind: 'text',
    key: 'namedBy',
    after: 'it is in',
    on: 'type',
  },
  {
    id: 'base',
    menu: 'its base: the type it is a kind of (element, or thing for what is not on a screen)',
    label: 'it is a kind of',
    kind: 'text',
    key: 'base',
    on: 'type',
  },
  {
    id: 'tags',
    menu: 'tags: what can be asked of it and done to it (a word needing a tag fits only a type carrying it)',
    label: 'its tags are',
    kind: 'csv',
    pick: 'tags',
    key: 'tags',
    on: 'both',
  },
  {
    id: 'mouse',
    label: 'the mouse goes to it',
    kind: 'choice',
    key: 'mousePath',
    words: 'path',
    on: 'both',
  },
  {
    id: 'waitFor',
    label: 'waiting for it waits until it',
    kind: 'choice',
    key: 'waitFor',
    values: WAIT_FOR,
    on: 'type',
  },
  { id: 'hidden', label: 'names a person cannot see count', kind: 'flag', key: 'hiddenNames', on: 'both' },
  { id: 'wordless', label: 'it has no words of its own', kind: 'flag', key: 'wordless', on: 'type' },
  { id: 'look', label: 'named by its look:', kind: 'text', key: 'look', on: 'type' },
  {
    id: 'severity',
    label: 'it stands for',
    kind: 'choice',
    key: 'severity',
    values: SEVERITIES,
    on: 'type',
  },
  {
    id: 'textOnly',
    label: 'found by its text alone, whatever element holds it',
    kind: 'flag',
    key: 'textOnly',
    on: 'type',
  },
  {
    id: 'innermost',
    menu: 'of two its rule finds, one in the other, the inner one alone is it (a guess by a class also finds the parts of a thing)',
    label: 'of two, one in the other, only the inner one is it',
    kind: 'flag',
    key: 'innermost',
    on: 'type',
  },
  {
    id: 'round',
    menu: 'what is drawn round one of it is that same one, by a CSS selector (a list drawn round its text box)',
    label: 'what is drawn round it, and is it:',
    kind: 'text',
    key: 'round',
    on: 'type',
  },
  {
    id: 'columnOnly',
    label: 'named only through a column header',
    kind: 'flag',
    key: 'columnOnly',
    on: 'type',
  },
  {
    id: 'formsConfirmed',
    label: 'its word forms are confirmed by a person',
    kind: 'flag',
    key: 'formsConfirmed',
    on: 'type',
  },
  { id: 'lookToken', label: 'its look shows by the class', kind: 'list', key: 'lookTokens', on: 'type' },
  {
    id: 'fingerprint',
    label: 'it is drawn with the path fingerprint',
    kind: 'list',
    key: 'fingerprints',
    on: 'type',
  },
];

/** What a type holds beside its parts: its variants, where it was copied from, and the built-in profile it is of. */
const TYPE_META = ['variants', 'copied', 'pack'] as const;

/** What a variant holds beside its parts: its name, its own variants, and the version its reference was made against. */
const VARIANT_META = ['name', 'variants', 'version'] as const;

/** Both, and the variants left loose in the editor: what a definition holds that no part of the editor draws. */
export const UNDRAWN = [...new Set([...TYPE_META, ...VARIANT_META, 'parked'])];

/** The keys a type, or a variant of one, may hold in a file: its parts', and its bookkeeping. */
const keysOf = (on: 'type' | 'variant', meta: readonly string[]): ReadonlySet<string> =>
  new Set([
    ...TYPE_PARTS.filter((p) => p.on === on || p.on === 'both').map((p) => p.key.split('.')[0]),
    ...meta,
  ]);
const KEYS = { type: keysOf('type', TYPE_META), variant: keysOf('variant', VARIANT_META) };

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const everyText = (vs: unknown[]): boolean => vs.every((v) => typeof v === 'string' && !!v.trim());
/** What a part of each kind is written as: what it is called, and whether a value is that. */
const SHAPES: Partial<Record<TypePart['kind'], [said: string, is: (v: unknown) => boolean]>> = {
  text: ['text', (v) => typeof v === 'string'],
  query: ['text', (v) => typeof v === 'string'],
  list: ['a list of texts', (v) => Array.isArray(v) && everyText(v)],
  csv: ['a list of texts', (v) => Array.isArray(v) && everyText(v)],
  choice: ['text', (v) => typeof v === 'string'],
  flag: ['true or false', (v) => typeof v === 'boolean'],
  'map-query': ['a map of texts', (v) => isMap(v) && everyText(Object.values(v))],
  'map-choice': ['a map of texts', (v) => isMap(v) && everyText(Object.values(v))],
  verb: ['a map of texts', (v) => isMap(v) && everyText(Object.values(v))],
};

/** What is wrong with a type, or a variant, that says how it is found twice over: only its query would be asked. */
export const foundTwice = (def: Record<string, unknown>, of = ''): string | undefined => {
  const roles = Array.isArray(def.roles) && def.roles.length > 0;
  return def.query && (def.css || roles)
    ? `it is found by its "query" and by its "${def.css ? 'css' : 'roles'}"${of}, and only the query would be asked: it says one or the other`
    : undefined;
};

/** What is wrong with how the parts of a type are written, its variants' at every depth too: each is what the table says it holds. */
export function wrongTypePart(def: Record<string, unknown>, of = ''): string | undefined {
  const not = (key: string, said: string, v: unknown) => `"${key}"${of} is ${said}, not ${JSON.stringify(v)}`;
  for (const p of TYPE_PARTS) {
    const [top, sub] = p.key.split('.');
    const v = def[top];
    if (v === undefined) continue;
    if (sub !== undefined) {
      if (!isMap(v)) return not(top, 'a map', v);
      continue;
    }
    const [said, is] = SHAPES[p.kind] ?? [];
    if (is && !is(v)) return not(top, said!, v);
  }
  const twice = foundTwice(def, of);
  const { variants } = def;
  if (twice || variants === undefined) return twice;
  if (!variants || typeof variants !== 'object')
    return not('variants', 'a list or a map of variants', variants);
  for (const [k, v] of Object.entries(variants)) {
    if (!isMap(v)) return not('variants', 'a list or a map of variants, each a map of its parts', variants);
    const name = typeof v.name === 'string' ? v.name : k;
    const wrong = wrongTypePart(v, `${of} in the variant "${name}"`);
    if (wrong) return wrong;
  }
  return undefined;
}

/** The first part a definition holds that a type, or a variant of one, has not, and the parts it may have. */
export function strayPart(
  def: object,
  on: 'type' | 'variant',
): { part: string; parts: string[] } | undefined {
  const part = Object.entries(def).find(([k, v]) => v !== undefined && !KEYS[on].has(k))?.[0];
  return part === undefined ? undefined : { part, parts: [...KEYS[on]] };
}
