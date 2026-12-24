// What a person sees of an element, read from the frame: the one reader both adapters give a
// check (`Seen`) and a doer that asks what an element is (`Look`). The page adapter and the driver
// adapter differ only in how they find the element's node in the frame.
import { type ElementHeld, getTestScope } from '../data/index.ts';
import {
  getCategory,
  promptOption,
  rolesOfTypes,
  typeMembers,
  typesTelling,
} from '../element-types/index.ts';
import { convert, isBlankValue, asksPart, noMember, notComparable, readsMember } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import {
  isOfType,
  byIdFrom,
  calledWithout,
  goesOn,
  holdsPointed,
  IN_LABEL,
  isItsWords,
  labelTied,
  MARKER_TYPE,
  markersIn,
  memberWay,
  notDisplayed,
  opensOf,
  query,
  readings,
  readWithDrawn,
  refuseDropped,
  showsDots,
  showsNow,
  type Snapshot,
  type SNode,
  stateOk,
  stateWay,
  thingQuery,
  tickedPartly,
  wordsDrawn,
  wordsIn,
  wordsRead,
  wordsUnseen,
  writtenOf,
} from '../snapshot/index.ts';
import { currentSettings } from '../settings/index.ts';
import { inParts } from '../driver-browser/index.ts';
import { addSecret } from '../template/index.ts';
import { holdFrame } from './heldframe.ts';
import { type Look, PARTLY, type Read, type Seen, type ShownList } from './surface.ts';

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

/** What an app says of its password box: nothing. */
const TOLD_TO_NOBODY = 'an app says to nobody what stands in its password box';

/** A state nothing tells of the element at hand: an error, never an answer either way. */
function cannotTell(snap: Snapshot, word: string, n: SNode): PbError {
  if (snap.untoldValue(n) === 'secret')
    return new PbError('E_UNSUPPORTED', `cannot tell whether this ${n.role} is ${word}: ${TOLD_TO_NOBODY}`);
  const types = typesTelling(word);
  return new PbError('E_INPUT', `nothing says how \`${word}\` shows on this ${n.role}`, {
    possibleCause: types.length
      ? `this may be because only ${types.join(' and ')} ${types.length > 1 ? 'say' : 'says'} how it shows, and this is none`
      : `this may be because the state has no meaning here (its own definition gives it one: define('state', '${word}', { meaning: { shows: '<selector>' } }))`,
  });
}

/**
 * What an element holds, in full, as a step is given it, a number as a person of the locale writes it; and
 * `raw`, as the field has it, for a gesture that goes by what stands there. What stands in a password, card or
 * one-time code field is a secret from the moment a step reads it, whoever wrote it there: the test uses it as
 * it is, and no log, record or reply says it.
 */
function holdsNow(snap: Snapshot, n: SNode, raw = false): string | undefined {
  // A gesture into it needs no more than that.
  if (snap.untoldValue(n) === 'secret') {
    if (raw) return undefined;
    throw cannotSay('value', n, TOLD_TO_NOBODY);
  }
  const held = raw ? snap.heldValue(n) : snap.writtenValue(n);
  const secret = snap.heldSecret(n);
  if (secret !== undefined)
    for (const s of new Set([secret, held ?? secret])) addSecret(s, { owner: getTestScope() });
  return held;
}

/** Whether an element is asked for the words a person reads in it, and has none: dots stand for what a password box holds. */
const dotsAlone = (n: SNode, type: string | undefined): boolean => isItsWords(type) && showsDots(n);

/** An attribute of an element's markup; the value a secret field starts with is a secret, as what stands in it is. */
function attributeOf(snap: Snapshot, n: SNode, name: string): string | undefined {
  refuseDropped(name, `the "${name}" attribute`);
  const value = writtenOf(snap.doc).attribute(n.el, name) ?? undefined;
  if (value && name === 'value' && snap.heldSecret(n) !== undefined)
    addSecret(value, { owner: getTestScope() });
  return value;
}

