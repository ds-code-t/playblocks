// Element states (Dan, voice, 2026-12-05 22:16 to 22:29, locked; a rule for all of PlayBlocks).
// One registry: each state, its opposite, how a page shows it (a CSS selector for filters, and a
// check that runs in the page for assertions) and how a snapshot node shows it. States are ordinary
// filters and checks ("the checked Checkbox", "ensure ... is not inert"). An element type can say
// how one of its states is detected (Category.states: a CSS selector), inherited like the rest.

export interface StateDef {
  name: string;
  /** The opposite state's name. */
  opposite?: string;
  /** Other words for it in sentences. */
  words?: string[];
  /** A selector for filters; absent when only the in-page check can tell. */
  css?: string;
  /** The in-page check (no closures: it is sent to the page as text). */
  dom?: (el: Element) => boolean;
}

/** States added on 2026-12-05 beyond the ones descriptions and checks already had. */
export const NEW_STATES: StateDef[] = [
  {
    name: 'inert',
    opposite: 'interactive',
    css: '[inert], [inert] *',
    dom: (el) => !!el.closest('[inert]'),
  },
  {
    name: 'interactive',
    opposite: 'inert',
    css: ':not([inert]):not([inert] *)',
    dom: (el) => !el.closest('[inert]'),
  },
  {
    name: 'invalid',
    opposite: 'valid',
    words: ['in error'],
    css: '[aria-invalid="true"], :user-invalid',
    dom: (el) =>
      el.getAttribute('aria-invalid') === 'true' ||
      (typeof (el as HTMLInputElement).checkValidity === 'function' &&
        (el as HTMLInputElement).matches(':user-invalid')),
  },
  {
    name: 'valid',
    opposite: 'invalid',
    css: ':not([aria-invalid="true"]):not(:user-invalid)',
    dom: (el) => el.getAttribute('aria-invalid') !== 'true' && !el.matches(':user-invalid'),
  },
  {
    name: 'busy',
    css: '[aria-busy="true"]',
    dom: (el) => !!el.closest('[aria-busy="true"]'),
  },
  {
    name: 'pressed',
    opposite: 'unpressed',
    css: '[aria-pressed="true"]',
    dom: (el) => el.getAttribute('aria-pressed') === 'true',
  },
  {
    name: 'unpressed',
    opposite: 'pressed',
    css: '[aria-pressed="false"]',
    dom: (el) => el.getAttribute('aria-pressed') === 'false',
  },
  {
    name: 'current',
    css: '[aria-current]:not([aria-current="false"])',
    dom: (el) => !!el.getAttribute('aria-current') && el.getAttribute('aria-current') !== 'false',
  },
  // open and closed are not states (held 2026-12-12 02:27): open/close are verbs whose outcomes are
  // visible/hidden. minimized and maximized are; each type can define its own (judgment call: on
  // the web, a closed disclosure or a data marker is minimized, fullscreen or a marker maximized).
  {
    name: 'minimized',
    opposite: 'maximized',
    css: 'details:not([open]), [data-minimized], [data-state="minimized"]',
    dom: (el) =>
      (el.tagName === 'DETAILS' && !el.hasAttribute('open')) ||
      el.hasAttribute('data-minimized') ||
      el.getAttribute('data-state') === 'minimized',
  },
  {
    name: 'maximized',
    opposite: 'minimized',
    css: ':fullscreen, [data-maximized], [data-state="maximized"]',
    dom: (el) =>
      el.matches(':fullscreen') ||
      el.hasAttribute('data-maximized') ||
      el.getAttribute('data-state') === 'maximized',
  },
  {
    name: 'unselected',
    opposite: 'selected',
    css: '[aria-selected="false"], option:not(:checked)',
    dom: (el) =>
      el.getAttribute('aria-selected') === 'false' ||
      (el.tagName === 'OPTION' && !(el as HTMLOptionElement).selected),
  },
  {
    name: 'optional',
    opposite: 'required',
    words: ['not required'],
    css: ':is(input, select, textarea, [role="textbox"], [role="combobox"]):not([required]):not([aria-required="true"])',
    dom: (el) => !(el as HTMLInputElement).required && el.getAttribute('aria-required') !== 'true',
  },
  {
    name: 'filled',
    opposite: 'empty',
    words: ['has a value'],
    // A control has a value when something is set (typed, chosen, ticked); a container when it holds
    // any text or any control (held 2026-12-12 03:04 to 03:06; empty Cells and Rows do not count).
    // Written out in full: it is sent to the page as text.
    dom: (el) => {
      const CONTROL =
        'input:not([type=hidden]), textarea, select, [role=checkbox], [role=switch], [role=radio], [role=combobox], [role=textbox], [contenteditable=""], [contenteditable=true]';
      if (el.matches(CONTROL)) {
        const f = el as HTMLInputElement;
        if (el.tagName === 'SELECT')
          return [...(el as HTMLSelectElement).selectedOptions].some(
            (o) => o.text.trim() !== '' || o.value !== '',
          );
        if (el.tagName === 'INPUT' && (f.type === 'checkbox' || f.type === 'radio')) return f.checked;
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return (f.value ?? '') !== '';
        const aria = el.getAttribute('aria-checked');
        if (aria !== null) return aria === 'true' || aria === 'mixed';
        return ((el as HTMLElement).innerText ?? el.textContent ?? '') !== '';
      }
      if (((el as HTMLElement).innerText ?? el.textContent ?? '').trim() !== '') return true;
      return !!el.querySelector(CONTROL);
    },
  },
];

const BY_NAME = new Map(NEW_STATES.map((s) => [s.name, s]));

export function stateDef(name: string): StateDef | undefined {
  return BY_NAME.get(name);
}

/** The new states' names, for descriptions and checks. */
export const NEW_STATE_NAMES = NEW_STATES.map((s) => s.name);

/**
 * Every state a type's definition may give its own meaning (batch 10, G137): its state slots. An
 * empty slot uses the built-in meaning; a name not listed here is a typo and is refused.
 */
export const STATE_SLOTS = [
  'checked',
  'unchecked',
  'disabled',
  'enabled',
  'selected',
  'expanded',
  'collapsed',
  'required',
  'empty',
  'focused',
  'editable',
  'visible',
  'displayed',
  'invisible',
  'present',
  ...NEW_STATE_NAMES,
];
