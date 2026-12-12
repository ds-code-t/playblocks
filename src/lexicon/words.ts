// The word list of the step grammar (docs/research/lexicon.md, sections 2 to 6): every query word with
// its kind, its filter form and its claim forms (batch 20: one word, its forms filled in). Every word
// is a definition with a shipped default (AGENTS.md principle 22): a project adds or overrides words
// with defineWord(), checked for clashes with words already there.
import { PbError } from '../registry/index.ts';
import { formOf, verbForms } from './forms.ts';

export type WordKind =
  | 'state'
  | 'coupling'
  | 'quantifier'
  | 'count'
  | 'position'
  | 'value type'
  | 'structure';

export interface CouplingWord {
  /** The word's own name (its base: contain, equal, start with, near). */
  word: string;
  /**
   * verb: has its own claim verb (contains); prep: claims with is (is near); with: claims with has.
   * Decided by the word's kind, never a guess (batch 20).
   */
  kind: 'verb' | 'prep' | 'with';
  /** The filter form inside a set (containing, near, with). */
  filter: string;
  /** Claim forms agreeing with one subject and with several (contains / contain, is near / are near). */
  claim: [string, string];
  /** Which side defines it (the whole, hard rule of 12:08): left, right or none. */
  whole: 'left' | 'right' | 'none';
  /** What its object is: text values, things, or either. */
  takes: 'value' | 'thing' | 'either';
  /**
   * Its forms were guessed by the rules (a word the dictionary does not know) and not given in the
   * definition (batch 20, G169): the save check marks it unsure until the definition stores them.
   */
  unsure?: boolean;
  /** Extra typed forms read as this word (the -s and base forms, older spellings). */
  also?: string[];
}

function verbWord(base: string, takes: CouplingWord['takes'], whole: CouplingWord['whole']): CouplingWord {
  const f = verbForms(base);
  return { word: base, kind: 'verb', filter: f.ing, claim: [f.s, f.base], whole, takes };
}
function prep(word: string, takes: CouplingWord['takes'], whole: CouplingWord['whole']): CouplingWord {
  return { word, kind: 'prep', filter: word, claim: [`is ${word}`, `are ${word}`], whole, takes };
}

const BUILT_IN_COUPLING: CouplingWord[] = [
  verbWord('contain', 'either', 'left'),
  verbWord('equal', 'value', 'none'),
  verbWord('start with', 'value', 'left'),
  verbWord('end with', 'value', 'left'),
  verbWord('overlap', 'thing', 'none'),
  { word: 'with', kind: 'with', filter: 'with', claim: ['has', 'have'], whole: 'left', takes: 'either' },
  prep('in', 'thing', 'right'),
  prep('of', 'thing', 'right'),
  prep('near', 'thing', 'none'),
  prep('before', 'thing', 'none'),
  prep('after', 'thing', 'none'),
  prep('between', 'thing', 'none'),
  prep('above', 'thing', 'none'),
  prep('below', 'thing', 'none'),
  prep('left of', 'thing', 'none'),
  prep('right of', 'thing', 'none'),
  prep('greater than', 'value', 'none'),
  prep('less than', 'value', 'none'),
  // is at least / is at most (2026-12-12: the older reader's comparison words, kept as the lexicon's).
  prep('at least', 'value', 'none'),
  prep('at most', 'value', 'none'),
];

/** States: one-parameter filters (section 2), `empty` and `blank` for values too (batch 24). */
const BUILT_IN_STATES = [
  'visible',
  'displayed',
  'invisible',
  'hidden',
  'checked',
  'unchecked',
  'selected',
  'enabled',
  'disabled',
  'expanded',
  'collapsed',
  'required',
  'focused',
  'editable',
  'read-only',
  'empty',
  'blank',
  'red',
  'green',
  'blue',
  // open/closed and gone dropped (held 2026-12-12): open/close are verbs whose outcomes are
  // visible/hidden; minimized/maximized are states (held 02:27).
  'minimized',
  'maximized',
];

/**
 * The how-many words that wrap what they count (batch 25; `some` where a word tests, held 2026-12-11
 * 15:56 with batch 29). Their meaning is one row each in quantity.ts.
 */
export const QUANTIFIERS = ['every', 'some', 'any', 'no'] as const;
export type Quantifier = (typeof QUANTIFIERS)[number];

/**
 * The count words before a number (batch 18): exactly is the default, never written. `the only`
 * (held 2026-12-11 16:14) says there are exactly that many; with no number it is one.
 */
export const COUNT_WORDS = ['exactly', 'more than', 'fewer than', 'at least', 'at most', 'the only'] as const;
export type CountWord = (typeof COUNT_WORDS)[number];

