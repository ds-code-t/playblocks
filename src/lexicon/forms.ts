// Word forms from a dictionary (batch 20, G169; judgment call 6 of 2026-12-09): a compact list of
// the irregular English forms and PlayBlocks' own words, looked up exactly, with the usual rules
// only for a word missing from it. A guess is marked unsure, so the save check can flag it until the
// definition confirms it. The forms are meant to be stored in a definition once saved, so runs never
// need this list and an update to it never changes what a saved step means.

/** Irregular plurals (singular -> plural), lowercase. */
const PLURALS: Record<string, string> = {
  child: 'children',
  person: 'people',
  man: 'men',
  woman: 'women',
  mouse: 'mice',
  foot: 'feet',
  tooth: 'teeth',
  goose: 'geese',
  datum: 'data',
  index: 'indexes',
  matrix: 'matrices',
  vertex: 'vertices',
  axis: 'axes',
  criterion: 'criteria',
  analysis: 'analyses',
  status: 'statuses',
  menu: 'menus',
  leaf: 'leaves',
  half: 'halves',
  shelf: 'shelves',
  knife: 'knives',
  life: 'lives',
  wife: 'wives',
  // Words that look plural-able but keep one form.
  loading: 'loading',
  info: 'info',
  information: 'information',
  media: 'media',
  series: 'series',
  species: 'species',
  news: 'news',
  // PlayBlocks' own nouns whose plural a rule would get right, listed so they are never "unsure".
  box: 'boxes',
  checkbox: 'checkboxes',
  textbox: 'textboxes',
  listbox: 'listboxes',
  combobox: 'comboboxes',
  searchbox: 'searchboxes',
  spinbutton: 'spinbuttons',
  switch: 'switches',
  radio: 'radios',
  status_bar: 'status bars',
  dropdown: 'dropdowns',
  button: 'buttons',
  link: 'links',
  row: 'rows',
  cell: 'cells',
  column: 'columns',
  header: 'headers',
  table: 'tables',
  dialog: 'dialogs',
  panel: 'panels',
  card: 'cards',
  heading: 'headings',
  paragraph: 'paragraphs',
  label: 'labels',
  text: 'texts',
  list: 'lists',
  item: 'items',
  tab: 'tabs',
  image: 'images',
  icon: 'icons',
  arrow: 'arrows',
  window: 'windows',
  frame: 'frames',
  section: 'sections',
  region: 'regions',
  map: 'maps',
  element: 'elements',
  option: 'options',
  field: 'fields',
  form: 'forms',
  page: 'pages',
  app: 'apps',
  browser: 'browsers',
  id: 'ids',
  key: 'keys',
  entry: 'entries',
  category: 'categories',
  query: 'queries',
  copy: 'copies',
  navbar: 'navbars',
  toolbar: 'toolbars',
  tooltip: 'tooltips',
  alert: 'alerts',
  banner: 'banners',
  slider: 'sliders',
  spinner: 'spinners',
  menuitem: 'menuitems',
  tree: 'trees',
  treeitem: 'treeitems',
  grid: 'grids',
  gridcell: 'gridcells',
  group: 'groups',
};

/**
 * Verbs: base -> [third person -s form, -ing form, past]. Irregular ones and the ones whose
 * spelling a rule would get wrong (hop/hopping against hope/hoping), plus PlayBlocks' own words.
 */
