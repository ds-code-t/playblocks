// Element descriptions as a person says them:
//   the 2nd "Save" Button
//   the last "View" Link in the "Orders" Table
//   the checked "Remember me" Checkbox
//   the Textbox near "Email"        the Button containing "Sav"
import { NEW_STATE_NAMES } from './states.ts';
import { type MatchMode, quotesOf } from './match.ts';
import { PbError } from '../registry/index.ts';
import { categoryWord, customCategory, getCategory } from './categories.ts';

export type Relation =
  | 'in'
  | 'near'
  | 'after'
  | 'before'
  | 'above'
  | 'below'
  | 'left of'
  | 'right of'
  /** "the Section containing the "Total" Text" (batch 5, item 14): the element holds a match. */
  | 'contains';

export interface Description {
  /** Category as written (for example "Button"); undefined means any element. */
  category?: string;
  /**
   * The type name is unknown and goes through the explicit fallback definition `Custom *` (lexicon
   * row 9, held 09:55 to 10:00): logged, outlined, never silent.
   */
  custom?: boolean;
  /** Visible text or accessible name. */
  text?: string;
  /** Exact text match (default) or contains ("containing"). */
  exact: boolean;
  /** Other text matches: starting with, ending with, matching (a regular expression, whole name). */
  match?: 'starts' | 'ends' | 'regex';
  /**
   * The text is the identifier (what the type is found by) even though it is not the exact name:
   * `with the identifier containing "Case"` (held 2026-12-11 23:27). Without this, text that is not
   * exact on a type that holds a value is compared with what the element holds (17:35).
   */
  byName?: boolean;
  /** "exactly": case-sensitive (otherwise any case). */
  caseSensitive?: boolean;
  /** How the text matches, from its quotes (Dan, 2026-12-03, locked): 'x' any case, `x` exact, ~x~ letters only; "x" normal. */
  mode?: MatchMode;
  /** A query that narrows the matches ("where" followed by a quoted query). */
  where?: string;
  /** A named selector (@key) standing for the whole element. */
  selector?: string;
  /** "every" (or "all", the same; 2026-12-04): each match. */
  every?: boolean;
  /**
   * How many (Dan, voice, 2026-12-04 15:36 to 16:01, locked): "any" (at least one; an action uses
   * one if there is one), "no" (none), or exactly a number.
   */
  quantity?: 'any' | 'no' | number;
  /** Written as a plural ("Buttons"): more than one, as in plain English. */
  plural?: boolean;
  /** Spellings kept for writing the description back as it was typed. */
  spelling?: { article?: string; textWord?: string };
  /** 1-based; -1 is last. */
  ordinal?: number;
  states: string[];
  /**
   * Context written right after the element (Dan, 2026-12-05 23:45, locked): it filters only this
   * element. "between A and B" is kept as after A (marked between) and before B.
   */
  context: { rel: Relation; target: Description; between?: boolean }[];
  /**
   * A group, written lowercase (Dan, 2026-12-05 23:45, locked): the matches that share their closest
   * container. 0 a group, 1 a parent group, 2 a grandparent group. Never found on its own: only as a
   * context ("every Row in the 2nd group").
   */
  group?: 0 | 1 | 2;
  /** "the item of ...": the highest wrapper of the match that still holds only that match. */
  item?: boolean;
  /** "the parent Section" (1) or "the grandparent Section" (2): the container that takes in another. */
  parentLevel?: 1 | 2;
  /**
   * A named variant joined to the type (batch 10, G138): `the "Country" searchable_Dropdown` is a
   * Dropdown of the searchable variant. Joined, it can never collide with modifier words.
   */
  variant?: string;
}

export const STATES: string[] = [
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
  // The predicate words (batch 5, item 19): visible and displayed (shown), invisible (present but
  // not shown). As filters they keep those of the set.
  'visible',
  'displayed',
  'invisible',
  // Added 2026-12-05 (states, Dan 22:16, locked): src/describe/states.ts.
  ...NEW_STATE_NAMES,
];

