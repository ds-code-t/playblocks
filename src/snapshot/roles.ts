// Implicit ARIA roles, accessible names, values, and states for canonical markup.
import { rolesOfTypes } from '../element-types/index.ts';
import { byIdFrom, naming } from './ids.ts';
import { ATTR } from './model.ts';

export const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();

export const INPUT_ROLES: Record<string, string> = {
  text: 'textbox',
  email: 'textbox',
  tel: 'textbox',
  url: 'textbox',
  password: 'textbox',
  search: 'searchbox',
  checkbox: 'checkbox',
  radio: 'radio',
  number: 'spinbutton',
  range: 'slider',
  submit: 'button',
  button: 'button',
  reset: 'button',
  image: 'button',
  hidden: 'none',
  date: 'textbox',
  'datetime-local': 'textbox',
  time: 'textbox',
  month: 'textbox',
  week: 'textbox',
  file: 'button',
  color: 'button',
};

export const TAG_ROLES: Record<string, string> = {
  button: 'button',
  textarea: 'textbox',
  option: 'option',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  h5: 'heading',
  h6: 'heading',
  table: 'table',
  tr: 'row',
  td: 'cell',
  th: 'columnheader',
  ul: 'list',
  ol: 'list',
  li: 'listitem',
  nav: 'navigation',
  main: 'main',
  aside: 'complementary',
  form: 'form',
  dialog: 'dialog',
  details: 'group',
  summary: 'button',
  fieldset: 'group',
  progress: 'progressbar',
  meter: 'meter',
  menu: 'list',
  article: 'article',
  // Desktop markup tags.
  'pb-window': 'window',
  'pb-pane': 'group',
  'pb-menubar': 'menubar',
  'pb-menu': 'menu',
  'pb-menuitem': 'menuitem',
  'pb-tree': 'tree',
  'pb-treeitem': 'treeitem',
  'pb-tab': 'tab',
  'pb-tablist': 'tablist',
  'pb-statusbar': 'status',
  'pb-toolbar': 'toolbar',
  'pb-text': 'text',
  'pb-document': 'document',
  'pb-titlebar': 'banner',
  'pb-scrollbar': 'scrollbar',
};

export const LANDMARKS = new Set([
  'main',
  'navigation',
  'banner',
  'contentinfo',
  'complementary',
  'region',
  'form',
  'search',
  'dialog',
  'alertdialog',
  'window',
]);

export const CONTROLS = new Set([
  'textbox',
  'searchbox',
  'combobox',
  'listbox',
  'checkbox',
  'radio',
  'spinbutton',
  'slider',
  'switch',
]);

export const INTERACTIVE = new Set([
  ...CONTROLS,
  'button',
  'link',
  'option',
  'tab',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'treeitem',
]);

const NAME_FROM_CONTENT = new Set([
  'button',
  'link',
  'heading',
  'cell',
  'columnheader',
  'rowheader',
  'option',
  'tab',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'treeitem',
  'listitem',
  'checkbox',
  'radio',
  'switch',
  'row',
  'text',
  'status',
]);

export function roleOf(el: Element): string {
  const explicit = el.getAttribute('role')?.trim().split(/\s+/)[0];
  if (explicit) return explicit;
  const tag = el.tagName.toLowerCase();
  if (tag === 'a' || tag === 'area') return el.hasAttribute('href') ? 'link' : 'generic';
  if (tag === 'input') {
    const role = INPUT_ROLES[(el.getAttribute('type') ?? 'text').toLowerCase()] ?? 'textbox';
    // A text box with a list of suggestions is a combobox (HTML-AAM).
    return (role === 'textbox' || role === 'searchbox') && el.hasAttribute('list') ? 'combobox' : role;
  }
  if (tag === 'select')
    return el.hasAttribute('multiple') || Number(el.getAttribute('size') ?? 0) > 1 ? 'listbox' : 'combobox';
  if (tag === 'img') return el.getAttribute('alt') === '' ? 'presentation' : 'img';
  if (tag === 'section')
    return el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby') ? 'region' : 'generic';
  if (tag === 'header' || tag === 'footer') {
    const inSection = el.parentElement?.closest('article, aside, main, nav, section');
    if (inSection) return 'generic';
    return tag === 'header' ? 'banner' : 'contentinfo';
  }
  return TAG_ROLES[tag] ?? 'generic';
}

