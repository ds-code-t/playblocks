// The parts of an element type: what a type definition is made of (principle 25: the one
// description of it). Each part says what it is in words (its label reads as a sentence with the
// type's name in front: "Button: also called …"), how it is written in a file (its key, a dotted
// path for a nested part), what kind of value it holds, its choices, and whether a type, a variant
// or both may have it. The loader keeps exactly these keys, the editor draws exactly these parts,
// and a project's own types are read and drawn by the same table.
//
// kind: text (one value), list (each value its own block), csv (a list in one field), query (query
// blocks), map-query (a key and a query per block), map-choice, choice, number, fixed (present or
// not), flag (true when present), verb (a verb and its lines). on: type, variant or both.

export interface TypePart {
  id: string;
  label: string;
  kind:
    | 'text'
    | 'list'
    | 'csv'
    | 'query'
    | 'map-query'
    | 'map-choice'
    | 'choice'
    | 'number'
    | 'fixed'
    | 'flag'
    | 'verb';
  key: string;
  on: 'type' | 'variant' | 'both';
  /** The choices (a choice), or the [label, value] pairs (a map-choice). */
  values?: readonly (string | readonly [string, string])[];
  /** The keys a map-query takes. */
  keys?: readonly string[];
  /** Words after the value. */
  after?: string;
  /** A fixed part's value. */
  value?: string;
  /** Its own words in the Add a part menu, when the label alone does not say it. */
  menu?: string;
  /** A list the editor picks its words from (the menus' states or verbs). */
  pick?: 'states' | 'verbs';
}

/** Where a type looks: here only, or anywhere. */
export const WHERE = ['here', 'anywhere'] as const;
/** How the mouse travels to an element. */
export const MOUSE_PATHS = ['straight', 'horizontal', 'vertical'] as const;
/** What waiting for an element waits until. */
export const WAIT_FOR = ['appears', 'gone'] as const;
/** What a type may stand for. */
export const SEVERITIES = ['error', 'warning', 'info', 'success'] as const;
/** How quoted words find an element of a type. */
export const WORD_MATCHES = ['is', 'contains', 'starts', 'ends', 'matches'] as const;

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
    keys: WORD_MATCHES,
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
  { id: 'content', label: 'its content is its', kind: 'text', key: 'content', on: 'type' },
  { id: 'default', label: 'saved, it gives its', kind: 'text', key: 'defaultValue', on: 'type' },
  { id: 'routes', label: 'quoted words reach it by', kind: 'csv', key: 'routes', on: 'both' },
  {
    id: 'acceptsStates',
    label: 'takes only the states',
    kind: 'csv',
    pick: 'states',
    key: 'accepts.states',
    on: 'type',
  },
  {
    id: 'acceptsVerbs',
    label: 'takes only the verbs',
    kind: 'csv',
    pick: 'verbs',
    key: 'accepts.verbs',
    on: 'type',
  },
  {
    id: 'mouse',
    label: 'the mouse goes to it',
    kind: 'choice',
    key: 'mousePath',
    values: MOUSE_PATHS,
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
  { id: 'movable', label: 'it can move to another container', kind: 'flag', key: 'movable', on: 'both' },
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
    id: 'columnOnly',
    label: 'named only through a column header',
    kind: 'flag',
    key: 'columnOnly',
    on: 'type',
  },
  { id: 'data', label: 'found inside a value, never on the page', kind: 'flag', key: 'data', on: 'type' },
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

/** Keys a definition keeps that no part draws: its name, its variants and its bookkeeping. */
export const TYPE_META = ['name', 'variants', 'parked', 'copied', 'pack', 'version', 'narrowedTo'] as const;

/** The top-level keys a type definition may set in a file: every part's, and its bookkeeping. */
export const TYPE_KEYS: ReadonlySet<string> = new Set([
  ...TYPE_PARTS.filter((p) => p.on !== 'variant').map((p) => p.key.split('.')[0]),
  ...TYPE_META,
]);
