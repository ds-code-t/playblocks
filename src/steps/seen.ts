// What a person sees of an element, read from the frame: the one reader both adapters give a
// check (`Seen`) and a doer that asks what an element is (`Look`). The page adapter and the driver
// adapter differ only in how they find the element's node in the frame.
import { type ElementSnapshot, getTestScope } from '../data/index.ts';
import { getCategory, typesTelling } from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import {
  MARKER_TYPE,
  markersIn,
  type Snapshot,
  type SNode,
  stateOk,
  stateWay,
  tickedPartly,
} from '../snapshot/index.ts';
import { currentSettings } from '../settings/index.ts';
import { inParts } from '../driver-browser/index.ts';
import { addSecret } from '../template/index.ts';
import { type Look, PARTLY, type Seen } from './surface.ts';

/** The roles of an element a person types in. */
const TAKES_TEXT = new Set(['textbox', 'searchbox', 'combobox', 'spinbutton']);

/** The roles of an element that shows a number by how far along it is. */
const BARS = new Set(['progressbar', 'meter', 'slider', 'scrollbar']);

/** Whether a node is in the window now: some of its box is, and nothing need be scrolled to see it. */
export function inWindow(snap: Snapshot, n: SNode): boolean {
  const b = n.box;
  const w = snap.viewport;
  if (!b || !w.w || !w.h) return true;
  if (n.reveal?.some((r) => r.action === 'scroll')) return false;
  return b.x + b.w > w.x && b.y + b.h > w.y && b.x < w.x + w.w && b.y < w.y + w.h;
}

/** A state nothing tells of the element at hand: an error, never an answer either way. */
function cannotTell(word: string, n: SNode): PbError {
  const types = typesTelling(word);
  return new PbError('E_INPUT', `nothing says how \`${word}\` shows on this ${n.role}`, {
    possibleCause: types.length
      ? `this may be because only ${types.join(' and ')} ${types.length > 1 ? 'say' : 'says'} how it shows, and this is none`
      : `this may be because the state has no meaning here (its own definition gives it one: define('state', '${word}', { meaning: { shows: '<selector>' } }))`,
  });
}

/**
 * What an element holds, in full, as a step is given it. What stands in a password, card or one-time
 * code field is a secret from the moment a step reads it, whoever wrote it there: the test uses it as it
 * is, and no log, record or reply says it.
 */
function holdsNow(snap: Snapshot, n: SNode): string | undefined {
  const secret = snap.heldSecret(n);
  if (secret !== undefined) addSecret(secret, { owner: getTestScope() });
  return snap.heldValue(n);
}

/** What a person sees of an element, as the frame has it; what it holds is read when it is asked for. */
export function seenOf(snap: Snapshot, n: SNode): Seen {
  // A field holds a value of its own; editable text on a page holds only its text.
  const field = takesTyping(n) && n.el.getAttribute('contenteditable') === null;
  // A dropdown holds the options chosen, by their words.
  const chosen =
    n.tag === 'select'
      ? optionsOf(snap, n)
          .filter((o) => o.states.includes('selected'))
          .map((o) => (o.name || o.text).trim())
          .join(', ')
      : undefined;
  const state = (word: string, type?: string): boolean => {
    const is = stateOk(n, word, stateWay(snap, type)(word, n), snap);
    if (is === undefined) throw cannotTell(word, n);
    return is;
  };
  return {
    tag: n.tag,
    // What has no words on it reads as what it holds: a text field what is typed in it, a bar (a
    // Progressbar, a Slider) its number.
    get text() {
      return (n.text || (field || BARS.has(n.role) ? (holdsNow(snap, n) ?? '') : '')).trim();
    },
    get held() {
      return chosen ?? (field ? (holdsNow(snap, n) ?? '') : undefined);
    },
    get value() {
      return holdsNow(snap, n);
    },
    ...(n.states.includes('expanded')
      ? { expanded: true }
      : n.states.includes('collapsed')
        ? { expanded: false }
        : {}),
    top: !snap.ancestors(n).some((x) => x.role === 'window'),
    why: async () => n.why,
    async state(word, type) {
      const is = state(word, type);
      // With auto-scroll off, visible is in the window now.
      if (word === 'visible' && is && currentSettings().autoScroll === false) return inWindow(snap, n);
      return is;
    },
    attribute: async (name) => n.el.getAttribute(name),
    options: async () => optionsOf(snap, n).map((o) => o.name || o.text),
    markers: async (kind) => markersIn(snap, n, kind, getCategory(MARKER_TYPE[kind])?.css),
  };
}

