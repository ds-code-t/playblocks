// The Queries grammar (docs/research/lexicon.md, batches 17 to 27; gaps G166 to G176): a description
// read into a tree, written back in the form each position calls for. Nothing here touches a page or
// resolves a template (AGENTS.md principle 23): it parses only. The evaluator (evaluate.ts) runs the
// tree over any source through a small adapter (principle 21).
//
// The rules it follows, in short:
// - a value before a type binds first (`"Save" Button`); a plain number before a type is a count
//   (`3 Cells`, with the count words `more than`, `fewer than`, `at least`, `at most`); `#n` after a
//   type picks first (`Row #2`); an ordinal wraps everything after it (`the 2nd Row containing ...`),
//   with `from last`, ranges with `to`, and `every 2nd` for every Nth;
// - the `-ing` form filters and the plain verb claims (batch 19); a filter attaches to the nearest
//   thing before it, and `and` before another filter climbs back one level;
// - `every`, `any` and `no` wrap the description to their right, the same word in a chain (batch 25);
// - a value type reads its left side (`Price number`, `Cells count`), or wraps with `of`
//   (`count of Rows`, `matches of /\d+/ in Price content`);
// - `that` carries no meaning: read past, except `that is <state>` after a pick (batch 24).
import { modifierNames } from './definitions.ts';
import { PbError } from '../registry/index.ts';
import { pluralOf, singularOf } from './forms.ts';
import {
  COUNT_WORDS,
  type CountWord,
  couplingAt,
  formFor,
  isQuantifier,
  isState,
  isValueType,
  type Quantifier,
} from './words.ts';
import { quantityOf } from './quantity.ts';

// ---------- the tree ----------

export interface Value {
  kind: 'value';
  /** The text inside its delimiters. */
  text: string;
  /**
   * double: a string; number: a plain number; template: {{x}}; slot: '...'; regex: /.../;
   * kind: `a number`, any value of the value type named in `text` (Dan, 2026-12-11 22:09: the Cell
   * contains a number), as the object of a comparison word.
   */
  quote: 'double' | 'number' | 'template' | 'slot' | 'regex' | 'kind';
  /** A value type after it: "5" number, {{x}} number. */
  vtype?: string;
  /** A comparison modifier after it (lexicon row 3): `"x" ignoring case`. */
  modifier?: string;
}

export interface ValueList {
  kind: 'list';
  /** The joiner between the items: and (every one) or or (at least one). */
  by: 'and' | 'or';
  /**
   * A how-many word in front of the list (held 2026-12-11 10:54): none of, 2 of, at least 2 of. It
   * says how many of the items must hold, in place of the joiner; the word is a row of quantity.ts.
   */
  how?: { word: string; n?: number };
  items: Operand[];
}

/** A position: a number counted from the start or the end, with an optional `to` end (a range). */
export interface Position {
  n: number;
  fromEnd?: boolean;
  to?: { n: number; fromEnd?: boolean };
}

export interface Thing {
  kind: 'thing';
  /** every / any / no: wraps the description to its right (batch 21, 25). */
  quant?: Quantifier;
  /** every Nth (batch 27): with quant every. */
  nth?: Position;
  /** An ordinal or a range wrapping everything after it (batch 19). */
  position?: Position;
  /** A count before the type (batch 18): exactly (unwritten), more than, fewer than, at least, at most. */
  count?: { word: CountWord; n: number | Value; within?: number };
  /** States in front (filters before any pick). */
  states: { state: string; not?: boolean }[];
  /** The name: quoted text before the type (its associated text). */
  name?: Value;
  /** The element type, as defined (singular); undefined when only a name is given. */
  type?: string;
  /** Written as a plural (the whole set). */
  plural?: boolean;
  /** `Row #2`: picks first (batch 19). */
  pick?: number;
  /** A value type reading this thing (`Price number`, `Cells count`). */
  vtype?: string;
  /** `(the Cells containing "5") count`: the count of the whole description, written after it. */
  countAfter?: true;
  /** An in-chain quantifier's own test (`Row with every Cell checked`: checked). */
  test?: Claim;
  filters: Filter[];
  /** The article as typed (kept for writing back). */
  article?: string;
  /**
   * Found by a named selector from the project's selectors file rather than by its type (under
   * the hood): `the @ui.nameBox`, written `@ui.nameBox` here. A query written in the step went
   * (2026-12-13 01:01): a query belongs in a type's definition.
   */
  query?: string;
}

export type Filter =
  | { kind: 'state'; state: string; not?: boolean }
  /** `that is a Row` (held 2026-12-11 10:06): a type check as a filter; nothing is searched for. */
  | { kind: 'type'; type: string; not?: boolean }
  /** `that has a value`, `that has no value` (held 2026-12-11 15:08 and 23:33). */
  | { kind: 'valued'; not?: boolean }
  /**
   * A part of the thing compared (held 2026-12-11 23:14 and 23:27): `with the label "Name"`,
   * `with the identifier containing "Case"`. The identifier is what the type is found by, the text
   * in front of the type; with no comparison word it is exactly that match. The label is the label
   * itself. Any comparison word and modifier of the grammar fits; with none, the part equals.
   */
  | PartFilter
  | { kind: 'couple'; word: string; not?: boolean; object: Operand; and?: Operand }
  /**
   * Filters joined by `or` (the backbone, 2026-12-13): a candidate passes when one of them does. All
   * that describes one thing is one list with one joiner; `and` is the plain list of filters.
   */
  | { kind: 'any'; items: Filter[]; not?: boolean };

/**
 * A part compared (locked 2026-12-12 01:45): `where the label is "Name"`, `where the identifier
 * contains /Case/`, `where the attribute "href" contains "/help"`. The comparison word is always
 * written (`is` kept as typed); `with` only relates things. A pattern in front of a type (`the
 * /^Case/ Field`) is `where the identifier contains /^Case/`, written back in front (`front`).
 */
export interface PartFilter {
  kind: 'part';
  part: string;
  /** The attribute's name, for `the attribute "href"`. */
  attr?: string;
  word?: string;
  /** Written with `is` (a word of its own that means equals unless defined). */
  is?: true;
  /** A pattern typed in front of the type. */
  front?: true;
  object: Value | ValueList;
  not?: boolean;
}

/** A value type wrapping what is on its right with `of` (batch 18): `count of Rows`, `matches of /x/ in ...`. */
export interface OfWrapper {
  kind: 'of';
  vtype: string;
  /** `the /x/ match in …`: the first match only (held 2026-12-12 02:46). */
  first?: true;
  /** The article as typed. */
  article?: string;
  /** An extra input (the pattern of `matches of`). */
  extra?: Value;
  inside: Operand;
}

export interface ItRef {
  kind: 'it';
  word: 'it' | 'them';
}

export type Operand = Thing | Value | ValueList | OfWrapper | ItRef;

