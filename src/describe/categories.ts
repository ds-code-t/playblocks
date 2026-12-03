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
  textbox: { roles: ['textbox', 'searchbox', 'spinbutton'] },
  'text box': { roles: ['textbox', 'searchbox', 'spinbutton'] },
  spinbutton: { roles: ['spinbutton'] },
  'number field': { roles: ['spinbutton'] },
  field: { roles: ['textbox', 'searchbox', 'combobox', 'spinbutton'] },
  input: { roles: ['textbox', 'searchbox', 'spinbutton', 'checkbox', 'radio', 'combobox', 'slider'] },
  searchbox: { roles: ['searchbox'] },
  checkbox: { roles: ['checkbox'] },
  radio: { roles: ['radio'] },
  'radio button': { roles: ['radio'] },
  switch: { roles: ['switch'] },
  dropdown: { roles: ['combobox', 'listbox'] },
  select: { roles: ['combobox', 'listbox'] },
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
  'menu item': { roles: ['menuitem', 'menuitemcheckbox', 'menuitemradio'] },
  menuitem: { roles: ['menuitem', 'menuitemcheckbox', 'menuitemradio'] },
  dialog: { roles: ['dialog', 'alertdialog'] },
  alert: { roles: ['alert', 'alertdialog'] },
  image: { roles: ['img'] },
  icon: { roles: ['img'] },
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
  toggle: { roles: [], query: 'role=switch OR css=[aria-pressed]' },
  modal: { roles: ['dialog', 'alertdialog'] },
  frame: { roles: [], css: 'iframe, frame' },
  iframe: { roles: [], css: 'iframe, frame' },
  loading: {
    roles: [],
    css: '[aria-busy="true"], [role="progressbar"], .loading, .spinner, [data-loading="true"]',
  },
  element: { roles: [] },
};

const custom = new Map<string, Category>();

function key(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Register or override a category, for example registerCategory('Card', { roles: [], css: '.card' }). */
export function registerCategory(name: string, cat: Omit<Category, 'roles'> & { roles?: string[] }): void {
  if (cat.query && ((cat.roles?.length ?? 0) > 0 || cat.css))
    throw new PbError('E_INPUT', `category "${name}" sets both query and roles/css; set one or the other`);
  custom.set(key(name), { ...cat, roles: cat.roles ?? [] });
}

/** Look up a category by name; plural forms are accepted. */
export function getCategory(name: string): Category | undefined {
  const k = key(name);
  const found = custom.get(k) ?? builtins[k];
  if (found) return found;
  if (k.endsWith('es') && (custom.get(k.slice(0, -2)) ?? builtins[k.slice(0, -2)])) {
    return custom.get(k.slice(0, -2)) ?? builtins[k.slice(0, -2)];
  }
  if (k.endsWith('s')) return custom.get(k.slice(0, -1)) ?? builtins[k.slice(0, -1)];
  return undefined;
}

export function categoryNames(): string[] {
  return [...new Set([...Object.keys(builtins), ...custom.keys()])].sort();
}
