// A selector as a kept page answers it. What the browser knew only live stands in the markup as a mark of
// the capture beside the attributes the page was written with: what is ticked now (`data-pb-checked`),
// what is chosen (an option's `selected`), what has the focus. A selector's word for such a thing is put
// as those marks say it, by Chrome's own rules, and what the kept page does not hold is refused: a
// selector that finds nothing would make every `is not` true.
import { PbError } from '../registry/index.ts';
import { ATTR } from './model.ts';

/** An attribute the markup never keeps: the page's scripts, what only a script checks, and PlayBlocks' own marks. */
export const DROPPED_ATTRIBUTE = /^(?:on[\w-]*|nonce|integrity|srcdoc|data-pb-[\w-]*)$/i;

const FOCUSED = '[data-pb-focused="1"]';
const TICKED = `[${ATTR.checked}="true"]`;
/** Markup no capture wrote says what is ticked as a page is written with it. */
const AS_WRITTEN = `:is(input[type="checkbox" i], input[type="radio" i]):not([${ATTR.checked}])[checked]`;

const FIELDS = ':is(button, input, select, textarea, fieldset)';
/** Off by itself, or in a fieldset that is, but for what stands in that fieldset's first legend. */
const OFF_FIELD = `${FIELDS}:is([disabled], fieldset[disabled] > *, fieldset[disabled] > :not(legend:first-of-type) *)`;
const OFF = `:is(${OFF_FIELD}, :is(optgroup, option):is([disabled], optgroup[disabled] > *, select:is(${OFF_FIELD}) *))`;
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

/** What a selector asks of the moment, as the marks of the capture say it. */
const TOLD: Record<string, string> = {
  checked: `:is(${TICKED}, ${AS_WRITTEN}, option[selected])`,
  disabled: OFF,
  enabled: `:is(${FIELDS}, optgroup, option):not(${OFF})`,
  focus: FOCUSED,
  'focus-visible': FOCUSED,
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

/** The parts of a selector that matter here: a text and an escaped letter are passed over whole. */
const PIECE =
  /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\\[\s\S]|::[\w-]+|\[\s*(?:[\w*-]*\|)?([\w-]+)|:([a-z-]+)(?![\w(-])/gi;

const refused = (asked: string, why: string): PbError =>
  new PbError('E_INPUT', `${asked} cannot be asked of a page as it is kept: ${why}`);

/** Refuses an attribute the markup leaves out, which would be found on nothing. */
export function refuseDropped(name: string, asked: string): void {
  if (DROPPED_ATTRIBUTE.test(name) && !name.startsWith('data-pb-'))
    throw refused(asked, `it leaves out what is for the page's scripts alone`);
}

const read = new Map<string, string>();

/** A CSS selector as the kept page answers it (above). */
export function frameCss(css: string): string {
  let out = read.get(css);
  if (out === undefined) {
    out = css.replace(PIECE, (piece: string, attribute?: string, state?: string) => {
      if (attribute) refuseDropped(attribute, `[${attribute}]`);
      const name = state?.toLowerCase() ?? '';
      if (Object.hasOwn(UNTOLD, name)) throw refused(`:${name}`, UNTOLD[name]);
      return Object.hasOwn(TOLD, name) ? TOLD[name] : piece;
    });
    read.set(css, out);
  }
  return out;
}