export type Claim =
  | { kind: 'exists'; not?: boolean }
  | { kind: 'state'; state: string; not?: boolean }
  | { kind: 'type'; type: string; not?: boolean }
  /**
   * `has a value`, `has no value` (held 2026-12-11 15:08; Dan, 23:33: "Empty text box does not have
   * a value"): what the thing holds is not empty. 0, false and spaces are values; unset, null and
   * empty text are not.
   */
  | { kind: 'valued'; not?: boolean }
  /** A part compared, kept only when a where-filter is pushed back as a claim (no form of its own). */
  | PartFilter
  /** `is the 2nd checked Row` (held 2026-12-11 10:49): the same element as the one found. */
  | { kind: 'same'; object: Operand; not?: boolean }
  /** `is` set: written `is "Open"` (held 10:06): a comparison word of its own, equals by default. */
  | { kind: 'couple'; word: string; not?: boolean; object: Operand; and?: Operand; is?: true }
  /**
   * Claims joined by `and` (all) or `or` (any), or a group of them (the backbone, 2026-12-13):
   * `is visible and (checked or enabled)`, `contains "A" and is enabled`.
   */
  | { kind: 'all' | 'any'; items: Claim[]; not?: boolean };

export interface Hint {
  /** What was typed. */
  from: string;
  /** What it was read as. */
  to: string;
  why: string;
}

export interface Check {
  subject: Operand;
  claim: Claim;
  /** The claim popped out of the subject's own filters (batch 24), or `exists` was taken. */
  popped?: 'filter' | 'exists';
}

// ---------- types: the lookup is the caller's (the describe catalog, a profile) ----------

/**
 * Finds the longest known element type name at the start of the words (G161): spaces collapsed, an
 * underscore a space, a dash part of the name, case-sensitive, capitalised. `plural` when the words
 * are its plural form.
 */
export type TypeLookup = (words: string[]) => { name: string; length: number; plural: boolean } | undefined;

/** The default: a run of capitalised words is a type; a plural is undone by the dictionary. */
export const capitalisedTypes: TypeLookup = (words) => {
  let n = 0;
  while (n < words.length && /^[A-Z][\w-]*$/.test(words[n]) && !/^(I)$/.test(words[n])) n++;
  if (!n) return undefined;
  const typed = words.slice(0, n).join(' ');
  const sg = singularOf(typed);
  return sg ? { name: sg.word, length: n, plural: true } : { name: typed, length: n, plural: false };
};

/** A lookup over a list of known names (with their plurals), longest first. */
export function typesFrom(names: Iterable<string>, plurals: Record<string, string> = {}): TypeLookup {
  const known = new Map<string, { name: string; plural: boolean }>();
  for (const name of names) {
    const n = name.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    known.set(n, { name: n, plural: false });
    known.set(plurals[n] ?? pluralOf(n).word, { name: n, plural: true });
  }
  const longest = Math.max(1, ...[...known.keys()].map((k) => k.split(' ').length));
  return (words) => {
    for (let n = Math.min(longest, words.length); n >= 1; n--) {
      const k = known.get(words.slice(0, n).join(' ').replace(/_/g, ' '));
      if (k) return { ...k, length: n };
    }
    return undefined;
  };
}

// ---------- tokens ----------

type Tok =
  | { t: 'word'; v: string }
  | { t: 'str'; v: string }
  | { t: 'slot'; v: string }
  | { t: 'tpl'; v: string }
  | { t: 're'; v: string }
  | { t: 'num'; v: string }
  | { t: 'pick'; v: number }
  | { t: 'punct'; v: string };

export function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const s = src;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '"' || c === '“') {
      const close = c === '“' ? '”' : '"';
      let j = i + 1;
      let v = '';
      while (j < s.length && s[j] !== close) {
        if (s[j] === '\\' && j + 1 < s.length) {
          v += s[j + 1];
          j += 2;
          continue;
        }
        v += s[j++];
      }
      if (j >= s.length) throw new PbError('E_INPUT', `unclosed quote in "${src}"`);
      out.push({ t: 'str', v });
      i = j + 1;
      continue;
    }
    if (c === "'" && (i === 0 || /[\s(,]/.test(s[i - 1]))) {
      const j = s.indexOf("'", i + 1);
      if (j < 0) throw new PbError('E_INPUT', `unclosed single quote in "${src}"`);
      out.push({ t: 'slot', v: s.slice(i + 1, j) });
      i = j + 1;
      continue;
    }
    if (s.startsWith('{{', i)) {
      let depth = 0;
      let j = i;
      for (; j < s.length; j++) {
        if (s.startsWith('{{', j)) {
          depth++;
          j++;
        } else if (s.startsWith('}}', j)) {
          depth--;
          j++;
          if (!depth) break;
        }
      }
      if (depth) throw new PbError('E_INPUT', `unclosed {{ in "${src}"`);
      out.push({ t: 'tpl', v: s.slice(i + 2, j - 1) });
      i = j + 1;
      continue;
    }
    if (c === '/' && (i === 0 || /\s/.test(s[i - 1]))) {
      let j = i + 1;
      while (j < s.length && s[j] !== '/') j += s[j] === '\\' ? 2 : 1;
      if (j < s.length && (j + 1 === s.length || /[\s,)]/.test(s[j + 1]))) {
        out.push({ t: 're', v: s.slice(i + 1, j) });
        i = j + 1;
        continue;
      }
    }
    if ('(),:'.includes(c)) {
      out.push({ t: 'punct', v: c });
      i++;
      continue;
    }
    const m = /^#(\d+)\b/.exec(s.slice(i));
    if (m) {
      out.push({ t: 'pick', v: Number(m[1]) });
      i += m[0].length;
      continue;
    }
    const w = /^[^\s(),:"“]+/.exec(s.slice(i))![0];
    out.push(/^-?\d+(?:\.\d+)?$/.test(w) ? { t: 'num', v: w } : { t: 'word', v: w });
    i += w.length;
  }
  return out;
}

// ---------- the parser ----------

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
};

function ordinal(w: string): { n: number; fromEnd?: boolean } | undefined {
  const lw = w.toLowerCase();
  if (lw === 'last') return { n: 1, fromEnd: true };
  if (lw in ORDINAL_WORDS) return { n: ORDINAL_WORDS[lw] };
  const m = /^(\d+)(st|nd|rd|th)$/.exec(lw);
  return m ? { n: Number(m[1]) } : undefined;
}

const CLAIM_START = /^(is|are|has|have|exists|exist|does|do|was|were)$/;

export interface ParseOptions {
  types?: TypeLookup;
  /**
   * Where only a filter fits (an action's object): a claim form typed there is read as the filter,
   * with a note (batch 20).
   */
  filterOnly?: boolean;
}

class Parser {
  i = 0;
  hints: Hint[] = [];
  /** A `that` clause was read (an old form): `and contains` after it reads as a filter too. */
  sawThat = false;
  readonly types: TypeLookup;
  readonly toks: Tok[];
  readonly src: string;
  readonly opts: ParseOptions;
  constructor(toks: Tok[], src: string, opts: ParseOptions) {
    this.toks = toks;
    this.src = src;
    this.opts = opts;
    this.types = opts.types ?? capitalisedTypes;
  }
  peek(k = 0): Tok | undefined {
    return this.toks[this.i + k];
  }
  word(k = 0): string | undefined {
    const t = this.peek(k);
    return t?.t === 'word' ? t.v : undefined;
  }
  lw(k = 0): string | undefined {
    return this.word(k)?.toLowerCase();
  }
  /** Lowercase words from here, up to the first token that is not a word. */
  wordsAhead(max = 4): string[] {
    const out: string[] = [];
    for (let k = 0; k < max; k++) {
      const w = this.lw(k);
      if (w === undefined) break;
      out.push(w);
    }
    return out;
  }
  fail(msg: string, cause?: string): never {
    throw new PbError('E_INPUT', `${msg} in "${this.src}"`, cause ? { possibleCause: cause } : undefined);
  }
  hint(from: string, to: string, why: string): void {
    this.hints.push({ from, to, why });
  }

