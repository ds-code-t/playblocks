// How each state shows: the one table. A state is a word of the grammar (which says what it is, its
// opposite and the tag it needs); this table is the shipped default of how it is told, one row per
// state, with two rules: in a page (`filter`, run by the isolated in-page engine, as a filter and
// as a check alike) and in a snapshot (`snapshot`, on a stored node). A row also says what the state
// may be asked of: an element unless it says otherwise; a value, a step or a kept picture is told by
// what holds those (the runner and the evaluator), and the row says so. Every default is overridable,
// found nearest first: a variant's `states` part, its type's, the type it is a kind of, a profile's
// or the project's meaning (`state:<word>` in a grammar file), then the row here (`stateShows` in
// categories.ts).

/**
 * What the in-page engine gives a rule beside the element: each is its own function there, since a
 * rule is sent to the page as text and can close over nothing.
 */
interface PageHelp {
  /** A person could see it: drawn, not transparent. */
  shown(el: Element): boolean;
  disabled(el: Element): boolean;
  readOnly(el: Element): boolean;
  /** Text can be typed into it now. */
  editable(el: Element): boolean;
  /** It holds a value: what is typed or chosen, else its text. */
  filled(el: Element): boolean;
  /** The element with the focus, through shadow roots. */
  active(doc: Document): Element | null;
  /** What its ::before and ::after draw. */
  pseudo(el: Element): { before: string; after: string };
}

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
  /** How far a person is from seeing it. */
  level?: string;
  /** What it takes to show it, when it is reachable. */
  reveal?: readonly { action: string }[];
}

/** What a state may be asked of. */
type StateSubject = 'element' | 'value' | 'step' | 'picture';

interface StateRow {
  /** What the state may be asked of: an element when unsaid. The rules here tell it of an element. */
  of?: readonly StateSubject[];
  /** In a page (no closures: it is sent to the page as text). */
  filter?: (el: Element, p: PageHelp) => boolean;
  /** In a snapshot. */
  snapshot?: (n: StoredNode) => boolean;
}

/**
 * What a person acts on, as a selector: a control, a link, anything Tab reaches or with a click
 * handler, and the widget roles. (The in-page check of `interactive` spells it out, since it is sent
 * to the page as text.)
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
 * between (the page's rule, shown, does not ask where the window is; with auto-scroll off a check
 * asks that too).
 */
const drawn = (n: StoredNode): boolean =>
  n.level === 'visible' ||
  (n.level === 'reachable' && !!n.reveal?.length && n.reveal.every((r) => r.action === 'scroll'));