/** The filter a "not" turns a state into (item 19: "not displayed" keeps the hidden ones). */
const OPPOSITE: Record<string, string> = {
  displayed: 'invisible',
  visible: 'invisible',
  invisible: 'visible',
  checked: 'unchecked',
  unchecked: 'checked',
  enabled: 'disabled',
  disabled: 'enabled',
  expanded: 'collapsed',
  collapsed: 'expanded',
};

const ORDINAL_WORDS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  last: -1,
};

const REL_WORDS: Record<string, Relation> = {
  in: 'in',
  inside: 'in',
  within: 'in',
  near: 'near',
  next: 'near',
  after: 'after',
  before: 'before',
  above: 'above',
  below: 'below',
  under: 'below',
  following: 'after',
  preceding: 'before',
};

export interface Token {
  text: string;
  quoted: boolean;
  /** The match mode its quotes stand for (normal for double quotes). */
  mode?: MatchMode;
}

export function tokenize(src: string): Token[] {
  const out: Token[] = [];
  const re =
    /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|“([^”]*)”|`((?:\\.|[^`\\])*)`|~((?:\\.|[^~\\])*)~(?=\s|$)|(\S+)/g;
  for (const m of src.matchAll(re)) {
    const q = m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5];
    if (q !== undefined) {
      const mode: MatchMode =
        m[2] !== undefined
          ? 'ignore-case'
          : m[4] !== undefined
            ? 'exact'
            : m[5] !== undefined
              ? 'letters'
              : 'normal';
      out.push({ text: q.replace(/\\(.)/g, '$1'), quoted: true, ...(mode !== 'normal' ? { mode } : {}) });
    } else out.push({ text: m[6], quoted: false });
  }
  return out;
}

function parseOrdinal(w: string): number | undefined {
  const lw = w.toLowerCase();
  if (lw in ORDINAL_WORDS) return ORDINAL_WORDS[lw];
  const m = /^(\d+)(st|nd|rd|th)$/.exec(lw);
  return m ? Number(m[1]) : undefined;
}

/** Index just after a relation phrase starting at i, or -1. */
function relationAt(
  tokens: Token[],
  i: number,
): { rel: Relation; next: number; between?: boolean } | undefined {
  const t = tokens[i];
  if (!t || t.quoted) return undefined;
  const w = t.text.toLowerCase();
  const w2 = tokens[i + 1]?.quoted ? '' : tokens[i + 1]?.text.toLowerCase();
  if ((w === 'right' || w === 'left') && w2 === 'of') return { rel: `${w} of` as Relation, next: i + 2 };
  if (w === 'next' && w2 === 'to') return { rel: 'near', next: i + 2 };
  if (w === 'next') return undefined;
  if (w === 'between') return { rel: 'after', next: i + 1, between: true };
  // "containing the "Total" Text" / "that contains a Button": a relation when an element follows
  // (an article, a quantity or an ordinal); "containing "Sav"" stays the text filter.
  const lead = (k: number) => {
    const n = tokens[k];
    return !!n && !n.quoted && /^(the|a|an|any|every|all|no)$/i.test(n.text);
  };
  if ((w === 'containing' || w === 'contains' || w === 'contain') && lead(i + 1))
    return { rel: 'contains', next: i + 1 };
  if ((w === 'that' || w === 'which') && /^(contains?|containing)$/.test(w2 ?? '') && lead(i + 2))
    return { rel: 'contains', next: i + 2 };
  // "the "Country" Dropdown with the Selection "France"" (batch 10, G137): an element type after
  // "with the" is a relation too; "with the text "x"" stays the text filter.
  const t2 = tokens[i + 2];
  if (w === 'with' && lead(i + 1) && t2 && !t2.quoted && /^[A-Z]/.test(t2.text) && getCategory(t2.text))
    return { rel: 'contains', next: i + 1 };
  const rel = REL_WORDS[w];
  return rel ? { rel, next: i + 1 } : undefined;
}

function parseHead(tokens: Token[], src: string): Description {
  const d: Description = { exact: true, states: [], context: [] };
  const words: string[] = [];
  let i = 0;
  const w0 = tokens[0] && !tokens[0].quoted ? tokens[0].text.toLowerCase() : '';
  if (w0 === 'every' || w0 === 'all') {
    d.every = true;
    if (w0 === 'all') d.spelling = { article: 'all' };
    i++;
  } else if (w0 === 'any' || w0 === 'no') {
    d.quantity = w0;
    i++;
  } else if (w0 === 'exactly' && tokens[1] && /^\d+$/.test(tokens[1].text)) {
    d.quantity = Number(tokens[1].text);
    i += 2;
  } else if (tokens[0] && !tokens[0].quoted && /^(the|a|an)$/i.test(tokens[0].text)) {
    if (tokens[0].text !== 'the') d.spelling = { article: tokens[0].text };
    i++;
  }
  for (; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.quoted) {
      if (d.text !== undefined) throw new PbError('E_INPUT', `two texts in "${src}"`);
      d.text = t.text;
      if (t.mode) d.mode = t.mode;
      continue;
    }
    if (t.text.startsWith('@') && t.text.length > 1) {
      if (d.selector || words.length || d.text !== undefined)
        throw new PbError('E_INPUT', `a named selector stands for the whole element: "${src}"`);
      d.selector = t.text.slice(1);
      continue;
    }
    const w = t.text.toLowerCase();
    if (w === 'where') {
      const q = tokens[i + 1];
      if (!q?.quoted) throw new PbError('E_INPUT', `"where" needs a quoted query in "${src}"`);
      d.where = q.text;
      i++;
      continue;
    }
    if (w === 'exactly') {
      d.caseSensitive = true;
      continue;
    }
    if ((w === 'starting' || w === 'ending') && tokens[i + 1]?.text.toLowerCase() === 'with') {
      d.exact = false;
      d.match = w === 'starting' ? 'starts' : 'ends';
      i++;
      continue;
    }
    if (w === 'matching') {
      d.exact = false;
      d.match = 'regex';
      continue;
    }
    const ord = parseOrdinal(w);
    if (ord !== undefined && d.ordinal === undefined && !words.length) {
      d.ordinal = ord;
      continue;
    }
    if (STATES.includes(w) && !words.length) {
      d.states.push(w);
      continue;
    }
    // "with the label "Name"", "with the identifier containing "Case"" (held 2026-12-11 23:14 and
    // 23:27): the text in front of a type, written out. The older reader has one text, the name the
    // type is found by, so both words reach it here; a comparison word after them is read below.
    if (
      w === 'with' &&
      tokens[i + 1]?.text.toLowerCase() === 'the' &&
      !tokens[i + 1].quoted &&
      /^(label|identifier)$/i.test(tokens[i + 2]?.text ?? '') &&
      !tokens[i + 2].quoted
    ) {
      d.byName = true;
      d.spelling = { ...d.spelling, textWord: `with the ${tokens[i + 2].text.toLowerCase()}` };
      i += 2;
      continue;
    }
    // "with the text "Ann"": the element's text is exactly that (batch 5, item 14).
    if (
      w === 'with' &&
      tokens[i + 1]?.text.toLowerCase() === 'the' &&
      !tokens[i + 1].quoted &&
      tokens[i + 2]?.text.toLowerCase() === 'text' &&
      tokens[i + 3]?.quoted
    ) {
      i += 2;
      d.spelling = { ...d.spelling, textWord: 'with the text' };
      continue;
    }
    if (w === 'containing' || w === 'with') {
      d.exact = false;
      if (tokens[i + 1] && !tokens[i + 1].quoted && tokens[i + 1].text.toLowerCase() === 'text') i++;
      continue;
    }
    // "that are not displayed", "which is visible" (batch 5, item 19): states as filters after the
    // type. "not displayed" and "not visible" keep the hidden ones of the set.
    if ((w === 'that' || w === 'which') && /^(is|are)$/i.test(tokens[i + 1]?.text ?? '')) {
      let k = i + 2;
      const neg = tokens[k]?.text.toLowerCase() === 'not';
      if (neg) k++;
      const st = tokens[k]?.text.toLowerCase();
      if (st && !tokens[k].quoted && STATES.includes(st)) {
        d.states.push(neg ? (OPPOSITE[st] ?? `not ${st}`) : st);
        i = k;
        continue;
      }
    }
    if (w === 'named' || w === 'labeled' || w === 'labelled' || w === 'called') continue;
    words.push(t.text);
  }
  // "group", "parent group", "grandparent group" in lowercase are the group modifier, not the Group
  // element type (Dan, 2026-12-05 23:45, locked: lowercase words are modifiers).
  const g = /^(?:(parent|grandparent)\s+)?group$/.exec(words.join(' '));
  if (g) {
    d.group = g[1] === 'grandparent' ? 2 : g[1] === 'parent' ? 1 : 0;
    words.length = 0;
  }
  // "the parent Section", "the grandparent Section" (the same step as for groups, Dan 2026-12-06).
  const up = /^(parent|grandparent)$/.exec(words[0] ?? '');
  if (up && words.length > 1 && getCategory(words.slice(1).join(' '))) {
    d.parentLevel = up[1] === 'parent' ? 1 : 2;
    words.shift();
  }
  // A lowercase variant name joined to the type by an underscore (G138): searchable_Dropdown.
  const vm = /^([a-z][a-z0-9]*)_(\S+)$/.exec(words[0] ?? '');
  if (vm) {
    d.variant = vm[1];
    words[0] = vm[2];
  }
  if (words.length) {
    const name = words.join(' ');
    // Type names are case-sensitive and start with a capital (batch 18, G167): `Label` is the
    // element, `label` a value type.
    if (/^[a-z]/.test(name) && getCategory(name))
      throw new PbError('E_INPUT', `"${name}" is lowercase in "${src}"`, {
        possibleCause: `this may be because element type names start with a capital (${name[0].toUpperCase()}${name.slice(1)}); lowercase words are value types and modifiers (batch 18)`,
      });
    if (!getCategory(name) && /^[A-Z]/.test(name) && customCategory(name)) {
      d.custom = true;
    } else if (!getCategory(name)) {
      throw new PbError('E_INPUT', `unknown element category "${name}" in "${src}"`, {
        possibleCause:
          'this may be because no built-in or project element type has that name (registerCategory() or a *.selectors.yaml file adds one)',
      });
    }
    d.category = name;
    // A declared plural means more than one (Dan, voice, 2026-12-04 15:59, locked).
    if (categoryWord(name)?.plural) d.plural = true;
  }
  if (d.category === undefined && d.text === undefined && !d.selector && !d.where && d.group === undefined) {
    throw new PbError('E_INPUT', `"${src}" names no element`, {
      possibleCause:
        'this may be because it has neither quoted text nor an element type (the "Save" Button has both)',
    });
  }
  return d;
}

/** Parse an element description. */
export function parseDescription(src: string): Description {
  // "the item of the 2nd Row" (lowercase item, Dan 2026-12-05 23:45, locked).
  const it = /^(?:the\s+)?item\s+of\s+([\s\S]+)$/.exec(src.trim());
  if (it) return { ...parseDescription(it[1]), item: true };
  const tokens = tokenize(src.trim());
  if (!tokens.length) throw new PbError('E_INPUT', 'empty element description');
  // Split at relation phrases: head [rel target] [rel target] ...
  const cuts: { rel: Relation; start: number; next: number; between?: boolean }[] = [];
  for (let i = 1; i < tokens.length; i++) {
    const r = relationAt(tokens, i);
    if (r && r.next < tokens.length) {
      cuts.push({ rel: r.rel, start: i, next: r.next, between: r.between });
      i = r.next - 1;
    }
  }
  const head = parseHead(tokens.slice(0, cuts[0]?.start ?? tokens.length), src);
  cuts.forEach((c, k) => {
    const part = tokens.slice(c.next, cuts[k + 1]?.start ?? tokens.length);
    if (c.between) {
      // "between A and B": after A and before B.
      const and = part.findIndex((t) => !t.quoted && t.text.toLowerCase() === 'and');
      if (and < 1 || and === part.length - 1)
        throw new PbError('E_INPUT', `"between" needs two elements joined by "and" in "${src}"`);
      head.context.push({ rel: 'after', target: parseHead(part.slice(0, and), src), between: true });
      head.context.push({ rel: 'before', target: parseHead(part.slice(and + 1), src) });
      return;
    }
    // A bare quoted text after a relation means "the element with that text".
    head.context.push({ rel: c.rel, target: parseHead(part, src) });
  });
  return head;
}

const ORD_TEXT = (n: number) =>
  n === -1
    ? 'last'
    : `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/** Quote text for a sentence: double quotes, with inner quotes and backslashes escaped. */
