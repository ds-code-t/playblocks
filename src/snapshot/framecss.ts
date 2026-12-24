// A selector as a kept page answers it. What the browser knew only live stands in the markup as a mark of
// the capture beside the attributes the page was written with: what is ticked now (`data-pb-checked`),
// what is chosen (an option's `selected`), what has the focus. A selector's word for such a thing is read
// as those marks say it, by Chrome's own rules, and what the kept page does not hold is refused: a
// selector that finds nothing would make every `is not` true. Whoever asks a kept page a selector that a
// page, a profile or a line gives asks it here (`cssIs`, `cssIn`).
import { LastUsed, PbError } from '../registry/index.ts';
import { type Css, type CssWords, cssFits, readCss } from './css.ts';
import { ATTR } from './model.ts';
import { offByFieldset } from './roles.ts';
import { type Written, writtenOf } from './written.ts';

/**
 * An attribute the markup never keeps: the page's scripts, what only a script checks, and PlayBlocks' own marks.
 * One of the page's own that is a word with `on` in front (`online`, `once`, `one-way`) is no script.
 */
export const DROPPED_ATTRIBUTE =
  /^(?:on(?!(?:e|ce|ly|line|going|set|to|wards?|board\w*)$)[a-z]+|nonce|integrity|srcdoc|data-pb-[\w-]*)$/i;

const FOCUSED = `[${ATTR.focused}="1"]`;
const hasFocus = (el: Element, page: Written): boolean =>
  el.hasAttribute(ATTR.focused) || page.focusRound.has(el);
const TICKED = `[${ATTR.checked}="true"]`;
/** Markup no capture wrote says what is ticked as a page is written with it. */
const AS_WRITTEN = `:is(input[type="checkbox" i], input[type="radio" i]):not([${ATTR.checked}])[checked]`;

/**
 * Whether a field, an option or a group of them is off, by itself or by what it is in; undefined of anything else.
 * A component is a field where its page says so, which its mark tells.
 */
function isOff(el: Element, page: Written): boolean | undefined {
  const tag = el.localName.toLowerCase();
  if (/^(?:button|input|select|textarea|fieldset)$/.test(tag) || el.hasAttribute(ATTR.field))
    return el.hasAttribute('disabled') || offByFieldset(el, page);
  if (tag !== 'option' && tag !== 'optgroup') return undefined;
  const list = el.closest('select');
  const group = el.parentElement?.closest('optgroup');
  return !!(el.hasAttribute('disabled') || group?.hasAttribute('disabled') || (list && isOff(list, page)));
}
/** The kinds of input that can be asked for: none of a slider, a colour, a button or what nobody sees. */
const REQUIRED = `:is(select, textarea, input:not(${[
  'hidden',
  'range',
  'color',
  'submit',
  'image',
  'reset',
  'button',
]
  .map((t) => `[type="${t}" i]`)
  .join(', ')}))[required]`;

/** Refuses a component that no slot of the one it was given to takes: no mark says what it is. */
const refuseLeft = (el: Element, page: Written, word: string): void => {
  if (page.isLeftOut(el) && el.localName.includes('-'))
    throw refused(`:${word} of a <${el.localName}>`, 'it stands where no slot shows it');
};

/** What a selector asks of the moment, as the marks of the capture say it. */
const TOLD: CssWords['told'] = {
  checked: `:is(${TICKED}, ${AS_WRITTEN}, option[selected])`,
  disabled: (el, page) => (refuseLeft(el, page, 'disabled'), isOff(el, page) === true),
  enabled: (el, page) => (refuseLeft(el, page, 'enabled'), isOff(el, page) === false),
  focus: hasFocus,
  defined: (el, page) => (refuseLeft(el, page, 'defined'), !el.hasAttribute(ATTR.waiting)),
  'focus-visible': `[${ATTR.ring}="1"]`,
  'focus-within': `:is(${FOCUSED}, :has(${FOCUSED}))`,
  required: REQUIRED,
  optional: `:is(button, input, select, textarea):not(${REQUIRED})`,
};