/** What a person sees of an element, as the frame has it; what it holds is read when it is asked for. */
export function seenOf(snap: Snapshot, n: SNode): Seen {
  // A field holds a value of its own; editable text on a page holds only its text.
  const field = !!n.date || (takesTyping(n) && n.el.getAttribute('contenteditable') === null);
  // A dropdown holds the options chosen, by their words.
  const chosen =
    n.tag === 'select'
      ? wordsOf(
          snap,
          optionsOf(snap, n).filter((o) => o.states.includes('selected')),
        ).join(', ')
      : undefined;
  const state = (word: string, type?: string): boolean => {
    const is = stateOk(n, word, stateWay(snap, type)(word, n), snap);
    if (is === undefined) throw cannotTell(snap, word, n);
    return is;
  };
  /** Whether a word asks if it is ticked, and not what stands on it. */
  const asTicked = (word: string, type?: string): boolean => !asksPart(word) && isTicked(n, type);
  // Words nobody sees are none that a person reads on it.
  const read = !wordsUnseen(n.el) || readings(snap, n.el).some(Boolean);
  return {
    tag: n.tag,
    // What has no words on it reads as what it holds: a text field what is typed in it, a bar (a
    // Progressbar, a Slider) its number.
    get text() {
      return ((read ? n.text : '') || (field || BARS.has(n.role) ? (holdsNow(snap, n) ?? '') : '')).trim();
    },
    get held() {
      return chosen ?? (field || n.list ? (holdsNow(snap, n) ?? '') : undefined);
    },
    get value() {
      return holdsNow(snap, n);
    },
    holds(word, type) {
      if (dotsAlone(n, type)) return '';
      if (asTicked(word, type)) return ticked(snap, n, type);
      // A box and a radio button say what stands in their label, as they are found by it. A control that is no
      // field and shows no words (a color picker) holds the value the app has.
      const beside = () =>
        ticks(n) ? !isItsWords(type) && labelRead(snap, n) : n.tag === 'input' && this.value;
      const words = this.held ?? (this.text || beside() || '');
      return words || !DRAWN.has(n.role) ? words : undefined;
    },
    says(word, type) {
      if (isItsWords(type)) return [this.holds('contains', type), ...wordsIn(snap, n).filter(Boolean)];
      const holds = this.holds(word, type);
      // What is typed, chosen or ticked is that, whatever its style draws.
      const drawn = this.held === undefined && !asTicked(word, type) ? readWithDrawn(snap, n.el) : undefined;
      return drawn ? [holds, drawn] : [holds];
    },
    ...(n.states.includes('expanded')
      ? { expanded: true }
      : n.states.includes('collapsed')
        ? { expanded: false }
        : {}),
    top: !snap.ancestors(n).some((x) => x.role === 'window'),
    why: async () => n.why,
    isA: (types) => types.find((type) => isOfType(snap, n, type)),
    async state(word, type) {
      const is = state(word, type);
      // With auto-scroll off, visible is in the window now.
      if (word === 'visible' && is && currentSettings().autoScroll === false) return inWindow(snap, n);
      return is;
    },
    read: (as, type) => readOn(snap, n, as, type),
  };
}

/** What each of some options says, less what nobody sees in it. */
const wordsOf = (snap: Snapshot, options: SNode[]): string[] =>
  options.map((o) => (calledWithout(snap, o) || o.text).trim());

/** Every element of a type in a frame. */
const allOf = (snap: Snapshot, category: string): SNode[] =>
  query(snap, thingQuery({ category, exact: true, states: [], context: [], every: true }), {
    mode: 'full',
  }).map((m) => snap.node(m.ref));

/**
 * The options of a drop-down or a list: those in it, else those in what it opens, however the page draws
 * them round the list it names; undefined where nothing says which are its own. Where a list has options
 * by their role and others by the platform's markup, those drawn are the latter: the first are said to a
 * screen reader.
 */
function ownOptions(snap: Snapshot, n: SNode, all: SNode[]): SNode[] | undefined {
  const within = (e: Element) => all.filter((o) => o !== n && e.contains(o.el));
  const drawn = (here: SNode[]) => {
    const by = here.filter((o) => !o.el.hasAttribute('role') && o.tag !== 'option');
    return by.length ? by : here;
  };
  const inside = within(n.el);
  if (inside.length) return drawn(inside);
  const lists = [n, ...snap.nodes.filter((x) => x.role === 'combobox' && n.el.contains(x.el))].flatMap(
    opensOf,
  );
  // Open, what shows some of its options; shut, the list itself.
  const those = (there: (o: SNode) => boolean) => {
    for (const list of lists)
      for (let e = list as Element | null; e && !e.contains(n.el); e = e.parentElement) {
        const here = within(e);
        if (here.some(there)) return drawn(here);
      }
    return undefined;
  };
  return those(showsNow) ?? linesOf(snap, n, lists) ?? those(() => true);
}

