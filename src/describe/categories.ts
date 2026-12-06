// Element categories: how a person names a kind of element, mapped to roles or a query.
import { PbError } from '../registry/index.ts';

export interface Category {
  /** ARIA roles that match. Empty means any role. */
  roles: string[];
  /** Optional CSS selector alternative (for projects with custom widgets). */
  css?: string;
  /** Match only by text (any element). */
  textOnly?: boolean;
  /**
   * A query (AND, OR, NOT, >>, colours, named selectors) that finds this kind of element.
   * Set either query or roles/css, not both; roles and css are shorthand for a simple query.
   */
  query?: string;
  /**
   * Where to look (Dan, 2026-12-03, locked): here only (the current frame or context), or anywhere
   * on the page (start here, work outwards to the top document, then every other frame and shadow
   * root; the step returns to where it was afterwards).
   */
  where?: 'here' | 'anywhere';
  /**
   * Element types (Dan, voice, 2026-12-04 16:01 to 16:07, locked for this build): other names for
   * the same type (Text box for Textbox), its declared plural (Checkboxes; nothing is guessed from a
   * typed word), and a close relative it builds on: `extends` a type, `also` matching another query
   * (OR) and `only` keeping what matches a query (AND), so one definition serves several names.
   */
  aliases?: string[];
  plural?: string;
  extends?: string;
  also?: string;
  only?: string;
  /**
   * How this type shows a state, when not the standard way (Dan, 2026-12-05 22:16, locked): a CSS
   * selector per state name, e.g. { required: '.is-required', invalid: '.has-error' }.
   */
  states?: Record<string, string>;
  /**
   * Names a person cannot see (an icon button's aria-label) count in human mode for this type
   * (Dan, 2026-12-06 01:22: only when a profile says so). Off by default.
   */
  hiddenNames?: boolean;
  /**
   * The path the mouse takes to this type of element when a step does not say (Dan, 2026-12-05,
   * locked): a menu item goes horizontally first, so a submenu stays open on the way.
   */
  mousePath?: 'straight' | 'horizontal' | 'vertical';
}

/** The plural PlayBlocks suggests for a name (box -> boxes, entry -> entries, button -> buttons). */
export function suggestPlural(name: string): string {
  const words = name.trim().split(/\s+/);
  const last = words.pop() ?? '';
  const pl = /(s|x|z|ch|sh)$/i.test(last)
    ? `${last}es`
    : /[^aeiou]y$/i.test(last)
      ? `${last.slice(0, -1)}ies`
      : `${last}s`;
  return [...words, pl].join(' ');
}

/** The query a category stands for: its own query, or its roles/css written as one. */
export function categoryQuery(cat: Category): string | undefined {
  if (cat.query) return cat.query;
  if (cat.css) return `css=${cat.css}`;
  if (cat.roles.length) return cat.roles.map((r) => `role=${r}`).join(' OR ');
  return undefined;
}

