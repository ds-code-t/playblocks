// One set of match modes for every kind of text matching:
// checks of values, page elements, desktop labels, dropdown options. The quote decides the mode:
//   "x"  normal: whitespace normalized, case kept
//   'x'  ignore case: whitespace normalized, any case
//   `x`  exact: the text exactly as written
//   ~x~  letters and digits only (alphanumerically): everything else ignored, any case
// Whitespace normalized: every run of spaces, tabs, line breaks and unusual spaces becomes one plain
// space, and the ends are trimmed. The line-break rule: when the expected text has a line break,
// line breaks are real and must line up (the spaces around them are still tidied); when it has
// none, line breaks count as spaces, so text that wraps differently at another screen size still
// matches. The two Unicode forms of a letter (é) are one, except in exact mode.

export type MatchMode = 'normal' | 'ignore-case' | 'exact' | 'letters';

/** The mode a quote character stands for. */
export function modeOfQuote(q: string): MatchMode {
  return q === "'" ? 'ignore-case' : q === '`' ? 'exact' : q === '~' ? 'letters' : 'normal';
}

/** The quotes a mode is written with. */
export function quotesOf(mode: MatchMode | undefined): [string, string] {
  return mode === 'ignore-case'
    ? ["'", "'"]
    : mode === 'exact'
      ? ['`', '`']
      : mode === 'letters'
        ? ['~', '~']
        : ['"', '"'];
}

const ODD_SPACE = /[   -​  　﻿]/g;

export const hasLineBreak = (s: string): boolean => /\S[ \t ]*(?:\r\n?|\n)[\s\S]*\S/.test(s);

/**
 * Text as a mode sees it. `lines`: keep line breaks (the expected text has one); a run of line
 * breaks is one break, and the spaces around each are tidied.
 */
export function normalizeText(v: unknown, mode: MatchMode = 'normal', lines = false): string {
  const t = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (mode === 'exact') return t;
  const u = t.normalize('NFC');
  if (mode === 'letters') return u.replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
  const n = lines
    ? u
        .replace(/\r\n?/g, '\n')
        .split(/\n+/)
        .map((l) => l.replace(ODD_SPACE, ' ').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n')
    : u.replace(ODD_SPACE, ' ').replace(/\s+/g, ' ').trim();
  return mode === 'ignore-case' ? n.toLowerCase() : n;
}

export type MatchHow = 'is' | 'contains' | 'starts' | 'ends';

/** Whether `actual` matches `expected` in a mode; line breaks follow the expected text. */
export function textMatches(
  actual: unknown,
  expected: unknown,
  mode: MatchMode = 'normal',
  how: MatchHow = 'is',
): boolean {
  const lines = typeof expected === 'string' && hasLineBreak(expected);
  const a = normalizeText(actual, mode, lines);
  const e = normalizeText(expected, mode, lines);
  if (how === 'contains') return a.includes(e);
  if (how === 'starts') return a.startsWith(e);
  if (how === 'ends') return a.endsWith(e);
  return a === e;
}

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A pattern for a name as a browser reports it (accessible names and visible text, whose spaces
 * the browser has already collapsed), for Playwright's getByRole / getByText.
 */
export function namePattern(expected: string, mode: MatchMode = 'normal', how: MatchHow = 'is'): RegExp {
  let body: string;
  let flags = mode === 'ignore-case' ? 'iu' : 'u';
  if (mode === 'letters') {
    const letters = [...normalizeText(expected, 'letters')].map(escRe);
    body = letters.join('[^\\p{L}\\p{N}]*');
    flags = 'iu';
    const edge = '[^\\p{L}\\p{N}]*';
    if (how === 'is') return new RegExp(`^${edge}${body}${edge}$`, flags);
    if (how === 'starts') return new RegExp(`^${edge}${body}`, flags);
    if (how === 'ends') return new RegExp(`${body}${edge}$`, flags);
    return new RegExp(body, flags);
  }
  if (mode === 'exact') {
    body = escRe(expected);
    if (how === 'is') return new RegExp(`^${body}$`, flags);
  } else {
    // Any whitespace in the expected text matches any run of whitespace on the page.
    body = escRe(normalizeText(expected, 'normal')).replace(/ /g, '\\s+');
  }
  if (how === 'starts') return new RegExp(`^\\s*${body}`, flags);
  if (how === 'ends') return new RegExp(`${body}\\s*$`, flags);
  if (how === 'contains') return new RegExp(body, flags);
  return new RegExp(`^\\s*${body}\\s*$`, flags);
}