  isValueTok(k = 0): boolean {
    const t = this.peek(k);
    return !!t && (t.t === 'str' || t.t === 'tpl' || t.t === 'slot' || t.t === 're' || t.t === 'num');
  }

  value(): Value {
    const t = this.peek()!;
    this.i++;
    const quote =
      t.t === 'str'
        ? 'double'
        : t.t === 'num'
          ? 'number'
          : t.t === 'tpl'
            ? 'template'
            : t.t === 'slot'
              ? 'slot'
              : 'regex';
    const v: Value = { kind: 'value', text: String(t.v), quote };
    const vt = this.word();
    if (vt && isValueType(vt) && this.lw(1) !== 'of') {
      v.vtype = vt;
      this.i++;
    }
    // A comparison modifier by name, one or more words (`ignoring case`), as defined (row 3).
    const ahead = this.wordsAhead(4);
    for (const name of modifierNames().sort((a, b) => b.split(' ').length - a.split(' ').length)) {
      const parts = name.split(' ');
      if (name !== 'normal' && parts.every((p, k) => ahead[k] === p)) {
        v.modifier = name;
        this.i += parts.length;
        break;
      }
    }
    return v;
  }

  /** Values side by side make a list; the last `and` or `or` decides (lexicon, "Lists of values"). */
  values(): Value | ValueList {
    const items: Operand[] = [this.value()];
    let by: 'and' | 'or' | undefined;
    for (;;) {
      if (this.isValueTok()) {
        items.push(this.value());
        continue;
      }
      const w = this.lw();
      if ((w === 'or' || w === 'and') && this.isValueTok(1)) {
        if (by && by !== w) this.fail('a list mixes "or" and "and"');
        by = w;
        this.i++;
        items.push(this.value());
        continue;
      }
      break;
    }
    return items.length === 1 ? (items[0] as Value) : { kind: 'list', by: by ?? 'or', items };
  }

  startsThing(k = 0): boolean {
    const t = this.peek(k);
    if (!t) return false;
    if (t.t === 'str' || t.t === 'slot' || t.t === 'tpl') return true;
    if (t.t === 'num') return true;
    if (t.t === 'punct') return t.v === '(';
    if (t.t !== 'word') return false;
    const w = t.v.toLowerCase();
    if (/^(the|a|an|all|it|them)$/.test(w) || isQuantifier(w) || ordinal(w) || isState(w)) return true;
    if ((COUNT_WORDS as readonly string[]).some((c) => c.split(' ')[0] === w)) return true;
    if (isValueType(t.v) && this.lw(k + 1) === 'of') return true;
    return !!this.types(
      this.toks.slice(this.i + k, this.i + k + 6).flatMap((x) => (x.t === 'word' ? [x.v] : [])),
    );
  }

  operand(depth: number): Operand {
    const t = this.peek();
    if (!t) this.fail('a description is missing');
    if (t.t === 'punct' && t.v === '(') {
      this.i++;
      const inner = this.operand(depth);
      if (this.peek()?.t !== 'punct' || this.peek()?.v !== ')') this.fail('a "(" is not closed');
      this.i++;
      // The count of a filtered set (judgment call, 2026-12-12): `(the Cells containing "5") count`.
      if (inner.kind === 'thing' && !inner.vtype && this.lw() === 'count') {
        inner.vtype = 'count';
        inner.countAfter = true;
        this.i++;
      }
      if (inner.kind === 'thing') this.filters(inner, depth);
      return inner;
    }
    const w = this.word();
    if (w && (w.toLowerCase() === 'it' || w.toLowerCase() === 'them')) {
      this.i++;
      return { kind: 'it', word: w.toLowerCase() as 'it' | 'them' };
    }
    // `<value type> of …` is dropped (locked 2026-12-12 01:45: of goes only between element types;
    // the count is `the Rows count`). A pattern's matches (held 02:46): `the /\d+/ matches in "…"`
    // (every match), `the /\d+/ match in "…"` (the first).
    if (w && isValueType(w) && this.lw(1) === 'of')
      this.fail(
        `"${w} of" is not a form`,
        w === 'count' || w === 'number'
          ? 'the count goes after the type: the Rows count'
          : w === 'matches'
            ? 'a pattern\'s matches: the /\\d+/ matches in "…"'
            : `the part goes after the type: the Button ${w}`,
      );
    {
      const at = this.lw() === 'the' ? 1 : 0;
      const pt = this.peek(at);
      const mw = this.lw(at + 1);
      // A value type stands where a pattern stands: `the phone matches in the Address`.
      const vtHere = pt?.t === 'word' && isValueType(String(pt.v)) && String(pt.v) !== 'matches';
      if ((pt?.t === 're' || vtHere) && (mw === 'matches' || mw === 'match') && this.lw(at + 2) === 'in') {
        const pattern: Value = vtHere
          ? { kind: 'value', text: String(pt!.v), quote: 'kind' }
          : { kind: 'value', text: String(pt!.v), quote: 'regex' };
        this.i += at + 3;
        const of: OfWrapper = {
          kind: 'of',
          vtype: 'matches',
          extra: pattern,
          ...(mw === 'match' ? { first: true as const } : {}),
          ...(at ? { article: 'the' } : {}),
          inside: this.operand(depth + 1),
        };
        return of;
      }
    }
    // A plain value (not a name before a type).
    if (this.isValueTok() && !this.nameBeforeType()) {
      if (this.peek()?.t === 'num' && this.countAhead()) return this.thing(depth);
      return this.values();
    }
    return this.thing(depth);
  }

  /** True when the value here is a name directly before a type (or a count before a type). */
  nameBeforeType(): boolean {
    const t = this.peek();
    if (!t) return false;
    // A pattern in front of a type (locked 2026-12-12 01:45): right before it, with no states between.
    if (t.t === 're') return this.isTypeAt(1);
    let k = 1;
    while (this.lw(k) && isState(this.lw(k)!)) k++;
    // A count before a pattern before a type: `2 /Name|Email/ Textboxes`.
    if (t.t === 'num' && this.peek(k)?.t === 're') return this.isTypeAt(k + 1);
    const after = this.toks.slice(this.i + k, this.i + k + 6).flatMap((x) => (x.t === 'word' ? [x.v] : []));
    return this.peek(k)?.t === 'word' && !!this.types(after);
  }

  countAhead(): boolean {
    return this.nameBeforeType();
  }

  position(): Position | undefined {
    const first = this.word() && ordinal(this.word()!);
    if (!first) return undefined;
    this.i++;
    const p: Position = { ...first };
    if (this.lw() === 'from' && this.lw(1) === 'last') {
      p.fromEnd = true;
      this.i += 2;
    }
    if (this.lw() === 'to' && this.word(1) && ordinal(this.word(1)!)) {
      this.i++;
      const second = ordinal(this.word()!)!;
      this.i++;
      const to = { ...second };
      if (this.lw() === 'from' && this.lw(1) === 'last') {
        to.fromEnd = true;
        this.i += 2;
      }
      p.to = to;
    }
    return p;
  }