const builtins: Record<string, Category> = {
  button: { roles: ['button'] },
  link: { roles: ['link'] },
  // A number field (spinbutton) is a text box to a person, too.
  textbox: { roles: ['textbox', 'searchbox', 'spinbutton'], aliases: ['text box'], plural: 'textboxes' },
  spinbutton: { roles: ['spinbutton'], aliases: ['number field'] },
  field: { roles: ['textbox', 'searchbox', 'combobox', 'spinbutton'] },
  input: { roles: ['textbox', 'searchbox', 'spinbutton', 'checkbox', 'radio', 'combobox', 'slider'] },
  searchbox: { roles: ['searchbox'] },
  checkbox: { roles: ['checkbox'] },
  radio: { roles: ['radio'], aliases: ['radio button'] },
  switch: { roles: ['switch'] },
  dropdown: { roles: ['combobox', 'listbox'], aliases: ['select'] },
  combobox: { roles: ['combobox'] },
  listbox: { roles: ['listbox'] },
  option: { roles: ['option'] },
  heading: { roles: ['heading'] },
  table: { roles: ['table', 'grid'] },
  grid: { roles: ['grid', 'table'] },
  row: { roles: ['row'] },
  cell: { roles: ['cell', 'gridcell', 'columnheader', 'rowheader'] },
  'column header': { roles: ['columnheader'] },
  tab: { roles: ['tab'] },
  tabpanel: { roles: ['tabpanel'] },
  menu: { roles: ['menu', 'menubar'] },
  'menu item': {
    roles: ['menuitem', 'menuitemcheckbox', 'menuitemradio'],
    aliases: ['menuitem'],
    mousePath: 'horizontal',
  },
  dialog: { roles: ['dialog', 'alertdialog'], where: 'anywhere', aliases: ['modal'] },
  alert: { roles: ['alert', 'alertdialog'], where: 'anywhere' },
  popup: { roles: ['dialog', 'alertdialog', 'menu', 'listbox', 'tooltip'], where: 'anywhere' },
  image: { roles: ['img'], aliases: ['icon'] },
  list: { roles: ['list'] },
  item: { roles: ['listitem', 'option', 'menuitem', 'treeitem'] },
  'list item': { roles: ['listitem'] },
  tree: { roles: ['tree'] },
  'tree item': { roles: ['treeitem'] },
  form: { roles: ['form'] },
  region: {
    roles: ['region', 'main', 'navigation', 'banner', 'contentinfo', 'complementary', 'form', 'search'],
  },
  section: {
    roles: [
      'region',
      'main',
      'navigation',
      'banner',
      'contentinfo',
      'complementary',
      'form',
      'search',
      'group',
    ],
  },
  navigation: { roles: ['navigation'] },
  slider: { roles: ['slider'] },
  progressbar: { roles: ['progressbar'] },
  window: { roles: ['window', 'dialog'] },
  pane: { roles: ['group', 'region'] },
  group: { roles: ['group'] },
  label: { roles: [], css: 'label' },
  text: { roles: [], textOnly: true },
  textarea: { roles: [], css: 'textarea, [role="textbox"][aria-multiline="true"]' },
  // A close relative (2026-12-04): a Toggle is found the way a Checkbox is, and also as a switch or a
  // pressed button.
  toggle: { roles: [], extends: 'checkbox', also: 'role=switch OR css=[aria-pressed]' },
  frame: { roles: [], css: 'iframe, frame', aliases: ['iframe'] },
  // Loading's defaults (Dan, 2026-12-03, locked): anything marked busy, progress bars, elements
  // flagged as loading, and class names such as spinner and loading. Looked for anywhere.
  loading: {
    roles: [],
    query:
      'css=[aria-busy="true"] OR role=progressbar OR css=[data-loading="true"] OR css=.spinner OR css=.loading',
    where: 'anywhere',
  },
  element: { roles: [] },
};

const custom = new Map<string, Category>();

