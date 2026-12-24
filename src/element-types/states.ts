// How each state shows: the one table. A state is a word of the grammar (which says what it is, its
// opposite and the tag it needs); this table is the shipped default of how it is told, one row per
// state, with its rule in the frame (`snapshot`, on a stored node), which a step on a page and a
// step on a driver both read, as a filter and as a check alike. A row also says what the state
// may be asked of: an element unless it says otherwise; a value, a name, a step or a kept picture is told by
// what holds those (the runner and the evaluator), and the row says so. Every default is overridable,
// found nearest first: a variant's `states` part, its type's, the type it is a kind of, a profile's
// or the project's meaning (`state:<word>` in a grammar file), then the row here (`stateShows` in
// categories.ts).

import { rolesOfTypes } from './categories.ts';

/** A stored node, as a snapshot rule reads it: its markup, its role, and what the snapshot noted of it. */
interface StoredNode {
  el: Element;
  role: string;
  tag: string;
  /** What the snapshot noted when it was taken (checked, disabled, expanded, read-only …). */
  states: string[];
  /** The text it shows. */
  text: string;
  value?: string;
  /** What it says is chosen, where the page draws a drop-down round it or in it. */
  list?: { chosen: string };
  /** How far a person is from seeing it. */
  level?: string;
  /** What it takes to show it, when it is reachable. */
  reveal?: readonly { action: string }[];
}

/** What a state may be asked of. */
type StateSubject = 'element' | 'value' | 'name' | 'step' | 'picture';

interface StateRow {
  /** What the state may be asked of: an element when unsaid. The rules here tell it of an element. */
  of?: readonly StateSubject[];
  /**
   * Whether it holds only of what a person sees (true) or only of what a person cannot see
   * (false): a thing asked to be in the second (`hidden`, `not visible`) is looked for among what
   * is not shown too.
   */
  shown?: boolean;
  /** In the frame. */
  snapshot?: (n: StoredNode) => boolean;
  /** It is told by what the element holds: where nobody says what that is, nothing tells it. */
  holds?: true;
}

/**
 * What a person acts on, as a selector: a control, a link, anything Tab reaches or with a click
 * handler, and the widget roles.
 */
const ACTIONABLE =
  'a[href], button, input:not([type="hidden"]), select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"]), [onclick], [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="slider"], [role="spinbutton"], [role="textbox"], [role="combobox"], [role="searchbox"], [role="treeitem"]';

/** The roles a person acts on (a desktop control has its role, not a tag). */
const ACTION_ROLES =
  /^(button|link|checkbox|radio|switch|tab|menuitem|menuitemcheckbox|menuitemradio|option|slider|spinbutton|textbox|combobox|searchbox|treeitem)$/;

const ON_BOTH: readonly StateSubject[] = ['element', 'value'];
const ON_VALUE: readonly StateSubject[] = ['value'];
const ON_STEP: readonly StateSubject[] = ['step'];

/** The roles a field has, for asking whether one may be left empty. */
const FIELD_ROLES = /^(textbox|searchbox|combobox|spinbutton|listbox|checkbox|radio)$/;
/** The roles of what takes typing. */
const TYPED_ROLES = /^(textbox|searchbox|combobox|spinbutton)$/;

/**
 * Drawn for a person to see, as the frame has it: in the window, or out of it with only scrolling
 * between (with auto-scroll off a check asks that it is in the window too).
 */
export const drawn = (n: Pick<StoredNode, 'level' | 'reveal'>): boolean =>
  n.level === 'visible' ||
  (n.level === 'reachable' && !!n.reveal?.length && n.reveal.every((r) => r.action === 'scroll'));

/** Whether a role is one of a group of which one is chosen by a tick: chosen, it is checked and selected alike. */
export const chosenByTick = (role: string): boolean => role === 'radio' || role === 'menuitemradio';
const ticked = (n: StoredNode, how: 'checked' | 'unchecked'): boolean =>
  chosenByTick(n.role) && n.states.includes(how);

/**
 * The option of a browser's own drop-down that only asks for a choice (`Pick a town`): the first, with no value,
 * which nobody can choose.
 */
export function promptOption(select: Element): Element | undefined {
  const first = select.querySelector('option');
  const asks =
    !!first && !first.getAttribute('value') && ['disabled', 'hidden'].some((a) => first.hasAttribute(a));
  return asks ? first : undefined;
}

/**
 * Whether something is set in an element: a box, a radio button or a switch is ticked, if only partly (neither
 * checked nor unchecked); a field holds what is typed or chosen in it, a drop-down none where it only asks for a
 * choice, and anything else its text.
 */
const filled = (n: StoredNode): boolean => {
  if (rolesOfTypes('value:checked').has(n.role)) return !n.states.includes('unchecked');
  if (n.tag === 'select') return !!n.value && !promptOption(n.el)?.hasAttribute('selected');
  return !!(n.list ? n.list.chosen : n.value || n.text.trim());
};