  thing(depth: number): Thing {
    const th: Thing = { kind: 'thing', states: [], filters: [] };
    let w = this.lw();
    if (w === 'all' && this.peek(1)) {
      // A removed form (batch 25): read as every, with a hint.
      this.hint('all', 'every', 'the quantifiers are every, any and no (batch 25)');
      th.quant = 'every';
      this.i++;
      if (this.lw() === 'of' && this.lw(1) === 'the') this.i += 2;
      else if (this.lw() === 'the') this.i++;
    } else if (w === 'none' && this.lw(1) === 'of') {
      this.hint('none of', 'no', 'the quantifiers are every, any and no (batch 25)');
      th.quant = 'no';
      this.i += 2;
      if (this.lw() === 'the') this.i++;
    } else if (w && isQuantifier(w)) {
      th.quant = w;
      this.i++;
      if (w === 'every') {
        const nth = this.position();
        if (nth) {
          if (nth.to) this.fail('"every" before a range: every Nth takes one number (every 2nd Cell)');
          th.nth = nth;
        }
      }
    }
    w = this.lw();
    if (w === 'the' && this.lw(1) === 'only') {
      // the only [N] (held 2026-12-11 16:14): there are exactly that many; with no number, one.
      if (th.quant) this.fail(`"${th.quant}" before "the only": one how-many word to a thing`);
      this.i += 2;
      const n = this.peek();
      if (n?.t === 'num' || n?.t === 'tpl') {
        this.i++;
        th.count = {
          word: 'the only',
          n: n.t === 'num' ? Number(n.v) : { kind: 'value', text: String(n.v), quote: 'template' },
        };
      } else th.count = { word: 'the only', n: 1 };
    } else if (w === 'the' || w === 'a' || w === 'an') {
      th.article = w;
      this.i++;
    }
    if (!th.nth) {
      const pos = this.position();
      if (pos) th.position = pos;
    }
    // A count: [count word] number before a type.
    const cw = (COUNT_WORDS as readonly string[]).find((c) => {
      const parts = c.split(' ');
      return parts.every((p, k) => this.lw(k) === p);
    }) as CountWord | undefined;
    if (th.count) {
      // the only: read above
    } else if (
      cw &&
      (this.peek(cw.split(' ').length)?.t === 'num' || this.peek(cw.split(' ').length)?.t === 'tpl')
    ) {
      this.i += cw.split(' ').length;
      const n = this.peek()!;
      this.i++;
      th.count = {
        word: cw,
        n: n.t === 'num' ? Number(n.v) : { kind: 'value', text: String(n.v), quote: 'template' },
      };
    } else if (this.peek()?.t === 'num' && this.nameBeforeType()) {
      th.count = { word: 'exactly', n: Number(this.peek()!.v as string) };
      this.i++;
    }
    // States in front.
    for (;;) {
      const s = this.lw();
      if (s === 'not' && this.lw(1) && isState(this.lw(1)!)) {
        th.states.push({ state: this.lw(1)!, not: true });
        this.i += 2;
        continue;
      }
      if (s && isState(s) && !this.isTypeAt(0)) {
        th.states.push({ state: s });
        this.i++;
        continue;
      }
      break;
    }
    // A pattern in front of a type (locked 2026-12-12 01:45): `the /^Case/ Field` is the Field whose
    // identifier contains the pattern.
    let frontPattern: PartFilter | undefined;
    if (this.peek()?.t === 're' && this.isTypeAt(1)) {
      frontPattern = {
        kind: 'part',
        part: 'identifier',
        word: 'contain',
        front: true,
        object: { kind: 'value', text: String(this.peek()!.v), quote: 'regex' },
      };
      this.i++;
    }
    if (!frontPattern && this.isValueTok() && this.peek()?.t !== 're' && this.peek()?.t !== 'num') {
      const t = this.peek()!;
      this.i++;
      th.name = {
        kind: 'value',
        text: String(t.v),
        quote: t.t === 'str' ? 'double' : t.t === 'tpl' ? 'template' : 'slot',
      };
      while (this.lw() && isState(this.lw()!) && !this.isTypeAt(0)) {
        th.states.push({ state: this.lw()! });
        this.i++;
      }
    }
    const typeWords = this.toks.slice(this.i, this.i + 8).flatMap((x) => (x.t === 'word' ? [x.v] : []));
    // Only consecutive words count.
    let run = 0;
    while (this.peek(run)?.t === 'word') run++;
    const ty = this.types(typeWords.slice(0, run));
    if (frontPattern) th.filters.push(frontPattern);
    if (ty) {
      th.type = ty.name;
      if (ty.plural && th.quant !== 'every' && th.quant !== 'any') th.plural = true;
      this.i += ty.length;
    } else if (!th.name) {
      const got = this.word();
      if (got && /^[a-z]/.test(got) && this.types([got[0].toUpperCase() + got.slice(1)]))
        this.fail(
          `"${got}" is lowercase`,
          `type names are case-sensitive and start with a capital (${got[0].toUpperCase()}${got.slice(1)}); lowercase words are value types (batch 18)`,
        );
      this.fail(`${got ? `"${got}" is not a known element type` : 'a thing is missing'}`);
    }
    if (this.peek()?.t === 'pick') {
      if (th.position)
        this.fail(
          '"#" cannot sit inside an ordinal (batch 19: Row #2 picks first, the 2nd Row filters first)',
        );
      th.pick = (this.peek() as { v: number }).v;
      this.i++;
    }
    const vt = this.word();
    // `matches` is a type word (the Rows matches) and the claim form of match: with a value right
    // after it, it is the claim (the Textbox matches /^Ada/).
    const next = this.peek(1);
    const claimForm =
      !!vt &&
      couplingAt([vt.toLowerCase()])?.role === 'claim' &&
      !!next &&
      (next.t === 'str' || next.t === 're' || next.t === 'tpl' || next.t === 'slot' || next.t === 'num');
    if (vt && isValueType(vt) && this.lw(1) !== 'of' && !claimForm) {
      th.vtype = vt;
      this.i++;
    }
    // An in-chain quantifier's test: a bare state after its type (`every Cell checked`).
    if (depth > 0 && th.quant) {
      const neg = this.lw() === 'not';
      const st = this.lw(neg ? 1 : 0);
      if (st && isState(st)) {
        th.test = { kind: 'state', state: st, ...(neg ? { not: true } : {}) };
        this.i += neg ? 2 : 1;
      }
    } else if (depth > 0 && th.count) {
      const st = this.lw();
      if (st && isState(st) && this.lw(-1) !== 'is')
        this.fail(
          `a state after a counted type ("${st}")`,
          `the state goes in front: ${th.count.n} ${st} ${th.type} (batch 26)`,
        );
    }
    this.filters(th, depth);
    return th;
  }

  isTypeAt(k: number): boolean {
    const ws = this.toks.slice(this.i + k, this.i + k + 6).flatMap((x) => (x.t === 'word' ? [x.v] : []));
    const ty = this.types(ws);
    return !!ty && !/^[a-z]/.test(ws[0] ?? '');
  }

