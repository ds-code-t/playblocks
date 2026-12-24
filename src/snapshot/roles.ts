// Implicit ARIA roles, accessible names, values, and states for canonical markup.
import { chosenByTick, rolesOfTypes } from '../element-types/index.ts';
import { editDistance, keptShort } from '../registry/index.ts';
import { IdBook } from './ids.ts';
import { ATTR, type SNode } from './model.ts';
import { wordsUnseen } from './stylewords.ts';
import { type Written, writtenOf } from './written.ts';

/**
 * A text as a name of an element holds it: its spacing tidied, and without the signs of no width that only say where a
 * line or a word may break, or keep an empty line its height: nobody reads them. It runs in the tab too
 * (serialized: nothing outside it is used).
 */
export function norm(s: string | null | undefined): string {
  return (s ?? '')
    .replace(/[\u00ad\u200b\u2060\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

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

export const NAME_FROM_CONTENT = new Set([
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
  'alert',
]);

/**
 * Whether a `<th>` titles its row or its column: as its scope says; in the table's head its column;
 * else its row where a value stands beside it (a cell with something in it), as a browser tells it.
 * One that holds what says that it is a title is the cell round that (jqGrid).
 */
function headerRole(th: Element): string {
  if (th.querySelector('[role=columnheader], [role=rowheader]')) return 'generic';
  const scope = th.getAttribute('scope')?.trim().toLowerCase();
  if (scope) return scope.startsWith('row') ? 'rowheader' : 'columnheader';
  if (th.closest('thead')) return 'columnheader';
  const beside = [...(th.parentElement?.children ?? [])];
  return beside.some((c) => c.tagName === 'TD' && norm(c.textContent)) ? 'rowheader' : 'columnheader';
}

/** A text box that offers suggestions, or says it opens a list to choose from: a combobox, with no role that says so. */
export const OPENS_LIST = 'input[list], input[aria-haspopup="listbox"]';
const opensList = (el: Element) => el.hasAttribute('list') || el.getAttribute('aria-haspopup') === 'listbox';

export function roleOf(el: Element): string {
  const explicit = el.getAttribute('role')?.trim().split(/\s+/)[0];
  // A drop-down that says so of its text box and of what is drawn round it is the text box (Vuetify).
  if (explicit === 'combobox' && el.querySelector('[role="combobox"]')) return 'generic';
  if (explicit) return explicit;
  const tag = el.tagName.toLowerCase();
  if (tag === 'a' || tag === 'area') return el.hasAttribute('href') ? 'link' : 'generic';
  if (tag === 'input') {
    const role = INPUT_ROLES[(el.getAttribute('type') ?? 'text').toLowerCase()] ?? 'textbox';
    return (role === 'textbox' || role === 'searchbox') && opensList(el) ? 'combobox' : role;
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
  if (tag === 'th') return headerRole(el);
  return TAG_ROLES[tag] ?? 'generic';
}

/** Elements whose text stands apart from its neighbours (a browser puts a space around it). */
export const SPACED =
  /^(address|article|aside|blockquote|br|caption|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|option|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul|pb-[\w-]+)$/;

/**
 * What is worked out once for a tree that is not changed meanwhile: each element's words (a row's
 * are its cells', and the table's are its rows'), and which element an id or a label names.
 */
export class Known extends IdBook {
  readonly words = new Map<Element, string>();
  /** The elements nobody sees, whose own words say nothing in what holds them; none where words are asked as they stand. */
  unseen?: ReadonlySet<Element>;
}

/** Whether an element is a part that opens, and shut: it is drawn, and the words right in it are not. */
export const shut = (el: Element): boolean => el.localName === 'details' && !el.hasAttribute('open');

/** An element's words as they stand, its block parts kept apart. */
function wordsIn(el: Element, known?: Known): string {
  let out = known?.words.get(el);
  if (out !== undefined) return out;
  out = '';
  const says = !known?.unseen || !(known.unseen.has(el) || shut(el) || wordsUnseen(el));
  for (let c = el.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 3) out += says ? (c as Text).data : '';
    else if (c.nodeType === 1) {
      const t = wordsIn(c as Element, known);
      out += SPACED.test((c as Element).localName.toLowerCase()) ? ` ${t} ` : t;
    }
  }
  known?.words.set(el, out);
  return out;
}

/**
 * The text a person reads in an element: like `textContent`, but block parts and cells are kept
 * apart ("Ann Delete" for a table row, not "AnnDelete"), as a browser's name from content does.
 */
export const contentText = (el: Element, known?: Known): string => norm(wordsIn(el, known));

/** The words of the elements a name is made of. One that names itself among them says its own label there. */
function byIds(from: Element, ids: string, known: Known): string {
  return ids
    .split(/\s+/)
    .map((id) => known.byId(from, id))
    .filter((e): e is Element => !!e)
    .map((e) => (e === from && norm(e.getAttribute('aria-label'))) || contentText(e, known))
    .join(' ');
}

/** Text of a <label> associated with a form control. */
export function explicitLabel(el: Element, known: Known): string {
  const l = known.labelsOf(el)[0];
  if (l) return contentText(l, known);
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

/** What a browser draws on a button the page gives no value, in English: where the browser was not asked. */
export const UNNAMED_BUTTON: Readonly<Record<string, string>> = { submit: 'Submit', reset: 'Reset' };

/** The types of input that draw no prompt, whatever their `placeholder` says: the browser shows parts of its own in them. */
export const NO_PROMPT = /^(?:date|time|month|week|datetime-local)$/;

/**
 * What a person reads on a button made of an `<input>`: its value in the letters a style draws, or
 * what the browser draws where the page gives none; undefined for any other element.
 */
export function buttonWords(el: Element): string | undefined {
  if (el.localName.toLowerCase() !== 'input') return undefined;
  const type = (el.getAttribute('type') ?? '').toLowerCase();
  if (!/^(submit|button|reset)$/.test(type)) return undefined;
  return norm(el.getAttribute(ATTR.words) ?? el.getAttribute('value') ?? UNNAMED_BUTTON[type]);
}

/** What a person ticks: its words stand behind it as often as in front, and those on it may say its state alone. */
export const TICKED = /^(checkbox|radio|switch)$/;

export function nameOf(el: Element, role: string, known: Known): string {
  const lb = el.getAttribute('aria-labelledby');
  if (lb) {
    const t = byIds(el, lb, known);
    if (t) return t;
  }
  const al = norm(el.getAttribute('aria-label'));
  if (al) return al;
  const tag = el.tagName.toLowerCase();
  const onButton = buttonWords(el);
  if (onButton !== undefined) return onButton;
  // What is switched or ticked is called by its label; the words on it say how it stands (On, Off).
  if (TICKED.test(role)) {
    const l = explicitLabel(el, known);
    if (l) return l;
  }
  if (tag === 'input' || tag === 'select' || tag === 'textarea') {
    // In the letters a style draws, where it draws others.
    const drawn = el.getAttribute(ATTR.words);
    const l = explicitLabel(el, known);
    if (l) return l;
    return norm(el.getAttribute('title') || drawn || el.getAttribute('placeholder'));
  }
  if (tag === 'img') return norm(el.getAttribute('alt') || el.getAttribute('title'));
  if (tag === 'table') {
    const cap = el.querySelector('caption');
    if (cap) return contentText(cap, known);
  }
  if (tag === 'fieldset') {
    const lg = el.querySelector('legend');
    if (lg) return contentText(lg, known);
  }
  if (NAME_FROM_CONTENT.has(role)) return nameShort(contentText(el, known));
  return norm(el.getAttribute('title'));
}

/** What an element is named by of the words in it: how they begin. */
export const nameShort = (words: string): string => keptShort(words, 200);
/** Its name in full, where that is how the words in it begin. */
export function wholeName(n: Pick<SNode, 'el' | 'name'>, known?: Known): string {
  const words = contentText(n.el, known);
  return words.length > n.name.length && nameShort(words) === n.name ? words : n.name;
}

export function controlValue(el: Element): string | undefined {
  const onButton = buttonWords(el);
  if (onButton !== undefined) return onButton || undefined;
  const v = el.getAttribute(ATTR.value);
  if (v !== null) return v;
  const tag = el.tagName.toLowerCase();
  if (tag === 'input') {
    const type = (el.getAttribute('type') ?? 'text').toLowerCase();
    if (['checkbox', 'radio', 'image', 'hidden'].includes(type)) return undefined;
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
  // A bar's number: a native one's, or what the page says it is at.
  if (tag === 'progress' || tag === 'meter') return el.getAttribute('value') ?? undefined;
  return el.getAttribute('aria-valuenow') ?? undefined;
}

/**
 * Whether a number that `controlValue` gives of an element is written as a program writes one, with a point
 * whatever the locale: what a browser says its own field for a number or a range holds, and what a page says
 * of a bar and of a control it draws itself (`aria-valuenow`). An app's control, which has a path in its
 * window's tree, says its number as a person reads it there.
 */
export function holdsPointed(el: Element): boolean {
  if (el.hasAttribute(ATTR.path)) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'input') return /^(?:number|range)$/i.test(el.getAttribute('type') ?? '');
  return tag !== 'textarea' && tag !== 'select';
}

/** A label of a field draws a lone "*" before or after it, or in a part of it: the field is required. */
function starredLabel(el: Element, known: Known): boolean {
  if (!/^(input|select|textarea)$/i.test(el.localName)) return false;
  const around = el.closest('label');
  const labels = [...known.labelsOf(el), ...(around ? [around] : [])];
  const star = (x: Element) =>
    /^\s*\*\s*$/.test(x.getAttribute('data-pb-before') ?? '') ||
    /^\s*\*\s*$/.test(x.getAttribute('data-pb-after') ?? '');
  return labels.some((l) => [l, ...l.querySelectorAll('span, abbr, b')].some(star));
}

/** What an element is in because of itself or an element around it: a fieldset that is off, something inert, busy. */
export interface InStates {
  off: boolean;
  inert: boolean;
  busy: boolean;
}

/** An element's, from its parent's (worked out from the elements around it when not handed in). */
export function inStatesOf(el: Element, around?: InStates): InStates {
  const up = around ?? (el.parentElement ? inStatesOf(el.parentElement) : undefined);
  return {
    off: !!up?.off || (el.localName.toLowerCase() === 'fieldset' && el.hasAttribute('disabled')),
    inert: !!up?.inert || el.hasAttribute('inert'),
    busy: !!up?.busy || el.getAttribute('aria-busy') === 'true',
  };
}

/**
 * Whether a fieldset that is off switches an element off: one round it as the page wrote both, in the same page or
 * shadow root (it reaches into no component), and not for what stands in its first legend.
 */
export function offByFieldset(el: Element, page: Written): boolean {
  const is = (e: Element, tag: string) => e.localName.toLowerCase() === tag;
  for (let e = el, up = page.upIn(e); up; e = up, up = page.upIn(e))
    if (is(up, 'fieldset') && up.hasAttribute('disabled'))
      if (!is(e, 'legend') || page.beside(e).find((x) => is(x, 'legend')) !== e) return true;
  return false;
}

/**
 * Whether a box is ticked partly (a dash: some of what it stands for is chosen), so neither checked
 * nor unchecked: the page's own tick says so, or, on what has none or an empty one, `aria-checked`, or
 * `aria-pressed` on a button that is pressed or not.
 */
export function tickedPartly(el: Element): boolean {
  const own = el.getAttribute(ATTR.checked);
  const says = (a: string) => el.getAttribute(a) === 'mixed';
  return own === 'mixed' || (own !== 'true' && (says('aria-checked') || says('aria-pressed')));
}

/**
 * What the markup says of a node's states, noted as the snapshot is taken, each by its word in the
 * grammar: the state table's snapshot rules read them (src/element-types/states.ts).
 */
export function statesOf(el: Element, role: string, within: InStates, known: Known): string[] {
  const s: string[] = [];
  const attr = (n: string) => el.getAttribute(n);
  const partly = tickedPartly(el);
  const selected = el.hasAttribute('selected') || attr('aria-selected') === 'true';
  // One of a group chosen by a tick is ticked where it says it is selected (a radio button of Windows).
  const byTick = chosenByTick(role);
  const checked =
    !partly &&
    (attr(ATTR.checked) === 'true' ||
      attr('aria-checked') === 'true' ||
      (el.hasAttribute('checked') && attr(ATTR.checked) !== 'false') ||
      (byTick && selected));
  // Not ticked is noted where it can be ticked: it says so itself, or it is a control whose value
  // is its tick (the types that say so).
  if (checked) s.push('checked');
  // A box that is partly ticked is neither.
  else if (!partly && (el.hasAttribute('aria-checked') || rolesOfTypes('value:checked').has(role)))
    s.push('unchecked');
  const off = el.hasAttribute('disabled') || attr('aria-disabled') === 'true';
  if (off || (within.off && offByFieldset(el, writtenOf(el.ownerDocument)))) s.push('disabled');
  if (selected && !byTick) s.push('selected');
  const exp = attr('aria-expanded');
  // A native disclosure, told by itself or by the summary a person presses.
  const up = el.localName.toLowerCase() === 'summary' ? el.parentElement : el;
  const own = up?.localName.toLowerCase() === 'details' ? up : undefined;
  if (exp === 'true' || (exp === null && own?.hasAttribute('open'))) s.push('expanded');
  else if (exp === 'false' || own) s.push('collapsed');
  if (el.hasAttribute('required') || attr('aria-required') === 'true' || starredLabel(el, known))
    s.push('required');
  if (el.hasAttribute('readonly') || attr('aria-readonly') === 'true') s.push('read-only');
  // The states of src/element-types/states.ts, the same on every surface's markup.
  if (within.inert) s.push('inert');
  if (attr('aria-invalid') === 'true' || el.hasAttribute(ATTR.userInvalid)) s.push('invalid');
  if (within.busy) s.push('busy');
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

/** The roles there are: those WAI-ARIA names, and what a capture says of what ARIA has no word for (a window, a text). */
const ROLES: ReadonlySet<string> = new Set(
  `alert alertdialog application article banner blockquote button caption cell checkbox code columnheader
  combobox comment complementary contentinfo definition deletion dialog directory document emphasis feed
  figure form frame generic grid gridcell group heading image img insertion label link list listbox listitem
  log main mark marquee math menu menubar menuitem menuitemcheckbox menuitemradio meter navigation none
  note option pane paragraph presentation progressbar radio radiogroup region row rowgroup rowheader
  scrollbar search searchbox separator slider spinbutton status strong subscript suggestion superscript
  switch tab table tablist tabpanel term text textbox time timer toolbar tooltip tree treegrid treeitem
  window`.split(/\s+/),
);

/**
 * The roles a name that is none may be a slip for, the nearest first (`bottun`: button); undefined for a
 * role there is. A page may give an element any word for its role, so a name like none of them is no slip.
 */
export function rolesLike(role: string): string[] | undefined {
  const name = role.toLowerCase();
  if (ROLES.has(name) || /^(?:doc|graphics)-/.test(name)) return undefined;
  const most = name.length < 5 ? 1 : 2;
  return [...ROLES]
    .map((r) => ({ r, off: editDistance(r, name, most) }))
    .filter((x) => x.off <= most)
    .sort((a, b) => a.off - b.off)
    .map((x) => x.r);
}