/** Each line of words shown in what an element has open, where the page says of nothing drawn there that it is an option. */
function linesOf(snap: Snapshot, n: SNode, lists: Element[]): SNode[] | undefined {
  if (!n.states.includes('expanded')) return undefined;
  for (const list of lists) {
    // A list that says it is one and shows has the options that say so.
    if (list.getAttribute('role') === 'listbox' && (snap.byEl.get(list)?.level ?? 'hidden') !== 'hidden')
      continue;
    for (let e: Element | null = list; e && !e.contains(n.el); e = e.parentElement) {
      const lines = wordsDrawn(snap, e);
      if (lines.length) return lines;
    }
  }
  return undefined;
}

/** The options of an element, open or shut: a `<select>` holds its own, whatever the type Option is here. */
const optionsOf = (snap: Snapshot, n: SNode): SNode[] =>
  n.tag === 'select'
    ? [...n.el.querySelectorAll('option')].flatMap((o) => snap.byEl.get(o) ?? [])
    : (ownOptions(snap, n, allOf(snap, 'Option')) ?? []);

/** Whether an option, or the group it is in, is taken out of its list. */
const takenOut = ({ el }: SNode): boolean => {
  const group = el.parentElement;
  return notDisplayed(el) || (group?.localName === 'optgroup' && notDisplayed(group));
};

/** Those of a list's options that a person finds in it: of an open one, those that show. */
function offered(options: SNode[]): SNode[] {
  const there = options.filter((o) => !takenOut(o));
  const shown = there.filter(showsNow);
  return shown.length ? shown : there;
}

/** The list an element is, or opens, as it shows now, where the page draws it itself. */
export function shownList<H>(
  snap: Snapshot,
  n: SNode,
  hit: (o: SNode) => Promise<H>,
): ShownList<H> | undefined {
  // The browser's own list, and an app's, are chosen from by the browser and by the system.
  if (n.tag === 'select' || n.tag.startsWith('pb-')) return undefined;
  const all = [...allOf(snap, 'Option'), ...allOf(snap, 'Menu Item')].filter(showsNow);
  const own = ownOptions(snap, n, all);
  const options = own ?? all;
  const open = n.states.includes('expanded') ? true : n.states.includes('collapsed') ? false : undefined;
  const inSight = options.filter((o) => o.level === 'visible');
  const over = inSight[inSight.length >> 1];
  const arrow = arrowOf(snap, n);
  const chosen = (o: SNode) => o.states.includes('selected') || o.states.includes('checked');
  const several =
    options.filter(chosen).length > 1 ||
    !!own?.[0]?.el.closest('[role="listbox"]')?.matches('[aria-multiselectable="true"]');
  return {
    ...(open !== undefined ? { open } : {}),
    own: !!own,
    ...(suggests(n) ? { aside: true as const } : {}),
    ...(several ? { several } : {}),
    options: options.map((o) => ({
      ref: o.ref,
      words: wordsOf(snap, [o])[0]!,
      chosen: chosen(o),
      hit: () => hit(o),
    })),
    ...goesOn(snap, n, options[0]),
    ...(over ? { over: () => hit(over) } : {}),
    ...(arrow ? { arrow: () => hit(arrow) } : {}),
  };
}

/** A box to search the page or the site with; a library's drop-down may call its text box a search field too (Ant Design). */
const SEARCHES = 'input[type="search" i]:is(search *, [role="search"] *)';
/** A box that opens something else than a list: a calendar, a grid, a tree. */
const OTHER_POPUP = '[aria-haspopup]:not([aria-haspopup="listbox" i], [aria-haspopup="true" i])';
/**
 * Whether what is typed in a text box is meant to stand, whatever it opens: the browser's own suggestions,
 * those of a box to search with, those over a text of several lines (a name after an `@`), a calendar.
 */