  filters(th: Thing, depth: number): void {
    let not = false;
    for (;;) {
      const w = this.lw();
      if (w === undefined) break;
      if (w === 'that') {
        const be = this.lw(1);
        if (
          (be === 'has' || be === 'have') &&
          (this.lw(2) === 'a' || this.lw(2) === 'no') &&
          this.lw(3) === 'value'
        ) {
          // that has a value, that has no value (held 2026-12-11 15:08).
          th.filters.push({ kind: 'valued', ...(this.lw(2) === 'no' ? { not: true } : {}) });
          this.i += 4;
          continue;
        }
        const neg = this.lw(2) === 'not';
        const st = this.lw(neg ? 3 : 2);
        if ((be === 'is' || be === 'are') && st && isState(st)) {
          th.filters.push({ kind: 'state', state: st, ...(neg ? { not: true } : {}) });
          if (th.pick === undefined)
            this.hint(
              `that ${be} ${neg ? 'not ' : ''}${st}`,
              `${neg ? 'not ' : ''}${st} in front`,
              'a state goes in front; "that is" is its form only after a pick (batch 24)',
            );
          this.i += neg ? 4 : 3;
          continue;
        }
        const art = this.lw(neg ? 3 : 2);
        const vt = this.lw(neg ? 4 : 3);
        if ((be === 'is' || be === 'are') && (art === 'a' || art === 'an') && vt && isValueType(vt)) {
          // that is a number: a value type asked of what the thing holds (Dan, 2026-12-11 22:06).
          this.i += neg ? 5 : 4;
          th.filters.push({ kind: 'type', type: vt, ...(neg ? { not: true } : {}) });
          continue;
        }
        if ((be === 'is' || be === 'are') && (art === 'a' || art === 'an') && this.isTypeAt(neg ? 4 : 3)) {
          // that is a Row (held 2026-12-11 10:06): a type check as a filter.
          this.i += neg ? 4 : 3;
          const ws = this.toks.slice(this.i, this.i + 6).flatMap((x) => (x.t === 'word' ? [x.v] : []));
          const ty = this.types(ws)!;
          this.i += ty.length;
          th.filters.push({ kind: 'type', type: ty.name, ...(neg ? { not: true } : {}) });
          continue;
        }
        // that goes only with is <state>, is a <type> and has a value (2026-12-12 03:15: that contains,
        // that is containing and a bare that are dropped, with no hint).
        this.fail(
          `"that ${be ?? ''}" is not a form`,
          'a filter is written in its own form: the Row containing "A", the 2nd Row that is checked',
        );
      }
      if (w === 'not') {
        not = !not;
        this.i++;
        continue;
      }
      if (w === 'without') {
        this.hint('without', 'not with', 'no "without" keyword: it is "not with" (lexicon, negation)');
        this.i++;
        this.couple(th, 'with', !not, depth);
        not = false;
        continue;
      }
      if (w === 'whose')
        this.fail(
          '"whose" is not a built-in word',
          'Row whose Cell is red is written Row with a red Cell (lexicon, "No whose")',
        );
      if (w === 'and' || w === 'or') {
        const next = this.wordsAhead(5).slice(1);
        const cn = couplingAt(next);
        const filterNext =
          next[0] === 'not' ||
          next[0] === 'that' ||
          (next[0] === 'where' && this.partAt(1)) ||
          cn?.role === 'filter' ||
          next[0] === 'without' ||
          (cn?.role === 'claim' && (this.sawThat || !!this.opts.filterOnly) && !CLAIM_START.test(next[0]));
        if (!filterNext) break;
        // provisional P2: and before a filter climbs back to the thing above (batch 19); and before a
        // verb starts a new phrase (the step parser splits there first).
        if (depth > 0) break;
        if (w === 'or')
          this.fail('"or" between filters', 'filters join with "and"; two conditions are two claims');
        this.i++;
        continue;
      }
      if (w === 'where' && this.partAt()) {
        if (not) this.fail('"not where"', 'write the not in the comparison: where the label is not "Name"');
        th.filters.push(this.part());
        continue;
      }
      const cl = couplingAt(this.wordsAhead(4));
      if (cl && cl.role === 'filter') {
        this.i += cl.length;
        this.couple(th, cl.word.word, not, depth);
        not = false;
        continue;
      }
      if (
        cl &&
        cl.role === 'claim' &&
        (this.opts.filterOnly || (this.sawThat && this.lw(-1) === 'and')) &&
        !CLAIM_START.test(w)
      ) {
        this.hint(
          cl.word.claim[0],
          cl.word.filter,
          'a claim form where only a filter fits is read as the filter (batch 20)',
        );
        this.i += cl.length;
        this.couple(th, cl.word.word, not, depth);
        not = false;
        continue;
      }
      if (isState(w) && depth === 0 && !CLAIM_START.test(this.lw(-1) ?? '')) {
        // A bare state after the noun: written "that is checked" (after a pick) or in front.
        this.hint(
          w,
          th.pick !== undefined ? `that is ${w}` : `${w} in front`,
          'a bare state after the noun is written in front, or "that is" after a pick',
        );
        th.filters.push({ kind: 'state', state: w, ...(not ? { not: true } : {}) });
        not = false;
        this.i++;
        continue;
      }
      break;
    }
    if (not) this.fail('"not" with nothing after it');
  }

  /** At `where the <part>`: whether a part of the thing is named here. */
  partAt(k = 0): boolean {
    const p = this.lw(k + 2) ?? '';
    return (
      this.lw(k + 1) === 'the' && (PART_WORDS.has(p) || (p === 'attribute' && this.peek(k + 3)?.t === 'str'))
    );
  }

  /**
   * `where the label is "Name"`, `where the identifier contains /Case/ ignoring case`, `where the
   * attribute "href" contains "/help"` (locked 2026-12-12 01:45): the comparison is always written.
   */
  part(): PartFilter {
    this.i += 2;
    const part = this.lw()!;
    this.i++;
    let attr: string | undefined;
    if (part === 'attribute') {
      attr = String(this.peek()!.v);
      this.i++;
    }
    const at = this.i;
    const said = `where the ${part}${attr ? ` "${attr}"` : ''}`;
    if (!this.peek()) this.fail(`"${said}" has nothing after it`, `${said} is "…"`);
    let c: Claim;
    try {
      c = this.claim();
    } catch {
      this.i = at;
      this.fail(`"${said}" needs a comparison`, `${said} is "Name", ${said} contains "Na"`);
    }
    if (c.kind !== 'couple' || (c.object.kind !== 'value' && c.object.kind !== 'list') || c.and)
      this.fail(`"${said}" compares a value`, `${said} is "Name", ${said} contains "Na"`);
    return {
      kind: 'part',
      part,
      ...(attr !== undefined ? { attr } : {}),
      word: c.word,
      ...(c.is ? { is: true as const } : {}),
      object: c.object as Value | ValueList,
      ...(c.not ? { not: true } : {}),
    };
  }

  couple(th: Thing, word: string, not: boolean, depth: number): void {
    const f: Filter = {
      kind: 'couple',
      word,
      object: this.object(word, depth),
      ...(not ? { not: true } : {}),
    };
    if (word === 'between') {
      if (this.lw() !== 'and') this.fail('"between" needs two things joined by "and"');
      this.i++;
      f.and = this.object(word, depth);
    }
    th.filters.push(f);
  }

