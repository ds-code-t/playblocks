// How a comparing adverb sees text, and the one way text is matched with it: checks of values,
// page elements, desktop labels and dropdown options all ask here. The adverb in force decides
// (the default, `tidily`, when none is written); each shipped adverb says how it sees text on
// its definition (`sees`, src/lexicon/definitions.ts):
//   tidily            whitespace tidied, case kept
//   numerically       as tidily; two values the same are the same number
//   loosely           whitespace tidied, any case
//   precisely         the text exactly as written
//   literally         the text exactly as written
//   alphanumerically  letters and digits only, any case
//   alphabetically    as tidily, and ordered by its letters
// Whitespace tidied: every run of spaces, tabs, line breaks and unusual spaces becomes one plain
// space, the ends are trimmed, and a soft hyphen is left out. The line-break rule: when the expected text has a line break,
// line breaks are real and must line up (the spaces around them are still tidied); when it has
// none, line breaks count as spaces, so text that wraps differently at another screen size still
// matches. The two Unicode forms of a letter (é) are one, except when the text is taken as written.
//
// A project's own adverb whose meaning is only code (`meaning: { compare: (have, want) => … }`) sees
// text tidied and compares it by that code; it says no way of seeing text, so it cannot name an
// element on a page that is found by a pattern.
import { lettersIn, PbError } from '../registry/index.ts';
import { textOf } from './reading.ts';
import { DEFAULT_MODIFIER, definitionOf, type Modifier, type Sees, type UseContext } from './definitions.ts';

/** Where a word may break at a line's end: nobody reads it. */
const BREAK = /\u00ad/g;
const ODD_SPACE = /[\u00a0\u1680\u2000-\u200b\u202f\u205f\u3000\ufeff]/g;

/** What each word that compares text does with two texts, by its key in the grammar. */
export const TEXT_WORDS: Readonly<Record<string, (have: string, want: string) => boolean>> = {
  equals: (a, b) => a === b,
  contains: (a, b) => a.includes(b),
  with: (a, b) => a.includes(b),
  'starts with': (a, b) => a.startsWith(b),
  'ends with': (a, b) => a.endsWith(b),
};

export const hasLineBreak = (s: string): boolean => /\S[ \t\u00a0]*(?:\r\n?|\n)[\s\S]*\S/.test(s);

/** The comparing adverb's definition in force (the default when none is written). */
export function adverbDef(adverb?: string, at?: UseContext): Modifier {
  const name = adverb ?? DEFAULT_MODIFIER;
  const m = definitionOf('modifier', name, at);
  if (!m)
    throw new PbError('E_INPUT', `no comparison modifier "${name}"`, {
      possibleCause:
        'this may be because the adverb is not defined in the profiles in force (loosely, precisely and literally are shipped)',
    });
  return m.def;
}

/**
 * Text as an adverb sees it. `lines`: keep line breaks (the expected text has one); a run of line
 * breaks is one break, and the spaces around each are tidied. An adverb that says no way of seeing
 * text sees it tidied.
 */
export function seeText(v: unknown, adverb?: string, lines = false, at?: UseContext): string {
  return seen(v, adverbDef(adverb, at).sees ?? {}, lines);
}

function seen(v: unknown, sees: Sees, lines: boolean): string {
  const t = textOf(v);
  if (sees.spacing === 'raw') return t;
  const u = t.normalize('NFC');
  if (sees.only === 'letters') return u.replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
  const n = lines
    ? u
        .replace(/\r\n?/g, '\n')
        .split(/\n+/)
        .map((l) => l.replace(BREAK, '').replace(ODD_SPACE, ' ').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n')
    : u.replace(BREAK, '').replace(ODD_SPACE, ' ').replace(/\s+/g, ' ').trim();
  return sees.case === 'any' ? n.toLowerCase() : n;
}

const textWord = (word: string) => {
  const by = TEXT_WORDS[word === 'is' ? 'equals' : word];
  if (!by) throw new PbError('E_INPUT', `"${word}" does not compare text`);
  return by;
};

/**
 * Whether `actual` meets `expected` by a word that compares text (`equals`, `contains`, `starts
 * with`, `ends with`; `is` means `equals`), seen by an adverb; line breaks follow the expected text.
 */
export function textMatches(actual: unknown, expected: unknown, adverb?: string, word = 'equals'): boolean {
  const m = adverbDef(adverb);
  const lines = typeof expected === 'string' && hasLineBreak(expected);
  const by = textWord(word);
  const a = seen(actual, m.sees ?? {}, lines);
  const e = seen(expected, m.sees ?? {}, lines);
  return m.sees ? by(a, e) : m(a, e, word, by);
}

/** How many letters a name may have that a pattern is made of: an engine stops at a longer one. */
const LONGEST_NAME = 10_000;

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A pattern for a name as a browser reports it (accessible names and visible text, whose spaces
 * the browser has already collapsed), for a page finder that matches by pattern, by a word that
 * compares text and an adverb.
 */
export function namePattern(expected: string, adverb?: string, word = 'equals'): RegExp {
  const sees = adverbDef(adverb).sees;
  if (!sees)
    throw new PbError(
      'E_INPUT',
      `"${adverb}" compares by its own definition, which says no way of seeing text, so it cannot name an element on the page`,
      {
        possibleCause:
          'this may be because the adverb is a function only; give its definition `sees` to name elements with it',
      },
    );
  if (expected.length > LONGEST_NAME)
    throw new PbError(
      'E_INPUT',
      `nothing is found by a name of ${lettersIn(expected)} letters: ${LONGEST_NAME} is the most`,
      {
        possibleCause:
          'this may be because the name is a whole text; a thing is found by some words of it too (the Row containing "…")',
      },
    );
  textWord(word);
  const how = word === 'is' ? 'equals' : word;
  let body: string;
  let flags = sees.case === 'any' ? 'iu' : 'u';
  if (sees.only === 'letters') {
    const letters = [...seen(expected, sees, false)].map(escRe);
    body = letters.join('[^\\p{L}\\p{N}]*');
    flags = 'iu';
    const edge = '[^\\p{L}\\p{N}]*';
    if (how === 'equals') return new RegExp(`^${edge}${body}${edge}$`, flags);
    if (how === 'starts with') return new RegExp(`^${edge}${body}`, flags);
    if (how === 'ends with') return new RegExp(`${body}${edge}$`, flags);
    return new RegExp(body, flags);
  }
  if (sees.spacing === 'raw') {
    body = escRe(expected);
    if (how === 'equals') return new RegExp(`^${body}$`, flags);
  } else {
    // Any whitespace in the expected text matches any run of whitespace on the page.
    body = escRe(seen(expected, {}, false)).replace(/ /g, '\\s+');
  }
  if (how === 'starts with') return new RegExp(`^\\s*${body}`, flags);
  if (how === 'ends with') return new RegExp(`${body}\\s*$`, flags);
  if (how === 'equals') return new RegExp(`^\\s*${body}\\s*$`, flags);
  return new RegExp(body, flags);
}