const suggests = (n: SNode): boolean =>
  takesTyping(n) &&
  (n.tag !== 'input' || n.el.hasAttribute('list') || n.el.matches(`${SEARCHES}, ${OTHER_POPUP}`));

/** The arrow beside a text box that is typed in, where it says that it opens the list. */
function arrowOf(snap: Snapshot, n: SNode): SNode | undefined {
  if (!lookOf(n).states.includes('editable')) return undefined;
  const arrows = [...(n.el.parentElement?.children ?? [])].filter(
    (e) => e.getAttribute('aria-haspopup') === 'listbox' && snap.byEl.get(e)?.role === 'button',
  );
  const arrow = arrows.length === 1 ? snap.byEl.get(arrows[0]!) : undefined;
  return arrow?.level === 'visible' ? arrow : undefined;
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
  if (n.date) return true;
  if (n.tag === 'input') return !NOT_TYPED.test((el.getAttribute('type') ?? 'text').toLowerCase());
  if (n.tag === 'textarea') return true;
  const ce = el.getAttribute('contenteditable');
  if (ce !== null && ce !== 'false') return true;
  return n.tag.startsWith('pb-') && TAKES_TEXT.has(n.role);
}

/** An element's role and states, as the frame has them, and what it holds as the field has it: the read's, in full, where it is given. */
export function lookOf(n: SNode, snap?: Snapshot): Look {
  const value = () => (snap ? holdsNow(snap, n, true) : n.value);
  const field = takesTyping(n);
  const states = [...n.states];
  // A drop-down is typed in only where what it holds is what is typed, and a press on it is one on its text box.
  const typed = field && !(n.role === 'combobox' && (n.list || n.press || states.includes('read-only')));
  if (typed && !states.includes('editable')) states.push('editable');
  if (tickedPartly(n.el)) states.push(PARTLY);
  const type = n.date ?? (n.tag === 'input' ? n.el.getAttribute('type') : null);
  return {
    role: n.role,
    states,
    get value() {
      return value();
    },
    ...(inParts(type) ? { inParts: type } : {}),
    ...(type === 'number' && holdsPointed(n.el) ? { number: true as const } : {}),
    ...(n.list ? { list: true } : {}),
  };
}

// ---------- what a thing holds: its value, its text and its members ----------

/** What an element was asked for that nothing on it tells: left out of a search, and why a check or a save stops. */
const cannotSay = (what: string, n: SNode, tried: string): PbError =>
  Object.assign(notComparable(`cannot tell the ${what} of this ${n.role}: ${tried}`), {
    blank: true,
    none: true,
  });

/** The roles of what is drawn and holds no words of its own. */
const DRAWN = new Set(['img', 'image', 'graphics-symbol', 'separator', 'canvas', 'video']);

/** Whether an element is one that is ticked or not, as its value: a box, a radio button, a switch. */
const ticks = (n: SNode): boolean => rolesOfTypes('value:checked').has(n.role);
/** The same of one a line gives a type: a pressed button is ticked as a Toggle. */
export const isTicked = (n: SNode, type?: string): boolean =>
  ticks(n) || getCategory(type ?? '')?.value === 'checked';

/** Ticked, not ticked, or neither (partly): as `checked` shows on it, where its type says so in a way of its own. */
const ticked = (snap: Snapshot, n: SNode, type?: string): boolean | string => {
  const way = stateWay(snap, type)('checked', n);
  if (way && stateOk(n, 'checked', way, snap)) return true;
  if (tickedPartly(n.el)) return PARTLY;
  return !way && (n.states.includes('checked') || n.states.includes('pressed'));
};

/** What is in a field now: typed, chosen or ticked, or how far along it is; undefined for what is no field. */
function inField(snap: Snapshot, n: SNode, type?: string): unknown {
  if (ticks(n)) return ticked(snap, n, type);
  const { held } = seenOf(snap, n);
  if (held !== undefined) return held;
  // A bar, and a list the page draws itself, hold what the snapshot tells of them.
  if (BARS.has(n.role) || n.tag === 'input' || n.role === 'combobox') {
    const value = holdsNow(snap, n);
    if (value !== undefined) return value;
  }
  // A list the page draws itself: the options chosen in it.
  const list = n.role === 'listbox' ? optionsOf(snap, n) : [];
  return list.length
    ? wordsOf(
        snap,
        list.filter((o) => o.states.includes('selected')),
      ).join(', ')
    : undefined;
}