/** Elements whose text stands apart from its neighbours (a browser puts a space around it). */
const SPACED =
  /^(address|article|aside|blockquote|br|caption|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|option|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul|pb-[\w-]+)$/;

/**
 * The text a person reads in an element: like `textContent`, but block parts and cells are kept
 * apart ("Ann Delete" for a table row, not "AnnDelete"), as a browser's name from content does.
 */
export function contentText(el: Element): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      out += (node as Text).data;
      return;
    }
    if (node.nodeType !== 1) return;
    const spaced = SPACED.test((node as Element).tagName.toLowerCase());
    if (spaced) out += ' ';
    for (const c of node.childNodes) walk(c);
    if (spaced) out += ' ';
  };
  for (const c of el.childNodes) walk(c);
  return norm(out);
}

function textOf(el: Element): string {
  return contentText(el);
}

function byIds(from: Element, ids: string): string {
  return ids
    .split(/\s+/)
    .map((id) => byIdFrom(from, id))
    .filter((e): e is HTMLElement => !!e)
    .map((e) => textOf(e))
    .join(' ');
}

/** Text of a <label> associated with a form control. */
export function explicitLabel(el: Element): string {
  const id = el.getAttribute('id');
  if (id) {
    const l = naming(el, 'for').find((x) => x.tagName === 'LABEL');
    if (l) return textOf(l);
  }
  const wrap = el.closest('label');
  if (wrap) {
    // Text of the wrapping label without the control's own text.
    return norm(
      [...wrap.childNodes]
        .filter((n) => n !== el && !(n as Element).contains?.(el))
        .map((n) => n.textContent)
        .join(' '),
    );
  }
  return '';
}

export function nameOf(el: Element, role: string): string {
  const lb = el.getAttribute('aria-labelledby');
  if (lb) {
    const t = byIds(el, lb);
    if (t) return t;
  }
  const al = norm(el.getAttribute('aria-label'));
  if (al) return al;
  const tag = el.tagName.toLowerCase();
  if (tag === 'input' || tag === 'select' || tag === 'textarea') {
    const type = (el.getAttribute('type') ?? '').toLowerCase();
    if (['submit', 'button', 'reset'].includes(type))
      return norm(el.getAttribute('value')) || (type === 'submit' ? 'Submit' : '');
    const l = explicitLabel(el);
    if (l) return l;
    return norm(el.getAttribute('title') || el.getAttribute('placeholder'));
  }
  if (tag === 'img') return norm(el.getAttribute('alt') || el.getAttribute('title'));
  if (tag === 'table') {
    const cap = el.querySelector('caption');
    if (cap) return textOf(cap);
  }
  if (tag === 'fieldset') {
    const lg = el.querySelector('legend');
    if (lg) return textOf(lg);
  }
  if (NAME_FROM_CONTENT.has(role)) return textOf(el).slice(0, 200);
  return norm(el.getAttribute('title'));
}

export function controlValue(el: Element): string | undefined {
  const v = el.getAttribute(ATTR.value);
  if (v !== null) return v;
  const tag = el.tagName.toLowerCase();
  if (tag === 'input') {
    const type = (el.getAttribute('type') ?? 'text').toLowerCase();
    if (['checkbox', 'radio', 'submit', 'button', 'reset', 'image', 'hidden'].includes(type))
      return undefined;
    return el.getAttribute('value') ?? '';
  }
  if (tag === 'textarea') return el.textContent ?? '';
  if (tag === 'select') {
    // Every option chosen, their words joined, as the page reads them.
    const chosen = [...el.querySelectorAll('option[selected]')];
    const first = el.hasAttribute('multiple') ? null : el.querySelector('option');
    if (!chosen.length && first) chosen.push(first);
    return chosen.map((o) => norm(o.textContent)).join(', ');
  }
  return el.getAttribute('aria-valuenow') ?? undefined;
}