/**
 * The units of a duration, in milliseconds (held 2026-12-11 09:30): a unit that says how a value is
 * written is a variant of its type, so `2 hours` is a duration written in hours. One row per unit;
 * the singular is read too (1 hour).
 */
export const DURATION_UNITS: Readonly<Record<string, number>> = {
  milliseconds: 1,
  seconds: 1000,
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
};
/** The unit a word names (hours, hour, hrs, h …), or undefined. */
export function durationUnit(word: string): number | undefined {
  const w = word.toLowerCase();
  if (w in DURATION_UNITS) return DURATION_UNITS[w];
  if (`${w}s` in DURATION_UNITS) return DURATION_UNITS[`${w}s`];
  return (
    {
      ms: 1,
      s: 1000,
      sec: 1000,
      secs: 1000,
      m: 60_000,
      min: 60_000,
      mins: 60_000,
      h: 3_600_000,
      hr: 3_600_000,
      hrs: 3_600_000,
      d: 86_400_000,
    } as Record<string, number>
  )[w];
}

/** Value types (lowercase, section 4; batch 18 adds value and label; batch 21 key; batch 28 times). */
const BUILT_IN_VALUE_TYPES = [
  'number',
  'integer',
  'float',
  'count',
  'color',
  'date',
  'duration',
  // the units of a duration are its variants (2 hours, 1 hour)
  ...Object.keys(DURATION_UNITS).flatMap((u) => [u, u.slice(0, -1)]),
  'regex',
  'text',
  'content',
  'name',
  'attribute',
  'value',
  'label',
  'key',
  'times',
  'matches',
  // Value types with a pattern and a check (held 2026-12-12 02:51 to 02:56; valuetypes.ts).
  'time',
  'email',
  'url',
  'phone',
  'zip-code',
  'address',
  'loose-address',
  'uuid',
  // The tagged literals as value types (batch 16, G165): the data builder's; listed so the grammar
  // reads them and never flags them as unknown.
  'raw',
  'mask',
];

/** Structure and position words. */
export const STRUCTURE_WORDS = ['that', 'and', 'or', 'not', 'with', 'as'];
export const POSITION_WORDS = ['first', 'last', 'from last', 'to'];

const coupling = new Map<string, CouplingWord>();
const states = new Set<string>();
const valueTypes = new Set<string>();
/** Every typed form -> its coupling word (containing, contains, contain -> contain). */
const formIndex = new Map<string, { word: CouplingWord; role: 'filter' | 'claim' }>();

function indexWord(w: CouplingWord): void {
  formIndex.set(w.filter, { word: w, role: 'filter' });
  for (const c of w.claim) formIndex.set(c, { word: w, role: 'claim' });
  for (const a of w.also ?? []) formIndex.set(a, { word: w, role: 'filter' });
  if (w.kind === 'verb') {
    // "is containing" and "that contains" are typed forms of the same word (normalised).
    formIndex.set(`is ${w.filter}`, { word: w, role: 'claim' });
    formIndex.set(`are ${w.filter}`, { word: w, role: 'claim' });
  }
}

function reset(): void {
  coupling.clear();
  states.clear();
  valueTypes.clear();
  formIndex.clear();
  for (const w of BUILT_IN_COUPLING) {
    coupling.set(w.word, w);
    indexWord(w);
  }
  for (const s of BUILT_IN_STATES) states.add(s);
  for (const v of BUILT_IN_VALUE_TYPES) valueTypes.add(v);
}
reset();

/** Forget the project's own words (tests). */
export function resetWords(): void {
  reset();
  defined.length = 0;
}

/** The project's own word definitions, as given (for the Workbench's word list in the browser). */
const defined: Parameters<typeof defineWord>[0][] = [];

/**
 * The project's own words as their definitions plus what was worked out (G169; round 2 finding 6):
 * the Workbench hands these to the lexicon in the browser with defineWord, so typed text, the spell
 * check and autocomplete know them too.
 */
export function projectWords(): {
  def: Parameters<typeof defineWord>[0];
  filter?: string;
  claim?: string[];
  unsure?: boolean;
}[] {
  return defined.map((def) => {
    const cw =
      def.kind === 'coupling'
        ? (coupling.get(formOf(def.word.trim()).base) ??
          [...coupling.values()].find((c) => c.word === def.word.trim()))
        : undefined;
    return {
      def,
      ...(cw ? { filter: cw.filter, claim: [...cw.claim], ...(cw.unsure ? { unsure: true } : {}) } : {}),
    };
  });
}