export const quote = (s: string, mode?: MatchMode): string => {
  const [a, b] = quotesOf(mode);
  return `${a}${s.replace(/\\/g, '\\\\').replace(new RegExp(a === '"' ? '"' : `\\${a}`, 'g'), `\\${a}`)}${b}`;
};

/**
 * The type's word as the quantity reads (2026-12-04): all Buttons, no Buttons, exactly 3 Buttons;
 * any Button, every Button, exactly 1 Button; a plain plural stays a plural. The name keeps the
 * spelling it was typed in (an alias stays an alias), only its number changes.
 */
function typeWord(d: Description): string {
  const w = d.category ? categoryWord(d.category) : undefined;
  if (!w || !d.category) return d.category ?? '';
  const many = d.every
    ? d.spelling?.article === 'all'
    : d.quantity === 'no'
      ? true
      : typeof d.quantity === 'number'
        ? d.quantity !== 1
        : d.quantity === 'any'
          ? false
          : !!d.plural;
  if (many === w.plural) return d.category;
  const word = many ? w.pluralWord : w.singular;
  // Keep the typed capitals: each word starts as the typed one did.
  const typed = d.category.split(/\s+/);
  return word
    .split(' ')
    .map((x, i) => (/^[A-Z]/.test(typed[i] ?? typed[0]) ? x[0].toUpperCase() + x.slice(1) : x))
    .join(' ');
}

