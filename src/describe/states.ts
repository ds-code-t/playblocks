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
  {
    name: 'open',
    opposite: 'closed',
    css: 'details[open], dialog[open], [aria-expanded="true"], :popover-open',
    dom: (el) =>
      ((el.tagName === 'DETAILS' || el.tagName === 'DIALOG') && el.hasAttribute('open')) ||
      el.getAttribute('aria-expanded') === 'true' ||
      el.matches(':popover-open'),
  },
  {
    name: 'closed',
    opposite: 'open',
    css: 'details:not([open]), dialog:not([open]), [aria-expanded="false"]',
    dom: (el) =>
      ((el.tagName === 'DETAILS' || el.tagName === 'DIALOG') && !el.hasAttribute('open')) ||
      el.getAttribute('aria-expanded') === 'false',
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
    dom: (el) => {
      const v = (el as HTMLInputElement).value;
      return typeof v === 'string' ? v !== '' : !!el.textContent?.trim();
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
  'readonly',
  'visible',
  'displayed',
  'invisible',
  'present',
  ...NEW_STATE_NAMES,
];