/** How each of the grammar's states shows. */
export const STATE_TABLE: Record<string, StateRow> = {
  // ----- whether it is there and whether it shows
  visible: { filter: (el, p) => p.shown(el), snapshot: drawn },
  displayed: { filter: (el, p) => p.shown(el), snapshot: drawn },
  invisible: { filter: (el, p) => !p.shown(el), snapshot: (n) => !drawn(n) },
  hidden: { filter: (el, p) => !p.shown(el), snapshot: (n) => !drawn(n) },
  present: { filter: (el) => el.isConnected, snapshot: () => true },
  // ----- controls
  checked: {
    filter: (el) => (el as HTMLInputElement).checked === true || el.getAttribute('aria-checked') === 'true',
    snapshot: (n) => n.states.includes('checked'),
  },
  // Asked of what can be ticked: a box, a radio button, a switch, or what says it is ticked or not.
  unchecked: {
    filter: (el) =>
      el.matches(
        'input[type=checkbox], input[type=radio], [aria-checked], [role=checkbox], [role=radio], [role=switch]',
      ) &&
      !(
        (el as HTMLInputElement).checked === true ||
        el.getAttribute('aria-checked') === 'true' ||
        el.getAttribute('aria-checked') === 'mixed'
      ),
    snapshot: (n) => n.states.includes('unchecked'),
  },
  selected: {
    filter: (el) =>
      (el as HTMLOptionElement).selected === true || el.getAttribute('aria-selected') === 'true',
    snapshot: (n) => n.states.includes('selected'),
  },
  unselected: {
    filter: (el) =>
      el.getAttribute('aria-selected') === 'false' ||
      (el.tagName === 'OPTION' && !(el as HTMLOptionElement).selected),
    snapshot: (n) =>
      !n.states.includes('selected') && (n.tag === 'option' || n.el.hasAttribute('aria-selected')),
  },
  enabled: { filter: (el, p) => !p.disabled(el), snapshot: (n) => !n.states.includes('disabled') },
  disabled: { filter: (el, p) => p.disabled(el), snapshot: (n) => n.states.includes('disabled') },
  expanded: {
    filter: (el) =>
      el.getAttribute('aria-expanded') === 'true' ||
      (el.tagName === 'DETAILS' && (el as HTMLDetailsElement).open),
    snapshot: (n) => n.states.includes('expanded'),
  },
  collapsed: {
    filter: (el) =>
      el.getAttribute('aria-expanded') === 'false' ||
      (el.tagName === 'DETAILS' && !(el as HTMLDetailsElement).open),
    snapshot: (n) => n.states.includes('collapsed'),
  },
  // A window's own state: on the web, a closed disclosure or a data marker is minimized, full
  // screen or a marker maximized.
  minimized: {
    filter: (el) =>
      (el.tagName === 'DETAILS' && !el.hasAttribute('open')) ||
      el.hasAttribute('data-minimized') ||
      el.getAttribute('data-state') === 'minimized',
    snapshot: (n) => n.states.includes('minimized') || (n.tag === 'details' && !n.el.hasAttribute('open')),
  },
  maximized: {
    filter: (el) =>
      el.matches(':fullscreen') ||
      el.hasAttribute('data-maximized') ||
      el.getAttribute('data-state') === 'maximized',
    snapshot: (n) => n.states.includes('maximized'),
  },
  pressed: {
    filter: (el) => el.getAttribute('aria-pressed') === 'true',
    snapshot: (n) => n.states.includes('pressed'),
  },
  unpressed: {
    filter: (el) => el.getAttribute('aria-pressed') === 'false',
    snapshot: (n) => n.states.includes('unpressed'),
  },
  // ----- fields
  // A "*" drawn by its label's ::before or ::after marks it required too.
  required: {
    filter: (el, p) =>
      (el as HTMLInputElement).required === true ||
      el.getAttribute('aria-required') === 'true' ||
      [...((el as HTMLInputElement).labels ?? [])].some((l) =>
        [l, ...l.querySelectorAll('span, abbr, b')].some((x) => {
          const d = p.pseudo(x);
          return /^\s*\*\s*$/.test(d.before) || /^\s*\*\s*$/.test(d.after);
        }),
      ),
    snapshot: (n) => n.states.includes('required'),
  },
  // Asked of a field.
  optional: {
    filter: (el, p) =>
      el.matches(
        'input:not([type=hidden], [type=button], [type=submit], [type=reset], [type=image], [type=range], [type=color], [type=file]), select, textarea, [role=textbox], [role=searchbox], [role=combobox], [role=spinbutton], [role=listbox], [role=checkbox], [role=radio]',
      ) &&
      !(el as HTMLInputElement).required &&
      el.getAttribute('aria-required') !== 'true' &&
      ![...((el as HTMLInputElement).labels ?? [])].some((l) =>
        [l, ...l.querySelectorAll('span, abbr, b')].some((x) => {
          const d = p.pseudo(x);
          return /^\s*\*\s*$/.test(d.before) || /^\s*\*\s*$/.test(d.after);
        }),
      ),
    snapshot: (n) => !n.states.includes('required') && FIELD_ROLES.test(n.role),
  },
  focused: {
    filter: (el, p) => el === p.active(el.ownerDocument),
    snapshot: (n) => n.el.hasAttribute('data-pb-focused'),
  },
  // Asked of what takes typing.
  editable: {
    filter: (el, p) => p.editable(el),
    snapshot: (n) =>
      (TYPED_ROLES.test(n.role) || n.tag === 'select') &&
      !n.states.includes('disabled') &&
      !n.states.includes('read-only'),
  },
  'read-only': { filter: (el, p) => p.readOnly(el), snapshot: (n) => n.states.includes('read-only') },
  // A value is empty or blank too (`valueState` in src/lexicon/evaluate.ts tells it there).
  empty: { of: ON_BOTH, filter: (el, p) => !p.filled(el), snapshot: (n) => !n.value && !n.text.trim() },
  filled: { filter: (el, p) => p.filled(el), snapshot: (n) => !!n.value || !!n.text.trim() },
  blank: {
    of: ON_BOTH,
    // A field holds its value; a box that is ticked, a button or anything else its text.
    filter: (el) => {
      const t = el.tagName;
      const own =
        (t === 'INPUT' &&
          !/^(checkbox|radio|submit|button|reset|image|hidden)$/i.test((el as HTMLInputElement).type)) ||
        t === 'TEXTAREA' ||
        t === 'SELECT';
      return !String(
        own ? (el as HTMLInputElement).value : ((el as HTMLElement).innerText ?? el.textContent ?? ''),
      ).trim();
    },
    snapshot: (n) => !(n.value ?? n.text).trim(),
  },
  invalid: {
    filter: (el) =>
      el.getAttribute('aria-invalid') === 'true' ||
      (typeof (el as HTMLInputElement).checkValidity === 'function' && el.matches(':user-invalid')),
    snapshot: (n) => n.states.includes('invalid'),
  },
  valid: {
    filter: (el) => el.getAttribute('aria-invalid') !== 'true' && !el.matches(':user-invalid'),
    snapshot: (n) => !n.states.includes('invalid'),
  },
  inert: { filter: (el) => !!el.closest('[inert]'), snapshot: (n) => n.states.includes('inert') },
  // Something a person acts on (a control, a link, anything Tab reaches or with a click handler, or
  // what sits inside one: an image in a link), and can act on now: not inert, not disabled. Per
  // element, not per type: a plain label or text is not interactive. The selector is written out
  // in full: the rule is sent to the page as text.
  interactive: {
    filter: (el) =>
      !!el.closest(
        'a[href], button, input:not([type="hidden"]), select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"]), [onclick], [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="slider"], [role="spinbutton"], [role="textbox"], [role="combobox"], [role="searchbox"], [role="treeitem"]',
      ) &&
      !el.closest('[inert]') &&
      !el.matches(':disabled') &&
      el.getAttribute('aria-disabled') !== 'true',
    snapshot: (n) => {
      let actionable = ACTION_ROLES.test(n.role);
      try {
        actionable ||= !!n.el.closest(ACTIONABLE);
      } catch {}
      return actionable && !n.states.includes('inert') && !n.states.includes('disabled');
    },
  },
  busy: { filter: (el) => !!el.closest('[aria-busy="true"]'), snapshot: (n) => n.states.includes('busy') },
  current: {
    filter: (el) => !!el.getAttribute('aria-current') && el.getAttribute('aria-current') !== 'false',
    snapshot: (n) => n.states.includes('current'),
  },
  // ----- asked of a value: the runner tells its truth, or whether its reference resolved
  true: { of: ON_VALUE },
  false: { of: ON_VALUE },
  truthy: { of: ON_VALUE },
  falsy: { of: ON_VALUE },
  resolved: { of: ON_VALUE },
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

/** What a state may be asked of: its row's say, else an element (a project's own state is one of an element). */
export function stateAskedOf(name: string): readonly StateSubject[] {
  return stateRow(name)?.of ?? ['element'];
}