const VERBS: Record<string, [string, string, string]> = {
  be: ['is', 'being', 'was'],
  have: ['has', 'having', 'had'],
  do: ['does', 'doing', 'did'],
  go: ['goes', 'going', 'went'],
  contain: ['contains', 'containing', 'contained'],
  match: ['matches', 'matching', 'matched'],
  overlap: ['overlaps', 'overlapping', 'overlapped'],
  equal: ['equals', 'equaling', 'equaled'],
  start: ['starts', 'starting', 'started'],
  end: ['ends', 'ending', 'ended'],
  begin: ['begins', 'beginning', 'began'],
  include: ['includes', 'including', 'included'],
  exist: ['exists', 'existing', 'existed'],
  precede: ['precedes', 'preceding', 'preceded'],
  follow: ['follows', 'following', 'followed'],
  touch: ['touches', 'touching', 'touched'],
  cover: ['covers', 'covering', 'covered'],
  hold: ['holds', 'holding', 'held'],
  show: ['shows', 'showing', 'showed'],
  hide: ['hides', 'hiding', 'hid'],
  hope: ['hopes', 'hoping', 'hoped'],
  hop: ['hops', 'hopping', 'hopped'],
  stop: ['stops', 'stopping', 'stopped'],
  drop: ['drops', 'dropping', 'dropped'],
  drag: ['drags', 'dragging', 'dragged'],
  run: ['runs', 'running', 'ran'],
  get: ['gets', 'getting', 'got'],
  set: ['sets', 'setting', 'set'],
  put: ['puts', 'putting', 'put'],
  sit: ['sits', 'sitting', 'sat'],
  lie: ['lies', 'lying', 'lay'],
  die: ['dies', 'dying', 'died'],
  tie: ['ties', 'tying', 'tied'],
  leave: ['leaves', 'leaving', 'left'],
  write: ['writes', 'writing', 'wrote'],
  type: ['types', 'typing', 'typed'],
  enter: ['enters', 'entering', 'entered'],
  click: ['clicks', 'clicking', 'clicked'],
  press: ['presses', 'pressing', 'pressed'],
  select: ['selects', 'selecting', 'selected'],
  check: ['checks', 'checking', 'checked'],
  uncheck: ['unchecks', 'unchecking', 'unchecked'],
  clear: ['clears', 'clearing', 'cleared'],
  open: ['opens', 'opening', 'opened'],
  close: ['closes', 'closing', 'closed'],
  scroll: ['scrolls', 'scrolling', 'scrolled'],
  hover: ['hovers', 'hovering', 'hovered'],
  wait: ['waits', 'waiting', 'waited'],
  save: ['saves', 'saving', 'saved'],
  see: ['sees', 'seeing', 'saw'],
  read: ['reads', 'reading', 'read'],
  refer: ['refers', 'referring', 'referred'],
  occur: ['occurs', 'occurring', 'occurred'],
  prefer: ['prefers', 'preferring', 'preferred'],
  admit: ['admits', 'admitting', 'admitted'],
  visit: ['visits', 'visiting', 'visited'],
  edit: ['edits', 'editing', 'edited'],
  submit: ['submits', 'submitting', 'submitted'],
  wrap: ['wraps', 'wrapping', 'wrapped'],
  span: ['spans', 'spanning', 'spanned'],
  plan: ['plans', 'planning', 'planned'],
  ship: ['ships', 'shipping', 'shipped'],
  fix: ['fixes', 'fixing', 'fixed'],
  mix: ['mixes', 'mixing', 'mixed'],
  carry: ['carries', 'carrying', 'carried'],
  copy: ['copies', 'copying', 'copied'],
  apply: ['applies', 'applying', 'applied'],
  display: ['displays', 'displaying', 'displayed'],
};

export interface FormOf {
  /** The word the form belongs to (a singular noun or a verb's base), as typed in capitals. */
  base: string;
  form: 'singular' | 'plural' | 'base' | 's' | 'ing' | 'past';
  /** Not in the dictionary: guessed by the usual rules, to be confirmed in the definition. */
  unsure?: boolean;
}

const PLURAL_TO_SINGULAR = new Map(Object.entries(PLURALS).map(([s, p]) => [p, s]));
const VERB_FORM = new Map<string, { base: string; form: FormOf['form'] }>();
for (const [b, [s, ing, past]] of Object.entries(VERBS)) {
  VERB_FORM.set(b, { base: b, form: 'base' });
  if (!VERB_FORM.has(s)) VERB_FORM.set(s, { base: b, form: 's' });
  VERB_FORM.set(ing, { base: b, form: 'ing' });
  if (!VERB_FORM.has(past)) VERB_FORM.set(past, { base: b, form: 'past' });
}

/** Keep the capitals as typed: each word of the result starts as the typed word did. */
function keepCase(typed: string, word: string): string {
  if (!/^[A-Z]/.test(typed)) return word;
  if (typed === typed.toUpperCase() && typed.length > 1 && /[A-Z]{2}/.test(typed)) return word.toUpperCase();
  return word[0].toUpperCase() + word.slice(1);
}

/** The usual plural rule, for a word missing from the dictionary (a guess). */
function rulePlural(w: string): string {
  if (/(s|x|z|ch|sh)$/i.test(w)) return `${w}es`;
  if (/[^aeiou]y$/i.test(w)) return `${w.slice(0, -1)}ies`;
  return `${w}s`;
}

/**
 * The plural of a type name: only the last word changes (`Column Header Cell` -> `Column Header
 * Cells`). `unsure` when the last word is not in the dictionary.
 */
export function pluralOf(name: string): { word: string; unsure?: boolean } {
  const parts = name.trim().split(/\s+/);
  const last = parts.pop() ?? '';
  const lw = last.toLowerCase();
  if (/^[A-Z0-9]{2,}$/.test(last)) return { word: [...parts, `${last}s`].join(' ') }; // IDs
  const known = PLURALS[lw];
  const word = known ?? rulePlural(lw);
  return { word: [...parts, keepCase(last, word)].join(' '), ...(known ? {} : { unsure: true }) };
}