/** An app's controls that hold the items they open: those items' words are not on the control. */
const OPENS_ITEMS = new Set(['menu', 'menuitem', 'treeitem']);

/**
 * The words drawn on an element, or typed or chosen in it when it has none. An app's control with no
 * words read off it draws its name, and so does one that opens items (`File`, not `File New Open`).
 */
function drawnOn(snap: Snapshot, n: SNode): string {
  const { text } = seenOf(snap, n);
  return n.tag.startsWith('pb-') ? (OPENS_ITEMS.has(n.role) && n.name) || text || n.name : text;
}

/** What a type says it gives (`field`, `checked`, `text`, `attribute:<name>`), read. */
function given(snap: Snapshot, n: SNode, as: string, type?: string): unknown {
  if (as === 'field') return inField(snap, n, type) ?? drawnOn(snap, n);
  if (as === 'checked') return ticked(snap, n, type);
  if (as === 'text') return drawnOn(snap, n);
  return attributeOf(snap, n, as.replace(/^attribute:/, '')) ?? '';
}

/**
 * The value of an element, by the first way that applies, whatever it holds: what its type says it
 * gives; what is in the field now; its accessibility value; the words drawn on it. `by` says which.
 */
function valueHeld(snap: Snapshot, n: SNode, type?: string): Read {
  if (dotsAlone(n, type)) return { value: '', by: 'the text on it' };
  const own = type ? getCategory(type)?.value : undefined;
  if (own) return { value: given(snap, n, own, type), by: `its type (${own})` };
  const field = inField(snap, n, type);
  if (field !== undefined) return { value: field, by: 'what is in the field' };
  const access =
    n.el.getAttribute('aria-valuetext') ??
    (n.el.hasAttribute('aria-valuenow') ? holdsNow(snap, n) : undefined);
  if (access !== undefined) return { value: access, by: 'its accessibility value' };
  if (n.text || !DRAWN.has(n.role)) return { value: drawnOn(snap, n), by: 'the text on it' };
  throw cannotSay('value', n, 'it is no field, has no accessibility value, and no text is drawn on it');
}

/** The text of an element: what its type says it gives, else the words drawn on it. */
function textOn(snap: Snapshot, n: SNode, type?: string): string {
  if (dotsAlone(n, type)) return '';
  const own = type ? getCategory(type)?.text : undefined;
  return own ? String(given(snap, n, own, type)) : drawnOn(snap, n);
}

/** The words a person reads in a label, without the control it is wrapped round (`<label>Size <select>…</select></label>`). */
const wordsOfLabel = (snap: Snapshot, l: Element): string => wordsRead(snap, l, IN_LABEL);

/** What a dropdown shows while nothing is chosen, when it is none of its options. */
function promptOf(snap: Snapshot, n: SNode): string | undefined {
  if (n.tag === 'select') return promptOption(n.el)?.textContent?.trim();
  if (n.list || !n.text) return n.list?.prompt;
  const options = wordsOf(snap, optionsOf(snap, n));
  if (!options.length)
    throw cannotSay(
      'label',
      n,
      `no label is tied to it, and the "${n.text}" on it is its placeholder or the option chosen (its options are not on the page yet)`,
    );
  return options.includes(n.text) ? undefined : n.text;
}

/**
 * The label of an element, by the first that is there: the words that name it (all of them, where several do:
 * a cell's row and column), a label tied to it, its name for screen readers, its placeholder. Only what a
 * person reads in them counts. What a dropdown shows is its placeholder only when it is none of its options.
 */