/** How each of the grammar's states shows. */
export const STATE_TABLE: Record<string, StateRow> = {
  // ----- whether it is there and whether it shows
  visible: { snapshot: drawn, shown: true },
  displayed: { snapshot: drawn, shown: true },
  invisible: { snapshot: (n) => !drawn(n), shown: false },
  hidden: { snapshot: (n) => !drawn(n), shown: false },
  present: { snapshot: () => true },
  // ----- controls
  checked: {
    snapshot: (n) => n.states.includes('checked'),
  },
  // Asked of what can be ticked: a box, a radio button, a switch, or what says it is ticked or not.
  unchecked: {
    snapshot: (n) => n.states.includes('unchecked'),
  },
  selected: {
    snapshot: (n) => n.states.includes('selected') || ticked(n, 'checked'),
  },
  unselected: {
    snapshot: (n) =>
      ticked(n, 'unchecked') ||
      (!n.states.includes('selected') &&
        !ticked(n, 'checked') &&
        (n.tag === 'option' || n.el.hasAttribute('aria-selected'))),
  },
  enabled: { snapshot: (n) => !n.states.includes('disabled') },
  disabled: { snapshot: (n) => n.states.includes('disabled') },
  expanded: {
    snapshot: (n) => n.states.includes('expanded'),
  },
  collapsed: {
    snapshot: (n) => n.states.includes('collapsed'),
  },
  // A window's own state: on the web, a closed disclosure or a data marker is minimized, full
  // screen or a marker maximized.
  minimized: {
    snapshot: (n) => n.states.includes('minimized') || (n.tag === 'details' && !n.el.hasAttribute('open')),
  },
  maximized: {
    snapshot: (n) => n.states.includes('maximized'),
  },
  pressed: {
    snapshot: (n) => n.states.includes('pressed'),
  },
  unpressed: {
    snapshot: (n) => n.states.includes('unpressed'),
  },
  // ----- fields
  // A "*" drawn by its label's ::before or ::after marks it required too.
  required: {
    snapshot: (n) => n.states.includes('required'),
  },
  // Asked of a field.
  optional: {
    snapshot: (n) => !n.states.includes('required') && FIELD_ROLES.test(n.role),
  },
  focused: {
    snapshot: (n) => n.el.hasAttribute('data-pb-focused'),
  },
  // Asked of what takes typing.
  editable: {
    snapshot: (n) =>
      (TYPED_ROLES.test(n.role) || n.tag === 'select') &&
      !n.states.includes('disabled') &&
      !n.states.includes('read-only'),
  },
  'read-only': { snapshot: (n) => n.states.includes('read-only') },
  // A value is empty or blank too (`valueState` in src/lexicon/evaluate.ts tells it there).
  empty: { of: ON_BOTH, snapshot: (n) => !filled(n), holds: true },
  filled: { snapshot: filled, holds: true },
  // What is ticked is never blank: it holds no text.
  blank: {
    of: ON_BOTH,
    snapshot: (n) =>
      !filled(n) || (!rolesOfTypes('value:checked').has(n.role) && !(n.value ?? n.text).trim()),
    holds: true,
  },
  invalid: {
    snapshot: (n) => n.states.includes('invalid'),
  },
  valid: {
    snapshot: (n) => !n.states.includes('invalid'),
  },
  inert: { snapshot: (n) => n.states.includes('inert') },
  // Something a person acts on (a control, a link, anything Tab reaches or with a click handler, or
  // what sits inside one: an image in a link), and can act on now: not inert, not disabled. Per
  // element, not per type: a plain label or text is not interactive. The selector is written out
  // in full: the rule is sent to the page as text.
  interactive: {
    snapshot: (n) => {
      let actionable = ACTION_ROLES.test(n.role);
      try {
        actionable ||= !!n.el.closest(ACTIONABLE);
      } catch {}
      return actionable && !n.states.includes('inert') && !n.states.includes('disabled');
    },
  },
  busy: { snapshot: (n) => n.states.includes('busy') },
  current: {
    snapshot: (n) => n.states.includes('current'),
  },
  // ----- asked of a value: the runner tells its truth, or whether its reference resolved
  true: { of: ON_VALUE },
  false: { of: ON_VALUE },
  truthy: { of: ON_VALUE },
  falsy: { of: ON_VALUE },
  resolved: { of: ON_VALUE },
  // ----- asked of the name a value is saved under: what was saved there answers
  saved: { of: ['name'] },
  // ----- asked of a step: the run's record of it answers
  running: { of: ON_STEP },
  finished: { of: ON_STEP },
  passed: { of: ON_STEP },
  failed: { of: ON_STEP },
  // ----- asked of a kept picture: the comparison with the page answers
  alike: { of: ['picture'] },
};

/** The shipped row of a state. */
export function stateRow(name: string): StateRow | undefined {
  return Object.hasOwn(STATE_TABLE, name) ? STATE_TABLE[name] : undefined;
}

/** Whether a state (as a description holds it, `not` in front kept) holds only of what a person cannot see. */
export function seeksUnseen(state: string): boolean {
  const not = state.startsWith('not ');
  const row = stateRow(not ? state.slice(4) : state);
  return row?.shown === (not ? true : false);
}

/** What a state may be asked of: its row's say, else an element (a project's own state is one of an element). */
export function stateAskedOf(name: string): readonly StateSubject[] {
  return stateRow(name)?.of ?? ['element'];
}