/** The singular of a plural type name, or undefined when the word does not read as a plural. */
export function singularOf(name: string): { word: string; unsure?: boolean } | undefined {
  const parts = name.trim().split(/\s+/);
  const last = parts.pop() ?? '';
  const lw = last.toLowerCase();
  if (/^[A-Z0-9]{2,}s$/.test(last)) return { word: [...parts, last.slice(0, -1)].join(' ') };
  const known = PLURAL_TO_SINGULAR.get(lw);
  if (known !== undefined) {
    if (known === lw) return undefined; // one form for both (Loading)
    return { word: [...parts, keepCase(last, known)].join(' ') };
  }
  if (PLURALS[lw]) return undefined; // a known singular
  let s: string | undefined;
  if (/ies$/.test(lw)) s = `${lw.slice(0, -3)}y`;
  else if (/(s|x|z|ch|sh)es$/.test(lw)) s = lw.slice(0, -2);
  else if (/[^s]s$/.test(lw)) s = lw.slice(0, -1);
  if (!s) return undefined;
  return { word: [...parts, keepCase(last, s)].join(' '), unsure: true };
}

/** The usual verb rules, for a verb missing from the dictionary (a guess). */
function ruleVerb(base: string): [string, string, string] {
  const s = /(s|x|z|ch|sh)$/.test(base)
    ? `${base}es`
    : /[^aeiou]y$/.test(base)
      ? `${base.slice(0, -1)}ies`
      : `${base}s`;
  const stem = /[^aeiouy]e$/.test(base) && !/ee$/.test(base) ? base.slice(0, -1) : base;
  const ing = `${stem}ing`;
  const past = base.endsWith('e')
    ? `${base}d`
    : /[^aeiou]y$/.test(base)
      ? `${base.slice(0, -1)}ied`
      : `${base}ed`;
  return [s, ing, past];
}

/** Every form of a verb: base, -s, -ing, past. Multi-word verbs change only the first word. */
export function verbForms(base: string): {
  base: string;
  s: string;
  ing: string;
  past: string;
  unsure?: boolean;
} {
  const [first, ...rest] = base.trim().split(/\s+/);
  const b = first.toLowerCase();
  const known = VERBS[b];
  const [s, ing, past] = known ?? ruleVerb(b);
  const tail = rest.length ? ` ${rest.join(' ')}` : '';
  return {
    base: b + tail,
    s: s + tail,
    ing: ing + tail,
    past: past + tail,
    ...(known ? {} : { unsure: true }),
  };
}

/**
 * Which word a typed form belongs to. Looks the dictionary up exactly (`hoping` is `hope`,
 * `hopping` is `hop`); a form not in it is undone by the usual rules and marked unsure.
 */
export function formOf(typed: string): FormOf {
  const w = typed.trim();
  const lw = w.toLowerCase();
  const v = VERB_FORM.get(lw);
  if (v) return { base: v.base, form: v.form };
  if (PLURALS[lw] !== undefined) return { base: w, form: 'singular' };
  const sg = singularOf(w);
  if (sg && !sg.unsure) return { base: sg.word, form: 'plural' };
  if (/ing$/.test(lw) && lw.length > 5) {
    let b = lw.slice(0, -3);
    if (/([^aeiou])\1$/.test(b)) b = b.slice(0, -1);
    else if (/[^aeiou][aeiou][^aeiouwxy]$/.test(b) && b.length <= 4) b = `${b}e`;
    return { base: b, form: 'ing', unsure: true };
  }
  if (sg) return { base: sg.word, form: 'plural', unsure: true };
  return { base: w, form: /^[A-Z]/.test(w) ? 'singular' : 'base', unsure: true };
}

/** True when the dictionary knows the word in any of its forms. */
export function inDictionary(typed: string): boolean {
  const lw = typed.trim().toLowerCase();
  return VERB_FORM.has(lw) || PLURALS[lw] !== undefined || PLURAL_TO_SINGULAR.has(lw);
}

/** Levenshtein distance, for "did you mean" (spell check from the same word list). */
export function distance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** The closest of the known words to a typed one, when it is close enough to be a slip. */
export function closest(typed: string, known: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestD = Number.POSITIVE_INFINITY;
  for (const k of known) {
    const d = distance(typed.toLowerCase(), k.toLowerCase());
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  const limit = Math.max(1, Math.floor(typed.length / 4));
  return best !== undefined && bestD <= limit && bestD > 0 ? best : undefined;
}