/** What a kept page cannot say, each with why, and what asks it instead. */
const UNTOLD: Record<string, string> = {
  hover: 'it does not hold where the mouse is',
  active: 'it does not hold what is being pressed',
  visited: 'no browser says which links were visited',
  'read-only': 'write [readonly], or the state `read-only`',
  'read-write': 'write :not([readonly]), or `is not read-only`',
};

const refused = (asked: string, why: string): PbError =>
  new PbError('E_INPUT', `${asked} cannot be asked of a page as it is kept: ${why}`);

/** Whether an attribute of the page's is one the markup leaves out, so that no element has it here. */
export const isDropped = (name: string): boolean =>
  DROPPED_ATTRIBUTE.test(name) && !name.startsWith('data-pb-');

/** Refuses an attribute the markup leaves out, which would be found on nothing. */
export function refuseDropped(name: string, asked: string): void {
  if (isDropped(name)) throw refused(asked, `it leaves out what is for the page's scripts alone`);
}

const WORDS: CssWords = {
  told: TOLD,
  refuse(word) {
    if ('attribute' in word) refuseDropped(word.attribute, `[${word.attribute}]`);
    else if (Object.hasOwn(UNTOLD, word.state)) throw refused(`:${word.state}`, UNTOLD[word.state]);
  },
};

const read = new LastUsed<Css>(500);

/** A selector read, or told why a kept page cannot be asked it. */
export const cssRead = (css: string): Css => read.get(css, () => readCss(css, WORDS));

/** Whether an element of a kept page is what a selector finds. */
export const cssIs = (el: Element, css: string): boolean =>
  cssFits(cssRead(css), el, writtenOf(el.ownerDocument));

/** The elements a selector finds in a kept page or in a part of it, in the order they stand in. */
export function cssIn(scope: Document | Element | ShadowRoot, css: string): Element[] {
  const asked = cssRead(css);
  const whole = scope.nodeType === 9;
  const page = writtenOf(whole ? (scope as Document) : scope.ownerDocument!);
  return (whole ? page.all : [...scope.querySelectorAll('*')]).filter((el) => cssFits(asked, el, page));
}

/** Where the mouse is as a selector is asked: over these alone, or, with none said, wherever it is asked to be, which is told. */
let mouse: { over?: ReadonlySet<Element>; asked?: Set<Element> } = {};
const MOVED: CssWords = {
  told: {
    ...TOLD,
    hover(el) {
      mouse.asked?.add(el);
      return mouse.over?.has(el) ?? true;
    },
    active: () => false,
  },
  refuse(word) {
    if (!('state' in word) || !Object.hasOwn(MOVED.told, word.state)) WORDS.refuse(word);
  },
};
const moved = new LastUsed<Css>(500);

/**
 * What a selector with `:hover` in it finds in a kept page while the mouse is over another element, and not without:
 * each with the element that is, the nearest of those the selector asks.
 */
export function cssHovered(doc: Document, css: string): [found: Element, over: Element][] {
  const asked = moved.get(css, () => readCss(css, MOVED));
  const page = writtenOf(doc);
  const out: [Element, Element][] = [];
  const holds = (el: Element, over: ReadonlySet<Element>): boolean => {
    mouse = { over };
    return cssFits(asked, el, page);
  };
  const hosts = new Set<Element>();
  const anywhere = { asked: hosts };
  for (const el of page.all) {
    mouse = anywhere;
    if (hosts.size) hosts.clear();
    if (!cssFits(asked, el, page) || holds(el, NOWHERE)) continue;
    const over = [...hosts].find((host) => {
      if (el.contains(host)) return false;
      // The mouse is over all that an element stands in, too.
      const all = new Set([host]);
      page.someRound(host, (e) => !all.add(e));
      return holds(el, all);
    });
    if (over) out.push([el, over]);
  }
  return out;
}
const NOWHERE: ReadonlySet<Element> = new Set();