/** A label of a field draws a lone "*" before or after it, or in a part of it: the field is required. */
function starredLabel(el: Element): boolean {
  if (!/^(input|select|textarea)$/i.test(el.tagName)) return false;
  const id = el.getAttribute('id');
  const labels = [
    ...(id ? [...el.ownerDocument.querySelectorAll(`label[for="${CSS_ESCAPE(id)}"]`)] : []),
    ...(el.closest('label') ? [el.closest('label') as Element] : []),
  ];
  const star = (x: Element) =>
    /^\s*\*\s*$/.test(x.getAttribute('data-pb-before') ?? '') ||
    /^\s*\*\s*$/.test(x.getAttribute('data-pb-after') ?? '');
  return labels.some((l) => [l, ...l.querySelectorAll('span, abbr, b')].some(star));
}

/** An id written into a CSS selector. */
const CSS_ESCAPE = (s: string) => s.replace(/["\\]/g, '\\$&');

/**
 * What the markup says of a node's states, noted as the snapshot is taken, each by its word in the
 * grammar: the state table's snapshot rules read them (src/element-types/states.ts).
 */
export function statesOf(el: Element, role: string): string[] {
  const s: string[] = [];
  const attr = (n: string) => el.getAttribute(n);
  const checked =
    attr(ATTR.checked) === 'true' ||
    attr('aria-checked') === 'true' ||
    (el.hasAttribute('checked') && attr(ATTR.checked) !== 'false');
  // Not ticked is noted where it can be ticked: it says so itself, or it is a control whose value
  // is its tick (the types that say so).
  if (checked) s.push('checked');
  // A box that is partly ticked is neither.
  else if (
    attr('aria-checked') !== 'mixed' &&
    (el.hasAttribute('aria-checked') || rolesOfTypes('value:checked').has(role))
  )
    s.push('unchecked');
  if (el.hasAttribute('disabled') || attr('aria-disabled') === 'true' || el.closest('fieldset[disabled]'))
    s.push('disabled');
  if (el.hasAttribute('selected') || attr('aria-selected') === 'true') s.push('selected');
  const exp = attr('aria-expanded');
  if (exp === 'true' || (el.tagName.toLowerCase() === 'details' && el.hasAttribute('open')))
    s.push('expanded');
  else if (exp === 'false' || el.tagName.toLowerCase() === 'details') s.push('collapsed');
  if (el.hasAttribute('required') || attr('aria-required') === 'true' || starredLabel(el)) s.push('required');
  if (el.hasAttribute('readonly') || attr('aria-readonly') === 'true') s.push('read-only');
  // The states of src/element-types/states.ts, the same on every surface's markup.
  if (el.closest('[inert]')) s.push('inert');
  if (attr('aria-invalid') === 'true' || el.hasAttribute(ATTR.userInvalid)) s.push('invalid');
  if (el.closest('[aria-busy="true"]')) s.push('busy');
  if (attr('aria-pressed') === 'true') s.push('pressed');
  else if (attr('aria-pressed') === 'false') s.push('unpressed');
  const cur = attr('aria-current');
  if (cur && cur !== 'false') s.push('current');
  // A window's own state (a desktop window, or a page's marked panel): states.ts's minimized and
  // maximized, the same signs on every surface (desktop outcome verbs).
  if (el.hasAttribute('data-minimized') || attr('data-state') === 'minimized') s.push('minimized');
  else if (el.hasAttribute('data-maximized') || attr('data-state') === 'maximized') s.push('maximized');
  return s;
}