  /**
   * A how-many word in front of a list of values (held 2026-12-11 10:54): `none of "A" "B"`,
   * `2 of "A" "B" "C"`, `at least 2 of …`. Read only when values follow, so `the count of the Rows`
   * and `none of the Rows` keep their own readings.
   */
  listFront(): { word: string; n?: number } | undefined {
    if (this.lw() === 'none' && this.lw(1) === 'of' && this.isValueTok(2)) {
      this.i += 2;
      return { word: 'no' };
    }
    const cw = (COUNT_WORDS as readonly string[]).find(
      (c) => c !== 'the only' && c.split(' ').every((p, k) => this.lw(k) === p),
    );
    const k = cw ? cw.split(' ').length : 0;
    if (this.peek(k)?.t === 'num' && this.lw(k + 1) === 'of' && this.isValueTok(k + 2)) {
      const n = Number(this.peek(k)!.v);
      this.i += k + 2;
      return { word: cw ?? 'exactly', n };
    }
    return undefined;
  }

  /**
   * `a number`, `a date or a number`: any value of a value type, as the object of a comparison word
   * (Dan, 2026-12-11 22:09: `the Cell contains a number`). Value types are lowercase, so `a Link`
   * (a thing to find) is never read here.
   */
  kindValues(): Value | ValueList | undefined {
    const at = (k: number) =>
      (this.lw(k) === 'a' || this.lw(k) === 'an') && !!this.lw(k + 1) && isValueType(this.lw(k + 1)!);
    if (!at(0)) return undefined;
    const items: Value[] = [];
    let by: 'and' | 'or' | undefined;
    for (;;) {
      items.push({ kind: 'value', text: this.lw(1)!, quote: 'kind' });
      this.i += 2;
      const w = this.lw();
      if ((w === 'or' || w === 'and') && at(1)) {
        if (by && by !== w) this.fail('a list mixes "or" and "and"');
        by = w;
        this.i++;
        continue;
      }
      break;
    }
    return items.length === 1 ? items[0] : { kind: 'list', by: by ?? 'or', items };
  }

  /** A coupling word's object: values, or one or more things joined by and / or. */
  object(word: string, depth: number): Operand {
    if (!this.peek()) this.fail(`"${formFor(word, 'filter')}" has nothing after it`);
    const kinds = this.kindValues();
    if (kinds) return kinds;
    const front = this.listFront();
    const first = this.operand(depth + 1);
    if (front) {
      // The word in front says how many of the items; a single item is a list of one.
      if (first.kind === 'list') return { ...first, how: front };
      if (first.kind === 'value') return { kind: 'list', by: 'or', how: front, items: [first] };
      this.fail(`"${front.word === 'no' ? 'none of' : 'of'}" in front of a list takes values ("A" "B" "C")`);
    }
    if (word === 'between' || first.kind === 'list' || first.kind === 'value') return first;
    const items: Operand[] = [first];
    let by: 'and' | 'or' | undefined;
    for (;;) {
      const w = this.lw();
      if ((w === 'and' || w === 'or') && this.startsThing(1) && !couplingAt(this.wordsAhead(4).slice(1))) {
        if (by && by !== w) this.fail('a list mixes "or" and "and"');
        by = w;
        this.i++;
        items.push(this.operand(depth + 1));
        continue;
      }
      break;
    }
    return items.length === 1 ? first : { kind: 'list', by: by ?? 'and', items };
  }

  claim(): Claim {
    let w = this.lw();
    let not = false;
    if (w === 'exists' || w === 'exist') {
      this.i++;
      return { kind: 'exists' };
    }
    if ((w === 'does' || w === 'do') && this.lw(1) === 'not') {
      not = true;
      this.i += 2;
      w = this.lw();
      if (w === 'exist') {
        this.i++;
        return { kind: 'exists', not: true };
      }
      if (w === 'have' && this.lw(1) === 'a' && this.lw(2) === 'value') {
        this.i += 3;
        return { kind: 'valued', not: true };
      }
      if (w === 'have') {
        this.i++;
        return { kind: 'couple', word: 'with', not: true, object: this.object('with', 0) };
      }
      const cl = couplingAt(this.wordsAhead(4));
      if (!cl) this.fail(`"does not" with no verb after it`);
      this.i += cl.length;
      return this.coupleClaim(cl.word.word, true);
    }
    if (w === 'is' || w === 'are' || w === 'was' || w === 'were') {
      this.i++;
      if (this.lw() === 'not') {
        not = true;
        this.i++;
      }
      const st = this.lw();
      if (st && isState(st)) {
        this.i++;
        return { kind: 'state', state: st, ...(not ? { not: true } : {}) };
      }
      if ((st === 'a' || st === 'an') && this.isTypeAt(1)) {
        this.i++;
        const ws = this.toks.slice(this.i, this.i + 6).flatMap((x) => (x.t === 'word' ? [x.v] : []));
        const ty = this.types(ws)!;
        this.i += ty.length;
        return { kind: 'type', type: ty.name, ...(not ? { not: true } : {}) };
      }
      if ((st === 'a' || st === 'an') && this.lw(1) && isValueType(this.lw(1)!)) {
        // is a number: the owner is of a value type (Dan, 2026-12-11 22:06).
        const ty = this.lw(1)!;
        this.i += 2;
        return { kind: 'type', type: ty, ...(not ? { not: true } : {}) };
      }
      if (st === 'the' || st === 'every' || st === 'no') {
        // is the …: a particular element found on the page; the check is that they are the same one.
        if (st !== 'the') this.fail(`"is ${st}": after "is", "the" names one found element`);
        return { kind: 'same', object: this.operand(1), ...(not ? { not: true } : {}) };
      }
      if (this.isValueTok()) {
        // is with a value: a comparison word of its own, which means what equals means unless a
        // project defines it otherwise (held 2026-12-11 10:06; before, it was read as equals with a hint).
        return {
          kind: 'couple',
          word: 'equal',
          is: true,
          object: this.values(),
          ...(not ? { not: true } : {}),
        };
      }
      const cl = couplingAt(this.wordsAhead(4));
      if (cl) {
        this.i += cl.length;
        return this.coupleClaim(cl.word.word, not);
      }
      this.fail(`"${w}" with no state, type or coupling word after it`);
    }
    if (
      (w === 'has' || w === 'have') &&
      (this.lw(1) === 'a' || this.lw(1) === 'no') &&
      this.lw(2) === 'value'
    ) {
      const none = this.lw(1) === 'no';
      this.i += 3;
      return { kind: 'valued', ...(none ? { not: true } : {}) };
    }
    if (w === 'has' || w === 'have') {
      this.i++;
      if (this.lw() === 'not') {
        not = true;
        this.i++;
      }
      return this.coupleClaim('with', not);
    }
    const cl = couplingAt(this.wordsAhead(4));
    if (cl && cl.role === 'claim') {
      this.i += cl.length;
      return this.coupleClaim(cl.word.word, false);
    }
    if (cl && cl.role === 'filter') {
      this.hint(cl.word.filter, cl.word.claim[0], 'the claim takes the plain verb (batch 19)');
      this.i += cl.length;
      return this.coupleClaim(cl.word.word, false);
    }
    this.fail(`cannot read the claim at "${this.word() ?? ''}"`);
  }

  coupleClaim(word: string, not: boolean): Claim {
    const c: Claim = { kind: 'couple', word, object: this.object(word, 0), ...(not ? { not: true } : {}) };
    if (word === 'between') {
      if (this.lw() !== 'and') this.fail('"between" needs two things joined by "and"');
      this.i++;
      (c as { and?: Operand }).and = this.object(word, 0);
    }
    return c;
  }

  done(): boolean {
    return this.i >= this.toks.length;
  }
}