/** Format a description back into words. */
export function formatDescription(d: Description): string {
  if (d.item) return `the item of ${formatDescription({ ...d, item: undefined })}`;
  const lead = (): string => {
    if (d.every) return d.spelling?.article === 'all' ? 'all' : 'every';
    if (d.quantity === 'any' || d.quantity === 'no') return d.quantity;
    if (typeof d.quantity === 'number') return `exactly ${d.quantity}`;
    if (d.plural) return '';
    return d.spelling?.article ?? 'the';
  };
  if (d.selector) return `${lead() || 'the'} @${d.selector}`;
  const parts = [lead()].filter(Boolean);
  if (d.ordinal !== undefined) parts.push(ORD_TEXT(d.ordinal));
  parts.push(...d.states);
  if (d.parentLevel) parts.push(d.parentLevel === 2 ? 'grandparent' : 'parent');
  if (d.caseSensitive) parts.push('exactly');
  const partWord = /^with the (label|identifier)$/.test(d.spelling?.textWord ?? '')
    ? d.spelling!.textWord!
    : undefined;
  const withText =
    (d.spelling?.textWord === 'with the text' || !!partWord) && d.text !== undefined && d.exact;
  if (d.text !== undefined && d.exact && !withText) parts.push(quote(d.text, d.mode));
  if (d.category) parts.push(d.variant ? `${d.variant}_${typeWord(d)}` : typeWord(d));
  if (withText) parts.push(partWord ?? 'with the text', quote(d.text!, d.mode));
  if (d.group !== undefined) parts.push(['group', 'parent group', 'grandparent group'][d.group]);
  if (d.text !== undefined && !d.exact) {
    const word =
      d.match === 'starts'
        ? 'starting with'
        : d.match === 'ends'
          ? 'ending with'
          : d.match === 'regex'
            ? 'matching'
            : 'containing';
    if (partWord) parts.push(partWord);
    parts.push(word, quote(d.text, d.mode));
  }
  if (d.where !== undefined) parts.push('where', quote(d.where));
  d.context.forEach((c, k) => {
    const next = d.context[k + 1];
    if (c.between && next?.rel === 'before')
      parts.push('between', formatDescription(c.target), 'and', formatDescription(next.target));
    else if (c.rel === 'contains') parts.push('containing', formatDescription(c.target));
    else if (!(k && d.context[k - 1].between && c.rel === 'before'))
      parts.push(c.rel, formatDescription(c.target));
  });
  return parts.join(' ');
}