/** The options inside an element, or in the list it controls. */
function optionsOf(snap: Snapshot, n: SNode): SNode[] {
  const own = snap.nodes.filter((o) => o.role === 'option' && snap.ancestors(o).includes(n));
  if (own.length) return own;
  const list = (n.el.getAttribute('aria-controls') || n.el.getAttribute('aria-owns') || '').trim();
  const box = list ? snap.nodes.find((o) => o.el.getAttribute('id') === list) : undefined;
  return box ? snap.nodes.filter((o) => o.role === 'option' && snap.ancestors(o).includes(box)) : [];
}

/** The kinds of input a person does not type in. */
const NOT_TYPED = /^(checkbox|radio|button|submit|reset|image|file|hidden|range|color)$/;

/**
 * Whether a person types in it: a page's text field, text area or editable text, or a desktop's
 * control that takes text (its made-up tag, `pb-…`, with the role of one). A page's own list
 * (`role="combobox"` on a div) is chosen from.
 */
export function takesTyping(n: SNode): boolean {
  const el = n.el;
  if (n.tag === 'input') return !NOT_TYPED.test((el.getAttribute('type') ?? 'text').toLowerCase());
  if (n.tag === 'textarea') return true;
  const ce = el.getAttribute('contenteditable');
  if (ce !== null && ce !== 'false') return true;
  return n.tag.startsWith('pb-') && TAKES_TEXT.has(n.role);
}

/** An element's role and states, as the frame has them, and what it holds: the read's, in full, where it is given. */
export function lookOf(n: SNode, snap?: Snapshot): Look {
  const value = () => (snap ? holdsNow(snap, n) : n.value);
  const field = takesTyping(n);
  const states = [...n.states];
  if (field && !states.includes('editable')) states.push('editable');
  if (tickedPartly(n.el)) states.push(PARTLY);
  const type = n.tag === 'input' ? n.el.getAttribute('type') : null;
  return {
    role: n.role,
    states,
    get value() {
      return value();
    },
    ...(inParts(type) ? { inParts: type } : {}),
    // What a person reads: a field's value, what is chosen in a list, a bar's words or its number, a
    // label's caption (a WinForms label named "Status" shows "Ready"), else the element's name, else
    // its text.
    get text() {
      return (
        field
          ? (value() ?? '')
          : n.role === 'combobox' || n.tag === 'select'
            ? (value() ?? n.text)
            : BARS.has(n.role)
              ? n.text || (value() ?? '')
              : n.role === 'text'
                ? n.text || n.name
                : n.name || n.text
      ).trim();
    },
  };
}

/** What an element shows now, kept as a plain copy: its tag, text, value, whether it is ticked, and its attributes. */
export function copyOf(snap: Snapshot, n: SNode): Record<string, unknown> {
  const attributes: Record<string, string> = {};
  for (const at of [...n.el.attributes]) if (!at.name.startsWith('data-pb-')) attributes[at.name] = at.value;
  const holds = n.el.matches('input, textarea, select, button, option, output, data');
  const ticks = /^(checkbox|radio)$/.test(n.el.getAttribute('type') ?? '') && n.tag === 'input';
  return {
    tag: n.tag,
    text: seenOf(snap, n).text,
    ...(holds ? { value: holdsNow(snap, n) ?? n.el.getAttribute('value') ?? '' } : {}),
    ...(ticks ? { checked: n.states.includes('checked') } : {}),
    attributes,
  };
}

/**
 * What an element shows, kept with the name a step gives it: the words on it, what it holds, whether it
 * is ticked (a switch turned on, a button pressed in), and what it is. One partly ticked is neither.
 */
export function shownBy(snap: Snapshot, n: SNode): ElementSnapshot {
  const seen = seenOf(snap, n);
  const value = seen.held ?? seen.value ?? (takesTyping(n) ? seen.text : undefined);
  const is = (...states: string[]) => states.some((s) => n.states.includes(s));
  const checked = is('checked', 'pressed') ? true : is('unchecked', 'unpressed') ? false : undefined;
  return {
    text: seen.text,
    tag: n.tag,
    role: n.role,
    ...(n.name ? { name: n.name } : {}),
    ...(value !== undefined ? { value } : {}),
    ...(checked !== undefined ? { checked } : {}),
    disabled: n.states.includes('disabled'),
  };
}