export function couplingWords(): CouplingWord[] {
  return [...coupling.values()];
}
export function stateWords(): string[] {
  return [...states];
}
export function valueTypeWords(): string[] {
  return [...valueTypes];
}
export const isState = (w: string): boolean => states.has(w.toLowerCase());
export const isValueType = (w: string): boolean => valueTypes.has(w);
export const isQuantifier = (w: string): w is Quantifier => (QUANTIFIERS as readonly string[]).includes(w);

/** A typed coupling form (one or more words, lowercase): its word and whether it is the filter or claim form. */
export function couplingForm(typed: string): { word: CouplingWord; role: 'filter' | 'claim' } | undefined {
  return formIndex.get(typed.toLowerCase().replace(/\s+/g, ' '));
}

/** The longest coupling form at the start of the words given (they are lowercase). */
export function couplingAt(
  words: string[],
): { word: CouplingWord; role: 'filter' | 'claim'; length: number } | undefined {
  for (let n = Math.min(3, words.length); n >= 1; n--) {
    const f = formIndex.get(words.slice(0, n).join(' '));
    if (f) return { ...f, length: n };
  }
  return undefined;
}

/** The form a coupling word takes in a position: inside a set, or as the claim of one or several. */
export function formFor(word: string, role: 'filter' | 'claim', plural = false): string {
  const w = coupling.get(word);
  if (!w) {
    if (states.has(word)) return role === 'filter' ? word : `${plural ? 'are' : 'is'} ${word}`;
    throw new PbError('E_INPUT', `"${word}" is not a known word`);
  }
  return role === 'filter' ? w.filter : w.claim[plural ? 1 : 0];
}

/** Every word the grammar knows, for autocomplete and spell check. */
export function knownWords(): string[] {
  return [
    ...formIndex.keys(),
    ...states,
    ...valueTypes,
    ...QUANTIFIERS,
    ...COUNT_WORDS,
    ...STRUCTURE_WORDS,
    ...POSITION_WORDS,
  ];
}

/**
 * A project's own word (batch 20: defined once, its forms filled in, checked for clashes). A
 * coupling word gives its base (`overlap`) or any form; a state or value type its name. A clash
 * with a word already there is an error unless `override` says it is meant.
 */
export function defineWord(
  def:
    | { kind: 'state'; word: string; override?: boolean }
    | { kind: 'value type'; word: string; override?: boolean }
    | {
        kind: 'coupling';
        word: string;
        /** Forms worked out once and stored in the definition (G169): they are used as given. */
        forms?: { s?: string; ing?: string };
        verb?: boolean;
        takes?: CouplingWord['takes'];
        whole?: CouplingWord['whole'];
        override?: boolean;
      },
): CouplingWord | string {
  const w = def.word.trim();
  if (def.kind === 'value type' && !/^[a-z][a-z0-9-]*$/.test(w))
    throw new PbError('E_INPUT', `a value type is all lowercase: "${w}"`, {
      possibleCause: 'this may be because case says the kind of word: Label is the element, label its text',
    });
  const clash = (form: string) =>
    !def.override && (formIndex.has(form) || states.has(form) || valueTypes.has(form) || isQuantifier(form));
  if (def.kind === 'state' || def.kind === 'value type') {
    if (clash(w)) throw new PbError('E_INPUT', `"${w}" is already a word of the grammar`);
    (def.kind === 'state' ? states : valueTypes).add(w);
    defined.push(def);
    return w;
  }
  const f = def.verb === false ? undefined : verbForms(formOf(w).base);
  let cw: CouplingWord =
    def.verb === false
      ? prep(w, def.takes ?? 'thing', def.whole ?? 'none')
      : { ...verbWord(f!.base, def.takes ?? 'thing', def.whole ?? 'none') };
  // Stored forms win over the rules; forms left to the rules for an unknown word are unsure (G169).
  if (f && def.forms) {
    const ing = def.forms.ing ?? cw.filter;
    const s = def.forms.s ?? cw.claim[0];
    cw = { ...cw, filter: ing, claim: [s, cw.claim[1]] };
  } else if (f?.unsure) cw = { ...cw, unsure: true };
  for (const form of [cw.filter, ...cw.claim]) {
    if (clash(form))
      throw new PbError('E_INPUT', `"${form}" (a form of "${w}") is already a word of the grammar`);
  }
  coupling.set(cw.word, cw);
  indexWord(cw);
  defined.push(def);
  return cw;
}

/** The project's words whose forms are guesses not yet stored in their definitions (G169). */
export function unsureWords(): CouplingWord[] {
  return [...coupling.values()].filter((c) => c.unsure);
}