/** Parse a query (a description, a value, an `of` wrapper) on its own: a set, every piece inside. */
export function parseQuery(src: string, opts: ParseOptions = {}): { query: Operand; hints: Hint[] } {
  const p = new Parser(tokens(src.trim()), src, opts);
  const q = p.operand(0);
  if (!p.done())
    p.fail(
      `cannot read "${p.toks
        .slice(p.i)
        .map((t) => (t.t === 'str' ? `"${t.v}"` : String(t.v)))
        .join(' ')}"`,
    );
  return { query: q, hints: p.hints };
}

/**
 * Parse a check (what follows ensure, verify, if, until): the subject query and its claim. With no
 * claim written, the last state or coupling word at the subject's own level pops out as the claim
 * (batch 24; judgment call 4 of 2026-12-09: never from inside a coupling word's object); with none,
 * the claim is `exists`.
 */
export function parseCheck(src: string, opts: ParseOptions = {}): Check & { hints: Hint[] } {
  const p = new Parser(tokens(src.trim()), src, opts);
  const subject = p.operand(0);
  // Where a word tests, "at least one" is `some`; `any` is the word for actions and loops (held
  // 2026-12-11 15:56, batch 29). A typed `any` here is read as `some`, as a typed `all` is as `every`.
  if (subject.kind === 'thing' && subject.quant === 'any') {
    p.hints.push({
      from: 'any',
      to: 'some',
      why: 'in a check "at least one" is some; any is the word for actions and loops',
    });
    subject.quant = 'some';
  }
  if (!p.done()) {
    const claim = p.claim();
    if (!p.done())
      p.fail(
        `cannot read "${p.toks
          .slice(p.i)
          .map((t) => String(t.v))
          .join(' ')}" after the claim`,
      );
    return { subject, claim, hints: p.hints };
  }
  return { ...popClaim(subject), hints: p.hints };
}

/** The claim slot (batch 24): the last filter of the subject's own level pops out. */
export function popClaim(subject: Operand): Check {
  // A where-filter (locked 2026-12-12) has no claim form: it stays in the subject.
  const tail = subject.kind === 'thing' ? subject.filters[subject.filters.length - 1] : undefined;
  if (subject.kind === 'thing' && subject.filters.length && tail?.kind !== 'part' && tail?.kind !== 'any') {
    const last = subject.filters[subject.filters.length - 1] as Exclude<Filter, { kind: 'any' }>;
    const rest = { ...subject, filters: subject.filters.slice(0, -1) };
    const claim: Claim =
      last.kind === 'state'
        ? { kind: 'state', state: last.state, ...(last.not ? { not: true } : {}) }
        : last.kind === 'type'
          ? { kind: 'type', type: last.type, ...(last.not ? { not: true } : {}) }
          : last.kind === 'valued'
            ? { kind: 'valued', ...(last.not ? { not: true } : {}) }
            : last.kind === 'part'
              ? { ...last }
              : {
                  kind: 'couple',
                  word: last.word,
                  object: last.object,
                  ...(last.and ? { and: last.and } : {}),
                  ...(last.not ? { not: true } : {}),
                };
    return { subject: rest, claim, popped: 'filter' };
  }
  return { subject, claim: { kind: 'exists' }, popped: 'exists' };
}

/** Push a claim back in as the subject's last filter (when another piece is added, batch 24). */
export function pushClaim(c: Check): Operand {
  // exists has no filter form; is the … (same) stays a claim; is a <Type> goes in as its filter.
  if (
    c.subject.kind !== 'thing' ||
    c.claim.kind === 'exists' ||
    c.claim.kind === 'same' ||
    c.claim.kind === 'all' ||
    c.claim.kind === 'any'
  )
    return c.subject;
  const f: Filter =
    c.claim.kind === 'state'
      ? { kind: 'state', state: c.claim.state, ...(c.claim.not ? { not: true } : {}) }
      : c.claim.kind === 'type'
        ? { kind: 'type', type: c.claim.type, ...(c.claim.not ? { not: true } : {}) }
        : c.claim.kind === 'valued'
          ? { kind: 'valued', ...(c.claim.not ? { not: true } : {}) }
          : c.claim.kind === 'part'
            ? { ...c.claim }
            : {
                kind: 'couple',
                word: (c.claim as Extract<Claim, { kind: 'couple' }>).word,
                object: (c.claim as Extract<Claim, { kind: 'couple' }>).object,
                ...((c.claim as Extract<Claim, { kind: 'couple' }>).and
                  ? { and: (c.claim as Extract<Claim, { kind: 'couple' }>).and }
                  : {}),
                ...(c.claim.not ? { not: true } : {}),
              };
  return { ...c.subject, filters: [...c.subject.filters, f] };
}

// ---------- writing back: the form each position calls for (batch 20, 24) ----------

const ORD = (n: number) =>
  `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

function posText(p: Position): string {
  const one = (x: { n: number; fromEnd?: boolean }) =>
    x.fromEnd ? (x.n === 1 ? 'last' : `${ORD(x.n)} from last`) : ORD(x.n);
  return p.to ? `${one(p)} to ${one(p.to)}` : one(p);
}

function valueText(v: Value): string {
  const body =
    v.quote === 'double'
      ? `"${v.text.replace(/(["\\])/g, '\\$1')}"`
      : v.quote === 'template'
        ? `{{${v.text}}}`
        : v.quote === 'slot'
          ? `'${v.text}'`
          : v.quote === 'regex'
            ? `/${v.text}/`
            : v.quote === 'kind'
              ? `${/^[aeiou]/i.test(v.text) ? 'an' : 'a'} ${v.text}`
              : v.text;
  const typed = v.vtype ? `${body} ${v.vtype}` : body;
  return v.modifier ? `${typed} ${v.modifier}` : typed;
}

/** Is the operand several things (the claim agrees with it)? */
export function isPlural(o: Operand): boolean {
  // A value type reading its left side (`Rows count`) is one value (round 2 finding 2).
  if (o.kind === 'thing') {
    // A how-many word sets the number by its own row (quantity.ts): some Rows are, every Row is.
    if (o.quant) return quantityOf(o.quant)?.noun === 'many';
    return o.vtype !== 'count' && (!!o.plural || (o.count !== undefined && o.count.n !== 1));
  }
  if (o.kind === 'list') return o.by === 'and';
  return o.kind === 'it' && o.word === 'them';
}

function typeText(th: Thing): string {
  if (!th.type) return '';
  // In a chain `no` keeps the plural as written (`Row with no Cells checked`, batch 25); a subject's
  // quantifier is written singular by writeCheck.
  // `some` takes the plural (batch 29: with some Cells); every, any and a subject's no the singular.
  const many =
    th.quant === 'no'
      ? !!th.plural
      : th.quant
        ? quantityOf(th.quant)?.noun === 'many'
        : th.count
          ? th.count.n !== 1
          : !!th.plural;
  return many ? pluralOf(th.type).word : th.type;
}

