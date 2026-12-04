// Element descriptions as a person says them:
//   the 2nd "Save" Button
//   the last "View" Link in the "Orders" Table
//   the checked "Remember me" Checkbox
//   the Textbox near "Email"        the Button containing "Sav"
import { type MatchMode, quotesOf } from './match.ts';
import { PbError } from '../registry/index.ts';
import { getCategory } from './categories.ts';

export type Relation = 'in' | 'near' | 'after' | 'before' | 'above' | 'below' | 'left of' | 'right of';

export interface Description {
  /** Category as written (for example "Button"); undefined means any element. */
  category?: string;
  /** Visible text or accessible name. */
  text?: string;
  /** Exact text match (default) or contains ("containing"). */
  exact: boolean;
  /** Other text matches: starting with, ending with, matching (a regular expression, whole name). */
  match?: 'starts' | 'ends' | 'regex';
  /** "exactly": case-sensitive (otherwise any case). */
  caseSensitive?: boolean;
  /** How the text matches, from its quotes (Dan, 2026-12-03, locked): 'x' any case, `x` exact, ~x~ letters only; "x" normal. */
  mode?: MatchMode;
  /** A query that narrows the matches ("where" followed by a quoted query). */
  where?: string;
  /** A named selector (@key) standing for the whole element. */
  selector?: string;
  /** "every": all matches (for actions that allow many). */
  every?: boolean;
  /** Spellings kept for writing the description back as it was typed. */
  spelling?: { article?: string; textWord?: string };
  /** 1-based; -1 is last. */
  ordinal?: number;
  states: string[];
  context: { rel: Relation; target: Description }[];
}

export const STATES = [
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
];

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
function relationAt(tokens: Token[], i: number): { rel: Relation; next: number } | undefined {
  const t = tokens[i];
  if (!t || t.quoted) return undefined;
  const w = t.text.toLowerCase();
  const w2 = tokens[i + 1]?.quoted ? '' : tokens[i + 1]?.text.toLowerCase();
  if ((w === 'right' || w === 'left') && w2 === 'of') return { rel: `${w} of` as Relation, next: i + 2 };
  if (w === 'next' && w2 === 'to') return { rel: 'near', next: i + 2 };
  if (w === 'next') return undefined;
  const rel = REL_WORDS[w];
  return rel ? { rel, next: i + 1 } : undefined;
}

function parseHead(tokens: Token[], src: string): Description {
  const d: Description = { exact: true, states: [], context: [] };
  const words: string[] = [];
  let i = 0;
  if (tokens[0] && !tokens[0].quoted && /^every$/i.test(tokens[0].text)) {
    d.every = true;
    i++;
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
    if (w === 'containing' || w === 'with') {
      d.exact = false;
      if (tokens[i + 1] && !tokens[i + 1].quoted && tokens[i + 1].text.toLowerCase() === 'text') i++;
      continue;
    }
    if (w === 'named' || w === 'labeled' || w === 'labelled' || w === 'called') continue;
    words.push(t.text);
  }
  if (words.length) {
    const name = words.join(' ');
    if (!getCategory(name)) {
      throw new PbError('E_INPUT', `unknown element category "${name}" in "${src}"`, {
        fix: 'use a built-in category (Button, Link, Textbox, ...) or registerCategory()',
      });
    }
    d.category = name;
  }
  if (d.category === undefined && d.text === undefined && !d.selector && !d.where) {
    throw new PbError('E_INPUT', `"${src}" names no element`, {
      fix: 'add quoted text or a category, e.g. the "Save" Button',
    });
  }
  return d;
}

/** Parse an element description. */
export function parseDescription(src: string): Description {
  const tokens = tokenize(src.trim());
  if (!tokens.length) throw new PbError('E_INPUT', 'empty element description');
  // Split at relation phrases: head [rel target] [rel target] ...
  const cuts: { rel: Relation; start: number; next: number }[] = [];
  for (let i = 1; i < tokens.length; i++) {
    const r = relationAt(tokens, i);
    if (r && r.next < tokens.length) {
      cuts.push({ rel: r.rel, start: i, next: r.next });
      i = r.next - 1;
    }
  }
  const head = parseHead(tokens.slice(0, cuts[0]?.start ?? tokens.length), src);
  cuts.forEach((c, k) => {
    const part = tokens.slice(c.next, cuts[k + 1]?.start ?? tokens.length);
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

/** Format a description back into words. */
export function formatDescription(d: Description): string {
  if (d.selector) return `${d.every ? 'every' : (d.spelling?.article ?? 'the')} @${d.selector}`;
  const parts = [d.every ? 'every' : (d.spelling?.article ?? 'the')];
  if (d.ordinal !== undefined) parts.push(ORD_TEXT(d.ordinal));
  parts.push(...d.states);
  if (d.caseSensitive) parts.push('exactly');
  if (d.text !== undefined && d.exact) parts.push(quote(d.text, d.mode));
  if (d.category) parts.push(d.category);
  if (d.text !== undefined && !d.exact) {
    const word =
      d.match === 'starts'
        ? 'starting with'
        : d.match === 'ends'
          ? 'ending with'
          : d.match === 'regex'
            ? 'matching'
            : 'containing';
    parts.push(word, quote(d.text, d.mode));
  }
  if (d.where !== undefined) parts.push('where', quote(d.where));
  for (const c of d.context) parts.push(c.rel, formatDescription(c.target));
  return parts.join(' ');
}