function labelOf(snap: Snapshot, n: SNode): string {
  const { el } = n;
  const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  // What it holds or shows itself names nothing beside it.
  const naming = ids
    .flatMap((id) => byIdFrom(el, id) ?? [])
    .filter((l) => labelTied(l, el) && !el.contains(l));
  const named = [...new Set(naming)].map((l) => wordsOfLabel(snap, l)).filter(Boolean);
  if (named.length) return named.join(' ');
  for (const l of el.ownerDocument.querySelectorAll('label')) {
    const words = labelTied(l, el) ? wordsOfLabel(snap, l) : '';
    if (words) return words;
  }
  const chosen =
    n.role === 'combobox' || n.role === 'listbox' || el.getAttribute('aria-haspopup') === 'listbox';
  // A dropdown a page draws takes its name from what it shows: that is no label by itself.
  if (n.name && !(chosen && n.name === n.text)) return calledWithout(snap, n);
  const placeholder = el.getAttribute('placeholder') ?? el.getAttribute('aria-placeholder');
  const words = placeholder || (chosen ? promptOf(snap, n) : undefined);
  if (words) return words;
  throw cannotSay(
    'label',
    n,
    'no label is tied to it, and it has no name for screen readers and no placeholder',
  );
}

/** The label of an element, where it has one. */
const labelRead = (snap: Snapshot, n: SNode): string => {
  try {
    return labelOf(snap, n);
  } catch (e) {
    if (!isBlankValue(e)) throw e;
    return '';
  }
};

/** What an element is called: what the words in front of its type are matched with, first its name. */
function nameOn(snap: Snapshot, n: SNode): string {
  // A field is called by what a person reads as its label.
  if (n.name && !takesTyping(n) && !/^(?:select|input)$/.test(n.tag)) return calledWithout(snap, n);
  return labelRead(snap, n) || n.name || n.text;
}

/** What PlayBlocks reads of an element itself, by the name a member's definition says (`builtin:label`). */
const READERS: Record<string, (snap: Snapshot, n: SNode, name?: string) => unknown> = {
  label: labelOf,
  name: nameOn,
  error: (snap, n) => markedWords(snap, n, 'error'),
  warning: (snap, n) => markedWords(snap, n, 'warning'),
  info: (snap, n) => markedWords(snap, n, 'info'),
  options: (snap, n) => {
    if (n.tag === 'select' || n.role === 'listbox') return wordsOf(snap, offered(optionsOf(snap, n)));
    const own = ownOptions(snap, n, allOf(snap, 'Option'));
    // A list it names that shows with nothing in it has none.
    if (own || opensOf(n).some((l) => (snap.byEl.get(l)?.level ?? 'hidden') !== 'hidden'))
      return wordsOf(snap, offered(own ?? []));
    throw cannotSay(
      'options',
      n,
      'the page draws none that it says are its own (it may draw them only while the list is open)',
    );
  },
  title: (snap) => snap.file.meta?.title,
  url: (snap) => snap.file.meta?.url,
  // One nothing sets is none at all: `exists` tells it from an empty one.
  attribute: (snap, n, name) => attributeOf(snap, n, name ?? ''),
};

/** Members the line tells and no element does: the words that found it, and how many it names. */
const OF_THE_LINE = new Set(['description', 'count']);

/** The names the definition of a member may say after `builtin:`; its own name where the line tells it. */
export const readsOf = (member: string): string[] => [
  ...Object.keys(READERS),
  ...(OF_THE_LINE.has(member) ? [member] : []),
];

/** The words of the markers attached to an element, each on its own line; none is no text. */
const markedWords = (snap: Snapshot, n: SNode, kind: 'error' | 'warning' | 'info'): string =>
  markersIn(snap, n, kind, getCategory(MARKER_TYPE[kind])?.css).words.join('\n');

/**
 * A member of an element, read off its frame as the types in force say: by what PlayBlocks reads
 * (`builtin:`), an attribute, or a query for the thing inside whose value it is.
 */
function memberOn(snap: Snapshot, n: SNode, member: string, name?: string, type?: string): unknown {
  const way = memberWay(snap, type)(member, n);
  if (!way?.read)
    throw noMember(member, `this ${type ?? n.role}`, Object.keys(typeMembers(type ?? 'element')));
  const { read } = way;
  if (read.startsWith('builtin:')) {
    const reader = READERS[read.slice('builtin:'.length)];
    if (!reader)
      throw new PbError(
        'E_CONFIG',
        `the member ${member} is read by "${read}", which PlayBlocks does not know`,
        { candidates: Object.keys(READERS).map((k) => `builtin:${k}`) },
      );
    return reader(snap, n, name);
  }
  if (read.startsWith('attribute:')) return attributeOf(snap, n, read.slice('attribute:'.length));
  const inside = query(snap, read, { mode: 'full' })
    .map((m) => snap.byRef.get(m.ref))
    .filter((x): x is SNode => !!x && x !== n && n.el.contains(x.el));
  if (way.several) return inside.map((x) => valueHeld(snap, x).value);
  if (inside[0]) return valueHeld(snap, inside[0]).value;
  throw cannotSay(member, n, `nothing inside it is found by ${read}`);
}