function key(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Every name a type answers to: its own, its aliases, and each one's plural (declared or suggested). */
function namesOf(own: string, c: Category): { singular: string[]; plural: string[] } {
  const singular = [own, ...(c.aliases ?? [])].map(key);
  const plural = singular.map((n, i) => key(i === 0 && c.plural ? c.plural : suggestPlural(n)));
  return { singular, plural };
}

let index: Map<string, { own: string; plural: boolean }> | undefined;

/** Name -> type, rebuilt when a project registers a type. Project types win over built-in names. */
function names(): Map<string, { own: string; plural: boolean }> {
  if (index) return index;
  const m = new Map<string, { own: string; plural: boolean }>();
  const add = (own: string, c: Category) => {
    const n = namesOf(own, c);
    for (const x of n.singular) m.set(x, { own, plural: false });
    for (const x of n.plural) if (!n.singular.includes(x)) m.set(x, { own, plural: true });
  };
  for (const [k, c] of Object.entries(builtins)) add(k, c);
  for (const [k, c] of custom) add(k, c);
  index = m;
  return m;
}

/**
 * Register or override a category, for example registerCategory('Card', { roles: [], css: '.card' }).
 * With aliases, a declared plural, or extends / also / only (2026-12-04).
 */
export function registerCategory(name: string, cat: Omit<Category, 'roles'> & { roles?: string[] }): void {
  if (cat.query && ((cat.roles?.length ?? 0) > 0 || cat.css))
    throw new PbError('E_INPUT', `category "${name}" sets both query and roles/css; set one or the other`);
  if (cat.extends && !builtins[key(cat.extends)] && !custom.has(key(cat.extends)))
    throw new PbError('E_INPUT', `category "${name}" extends "${cat.extends}", which is no element type`);
  custom.set(key(name), {
    ...cat,
    roles: cat.roles ?? [],
    ...(cat.plural ? { plural: key(cat.plural) } : {}),
  });
  index = undefined;
}

/** A type with what it builds on folded in: the base's query, then also (OR) and only (AND). */
function resolved(c: Category, seen = new Set<Category>()): Category {
  if (!c.extends && !c.also && !c.only) return c;
  if (seen.has(c)) throw new PbError('E_INPUT', 'element types extend each other in a loop');
  seen.add(c);
  const base = c.extends ? (custom.get(key(c.extends)) ?? builtins[key(c.extends)]) : undefined;
  const from = base ? resolved(base, seen) : c;
  let q = categoryQuery({ ...from, also: undefined, only: undefined, extends: undefined } as Category);
  if (c.also) q = q ? `(${q}) OR (${c.also})` : c.also;
  if (c.only) q = q ? `(${q}) AND (${c.only})` : c.only;
  return {
    roles: [],
    ...(q ? { query: q } : {}),
    where: c.where ?? from.where,
    ...(c.aliases ? { aliases: c.aliases } : {}),
    ...(c.plural ? { plural: c.plural } : {}),
    // A type that builds on another keeps its states, hidden-name rule and mouse path unless it sets its own.
    ...(from.states || c.states ? { states: { ...from.states, ...c.states } } : {}),
    ...((c.hiddenNames ?? from.hiddenNames) !== undefined
      ? { hiddenNames: c.hiddenNames ?? from.hiddenNames }
      : {}),
    ...((c.mousePath ?? from.mousePath) ? { mousePath: c.mousePath ?? from.mousePath } : {}),
  };
}

/** Look up a category by any name it answers to: its own, an alias, or a declared plural. */
export function getCategory(name: string): Category | undefined {
  const hit = names().get(key(name));
  if (!hit) return undefined;
  const c = custom.get(hit.own) ?? builtins[hit.own];
  return c ? resolved(c) : undefined;
}

/** Whether a typed type name is a plural ("Buttons"), and the singular and plural it stands for. */
export function categoryWord(
  name: string,
): { own: string; plural: boolean; singular: string; pluralWord: string } | undefined {
  const k = key(name);
  const hit = names().get(k);
  if (!hit) return undefined;
  const c = custom.get(hit.own) ?? builtins[hit.own];
  const n = namesOf(hit.own, c!);
  // The name as typed (an alias stays an alias), in its singular and plural.
  const at = hit.plural ? n.plural.indexOf(k) : n.singular.indexOf(k);
  const i = at < 0 ? 0 : at;
  return { own: hit.own, plural: hit.plural, singular: n.singular[i], pluralWord: n.plural[i] };
}

/** A built-in category as PlayBlocks ships it (for "reset to defaults"). */
export function builtinCategory(name: string): Category | undefined {
  return builtins[key(name)] ?? builtins[names().get(key(name))?.own ?? ''];
}

/** Whether the project defines this type itself (its own definition replaces built-in rules). */
export function hasProjectCategory(name: string): boolean {
  return custom.has(key(name)) || custom.has(names().get(key(name))?.own ?? '');
}

/** Forget a project's own definition, so the built-in one (if any) is back. */
export function unregisterCategory(name: string): void {
  custom.delete(key(name));
  index = undefined;
}

/** Every category with where it comes from: built-in, or the project's (overriding a built-in or new). */
export function categoryList(): {
  name: string;
  query?: string;
  where: 'here' | 'anywhere';
  source: 'built-in' | 'project';
}[] {
  return categoryNames().map((n) => {
    const c = getCategory(n)!;
    return {
      name: n,
      query: categoryQuery(c),
      where: c.where ?? 'here',
      source: custom.has(n) ? 'project' : 'built-in',
    };
  });
}

export function categoryNames(): string[] {
  return [...new Set([...Object.keys(builtins), ...custom.keys()])].sort();
}