export function writeOperand(o: Operand): string {
  switch (o.kind) {
    case 'value':
      return valueText(o);
    case 'list': {
      const parts = o.items.map(writeOperand);
      // A how-many word in front: the items stand bare after it (none of "A" "B", at least 2 of …).
      if (o.how)
        return `${o.how.word === 'no' ? 'none of' : `${o.how.word === 'exactly' ? '' : `${o.how.word} `}${o.how.n} of`} ${parts.join(' ')}`;
      if (o.items.every((x) => x.kind === 'value'))
        return parts.length > 1
          ? `${parts.slice(0, -1).join(' ')} ${o.by} ${parts[parts.length - 1]}`
          : parts[0];
      return parts.join(` ${o.by} `);
    }
    case 'it':
      return o.word;
    case 'of':
      return `${o.article ? `${o.article} ` : ''}${o.extra ? (o.extra.quote === 'kind' ? o.extra.text : valueText(o.extra)) : ''} ${o.first ? 'match' : 'matches'} in ${writeOperand(o.inside)}`;
    case 'thing': {
      if (o.countAfter) return `(${writeOperand({ ...o, vtype: undefined, countAfter: undefined })}) count`;
      const parts: string[] = [];
      if (o.quant) parts.push(o.quant);
      if (o.nth) parts.push(posText(o.nth));
      if (!o.quant && o.article) parts.push(o.article);
      if (o.position) parts.push(posText(o.position));
      if (o.count) {
        if (o.count.word !== 'exactly') parts.push(o.count.word);
        // the only "Save" Button: the count one is not written.
        if (!(o.count.word === 'the only' && o.count.n === 1))
          parts.push(typeof o.count.n === 'number' ? String(o.count.n) : valueText(o.count.n));
      }
      for (const s of o.states) parts.push(s.not ? `not ${s.state}` : s.state);
      if (o.name) parts.push(valueText(o.name));
      const fp = o.filters.find((f): f is PartFilter => f.kind === 'part' && !!f.front);
      if (fp) parts.push(writeOperand(fp.object));
      if (o.type) parts.push(typeText(o));
      if (o.pick !== undefined) parts.push(`#${o.pick}`);
      if (o.vtype) parts.push(o.vtype);
      if (o.test) parts.push(writeTest(o.test));
      o.filters.forEach((f, k) => {
        if (k && f.kind !== 'state') parts.push('and');
        if (f.kind === 'type') {
          parts.push(
            `that ${o.plural && !o.quant ? 'are' : 'is'} ${f.not ? 'not ' : ''}${/^[aeiou]/i.test(f.type) ? 'an' : 'a'} ${f.type}`,
          );
        } else if (f.kind === 'part') {
          if (!f.front) parts.push(`where ${partText(f)}`);
        } else if (f.kind === 'valued') {
          parts.push(`that ${o.plural && !o.quant ? 'have' : 'has'} ${f.not ? 'no' : 'a'} value`);
        } else if (f.kind === 'state') {
          // After a pick a state reads "that is checked"; elsewhere it is written in front.
          parts.push(`that ${o.plural && !o.quant ? 'are' : 'is'} ${f.not ? 'not ' : ''}${f.state}`);
        } else if (f.kind === 'any') {
          parts.push(
            `(${f.items.map((x) => writeOperand({ kind: 'thing', states: [], filters: [x] }).replace(/^\S*\s*/, '')).join(' or ')})`,
          );
        } else {
          parts.push(`${f.not ? 'not ' : ''}${formFor(f.word, 'filter')} ${writeOperand(f.object)}`);
          if (f.and) parts.push(`and ${writeOperand(f.and)}`);
        }
      });
      return parts.join(' ');
    }
  }
}

/** The parts of a thing that `with the …` names (held 2026-12-11 23:14, 23:27). */
export const PART_WORDS = new Set(['identifier', 'label', 'text', 'value', 'content']);

function partText(f: PartFilter): string {
  const cmp = writeClaim(
    {
      kind: 'couple',
      word: f.word ?? 'equal',
      object: f.object,
      ...(f.is ? { is: true } : {}),
      ...(f.not ? { not: true } : {}),
    },
    false,
  );
  return `the ${f.part}${f.attr !== undefined ? ` "${f.attr.replace(/(["\\])/g, '\\$1')}"` : ''} ${cmp}`;
}

function writeTest(c: Claim): string {
  return c.kind === 'state' ? `${c.not ? 'not ' : ''}${c.state}` : '';
}

/** The claim in its claim form, agreeing with its subject (batch 20, 24). */
export function writeClaim(c: Claim, plural: boolean): string {
  const be = plural ? 'are' : 'is';
  switch (c.kind) {
    case 'exists':
      return c.not ? `${plural ? 'do' : 'does'} not exist` : plural ? 'exist' : 'exists';
    case 'state':
      return `${be} ${c.not ? 'not ' : ''}${c.state}`;
    case 'type':
      return `${be} ${c.not ? 'not ' : ''}${/^[aeiou]/i.test(c.type) ? 'an' : 'a'} ${c.type}`;
    case 'valued':
      return `${plural ? 'have' : 'has'} ${c.not ? 'no' : 'a'} value`;
    case 'part':
      return `where ${partText(c)}`;
    case 'same':
      return `${be} ${c.not ? 'not ' : ''}${writeOperand(c.object)}`;
    case 'all':
    case 'any': {
      const inner = c.items.map((x) => writeClaim(x, plural)).join(c.kind === 'all' ? ' and ' : ' or ');
      return c.not ? `not (${inner})` : `(${inner})`;
    }
    case 'couple': {
      const obj = `${writeOperand(c.object)}${c.and ? ` and ${writeOperand(c.and)}` : ''}`;
      if (c.is) return `${be} ${c.not ? 'not ' : ''}${obj}`;
      if (!c.not) return `${formFor(c.word, 'claim', plural)} ${obj}`;
      const claimForm = formFor(c.word, 'claim', plural);
      if (/^(is|are) /.test(claimForm)) return `${be} not ${claimForm.replace(/^(is|are) /, '')} ${obj}`;
      if (c.word === 'with') return `${plural ? 'do' : 'does'} not have ${obj}`;
      return `${plural ? 'do' : 'does'} not ${formFor(c.word, 'claim', true)} ${obj}`;
    }
  }
}

/** A check written back: the subject, then its claim (exists stays unwritten when it popped). */
export function writeCheck(c: Check): string {
  const plural = isPlural(c.subject);
  // A quantified subject is one member at a time: `no Row is checked` (batch 25; round 2 finding 3).
  const subj = writeOperand(
    c.subject.kind === 'thing' && c.subject.quant === 'no' ? { ...c.subject, plural: false } : c.subject,
  );
  if (c.claim.kind === 'exists' && c.popped === 'exists') return subj;
  return `${subj} ${writeClaim(c.claim, plural)}`;
}

/** Normalise a query as typed: parsed and written back in the locked forms (batch 26). */
export function normaliseQuery(src: string, opts: ParseOptions = {}): { text: string; hints: Hint[] } {
  const { query, hints } = parseQuery(src, opts);
  return { text: writeOperand(query), hints };
}

/** Normalise a check as typed (a claim written stays the claim; none written stays none). */
export function normaliseCheck(src: string, opts: ParseOptions = {}): { text: string; hints: Hint[] } {
  const c = parseCheck(src, opts);
  if (c.popped) return { text: writeOperand(pushClaim(c)), hints: c.hints };
  return { text: writeCheck(c), hints: c.hints };
}

/** Every quantified operand in a query, for the one-quantified-slot rule (batch 28). */
export function quantifiedIn(o: Operand | undefined): Thing[] {
  if (!o) return [];
  if (o.kind === 'thing' && o.quant) return [o];
  return [];
}