/** An element read as a line says: a member of it, its text, or its value (what any value type converts). */
export function readOn(snap: Snapshot, n: SNode, as?: string, type?: string): Read {
  const m = readsMember(as);
  if (m) return { value: memberOn(snap, n, m.member, m.name, type) };
  if (as === 'text') return { value: textOn(snap, n, type) };
  if (as === 'content')
    return {
      value: textOn(snap, n, type) || (dotsAlone(n, type) ? '' : String(inField(snap, n, type) ?? '')),
    };
  return valueHeld(snap, n, type);
}

/**
 * What an element shows now, kept as a plain copy: its tag, text, value, whether it is ticked, and its
 * attributes. Of an app's password box, whose value nobody tells, there is no text and no value.
 */
export function copyOf(snap: Snapshot, n: SNode): Record<string, unknown> {
  const told = snap.untoldValue(n) !== 'secret';
  const holds = told && n.el.matches('input, textarea, select, button, option, output, data');
  const ticks = /^(checkbox|radio)$/.test(n.el.getAttribute('type') ?? '') && n.tag === 'input';
  return {
    tag: n.tag,
    text: told ? seenOf(snap, n).text : '',
    ...(holds ? { value: holdsNow(snap, n) ?? n.el.getAttribute('value') ?? '' } : {}),
    ...(ticks ? { checked: n.states.includes('checked') } : {}),
    attributes: attributesOf(snap, n),
  };
}

/** What a member nothing tells of an element gives (`none`), where another failure stops the step. */
function orNothing<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch (e) {
    if (!isBlankValue(e)) throw e;
    return undefined;
  }
}

/**
 * What an element holds, as it is kept under a name: its value as it is now, and its text and each member
 * of its type by name, read off this frame when they are asked for, as is whether it is of a type. One that
 * nothing tells (the value of a picture with no words, the label of what has none) is nothing.
 */
export function elementHeld(snap: Snapshot, n: SNode, type?: string): ElementHeld {
  const { ref } = n;
  const frame = holdFrame(snap);
  const read = <T>(of: (snap: Snapshot, n: SNode) => T) => orNothing(() => of(frame(), frame().node(ref)));
  const parts: ElementHeld['parts'] = { text: () => read((s, x) => textOn(s, x, type)) };
  for (const [name, def] of Object.entries(typeMembers(type ?? 'element'))) {
    if (def.named) {
      // One that takes a name in front is a map of them: `{{link.attribute.href}}`.
      if (name === 'attribute') parts[name] = () => read((s, x) => attributesOf(s, x));
      continue;
    }
    if (OF_THE_LINE.has(name)) continue;
    parts[name] = () =>
      read((s, x) => {
        const v = memberOn(s, x, name, undefined, type);
        return def.kind && v !== undefined && !Array.isArray(v) ? convert(v, def.kind) : v;
      });
  }
  const is = (of: string) => !!read((s, x) => allOf(s, of).some((m) => m.ref === x.ref));
  if (snap.untoldValue(n) === 'secret')
    return {
      value: undefined,
      untold: `cannot tell the value of this ${n.role}: ${TOLD_TO_NOBODY}`,
      parts,
      is,
    };
  return { ...(orNothing(() => valueHeld(snap, n, type)) ?? { value: undefined }), parts, is };
}

/** The attributes of an element's markup by name; those PlayBlocks writes in a frame are none of its own. */
function attributesOf(snap: Snapshot, n: SNode): Record<string, string> {
  const names = [...n.el.attributes].map((a) => a.name).filter((a) => !a.startsWith('data-pb-'));
  return Object.fromEntries(names.map((a) => [a, attributeOf(snap, n, a) ?? '']));
}
