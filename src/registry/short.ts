// A text read from an app, told short: in a message, a line of a log, a record. A mask finds a secret only
// where it stands whole, so the text is masked first and cut after, and it is cut between two words, so
// that a secret which only a later line says is one stands whole or not at all, and is masked by then.

let mask = (text: string): string => text;
/** The template module hands in its masking, which the modules it is built on cannot import. */
export function useTextMask(fn: (text: string) => string): void {
  mask = fn;
}
/** A text with every secret known by now masked. */
export const masked = (text: string): string => mask(text);

/**
 * The beginning of a text, at most `n` letters of it, cut between two words and never inside one. In
 * data written without spaces a word ends at a quote, a bracket, a comma, a semicolon or `=` too. A
 * first word that is longer itself (a token, a long address) stands whole up to `longest` letters, and
 * is told as `…` past it. Some languages write no spaces: there it is cut anywhere, but in no word of
 * plain letters. It runs in a page too: it uses nothing outside its body.
 */
export const betweenWords = (text: string, n: number, longest = n): string => {
  const all = text.trim();
  if (all.length <= n) return all;
  const start = all.slice(0, n + 1);
  const space = start.search(/\s+\S*$/);
  const sign = start.search(/[\s"'`<>()[\]{},;=][^\s"'`<>()[\]{},;=]*$/) + 1;
  // A space far in front of a long word that holds signs would leave most of what may be told out.
  const end = space * 2 >= n ? space : Math.min(sign, n);
  if (end > 0) return start.slice(0, end).trimEnd();
  if (/^[!-~]+$/.test(start)) {
    const word = /^\S*/.exec(all.slice(0, longest + 1))![0];
    return word.length > longest ? '…' : word;
  }
  const head = start.slice(0, n).replace(/[\ud800-\udbff]$/, '');
  return /[!-~]$/.test(head) && /^[!-~]/.test(start.slice(n)) ? head.replace(/[!-~]+$/, '') : head;
};

/** The most letters of a first word that is kept whole of a page: a longer one is `…`. */
export const LONGEST_KEPT = 2000;

/**
 * The beginning of a text that is looked for again as it stands (an element's name, a kept page's words),
 * so that nothing may stand in it in place of a secret: cut between two words, and whole where it holds
 * a secret, which is masked where the text is told.
 */
export const keptShort = (text: string, most: number): string =>
  text.length > most && masked(text) === text ? betweenWords(text, most, LONGEST_KEPT) : text;

/**
 * How a text cut by `betweenWords` says that it goes on: `…` after it, by which a mask knows that a secret
 * may begin in front of it. It is handed the cut, since both run in a page too.
 */
export const cutBy =
  (cut: (text: string, n: number, longest?: number) => string) =>
  (text: string, n: number, longest = n): string => {
    const said = cut(text, n, longest);
    return said === text.trim() || said.endsWith('…') ? said : `${said}…`;
  };
const cutShort = cutBy(betweenWords);

/** How many letters of a long value a page's markup keeps, in the page and out of it (`keptBegun`). */
export const KEPT_LETTERS = 500;
/** What a page's markup keeps of a long value: `keptShort`, with `…` where it goes on. */
export const keptBegun = (text: string): string =>
  text.length > KEPT_LETTERS && masked(text) === text ? cutShort(text, KEPT_LETTERS, LONGEST_KEPT) : text;

/** The longest first word a message says whole: an address is, a picture written as text is not. */
const LONGEST_WORD = 300;

/** A text from its end to its start, a sign that is written as two kept whole. */
const turned = (text: string): string => [...text].reverse().join('');

/**
 * A text as a message says it: its secrets masked, and at most about `most` letters of it, `…` after what is
 * cut. `end`: how it ends, `…` in front.
 */
export function toldShort(text: string, most: number, end = false): string {
  const all = masked(text);
  if (all.length <= most) return all;
  const longest = Math.max(most, LONGEST_WORD);
  if (!end) return cutShort(all, most, longest);
  const said = turned(betweenWords(turned(all.trimEnd().slice(-longest - 2)), most, longest));
  return said === all.trim() || said === '…' ? said : `…${said}`;
}

/** What JSON writes of a value: one kept with its kind (an amount, a date) is the text it is written as. */
const asWritten = (v: unknown): unknown =>
  v instanceof Object && 'toJSON' in v ? (v as { toJSON(): unknown }).toJSON() : v;

/** A value as a message says it: a text in quotes, anything else as JSON, told short; `end`: how a text ends. */
export function valueShort(given: unknown, most = 80, end = false): string {
  const value = asWritten(given);
  if (typeof value === 'string') return JSON.stringify(toldShort(value, most, end));
  const json = JSON.stringify(value) ?? String(value);
  // What is cut is written with a space between its parts, to be cut there.
  return json.length <= most || typeof value !== 'object'
    ? toldShort(json, most)
    : toldShort(JSON.stringify(value, null, 1).replace(/\n\s*/g, ' '), most);
}

/** How many letters a text has, as `is longer than` counts them: a sign that is written as two is one. */
export function lettersIn(text: string): number {
  let n = text.length;
  for (let i = 1; i < text.length; i++)
    if ((text.charCodeAt(i) & 0xfc00) === 0xdc00 && (text.charCodeAt(i - 1) & 0xfc00) === 0xd800) n--;
  return n;
}

/** How many letters of a value the failure of a check says. */
const VALUE_LETTERS = 500;

/**
 * A value as the failure of a check says it: told short, and how long one that is cut is (the letters of a
 * text, the items of a list, the keys of a map). `end`: how a text ends, where that was asked.
 */
export function valueSaid(given: unknown, end = false): string {
  const value = asWritten(given);
  const said = valueShort(value, VALUE_LETTERS, end);
  const long = (n: number, what: string) => `${said} (${n} ${what}${n === 1 ? '' : 's'})`;
  if (typeof value === 'string') {
    const all = masked(value);
    return all.length > VALUE_LETTERS ? long(lettersIn(all), 'letter') : said;
  }
  if (!said.endsWith('…')) return said;
  return Array.isArray(value) ? long(value.length, 'item') : long(Object.keys(value as object).length, 'key');
}

/** A value as a reply says it: a text as it stands, anything else as JSON, and a long one as `valueSaid` has it. */
export function valueReplied(given: unknown): string {
  const value = asWritten(given);
  const all = typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
  return all.length > VALUE_LETTERS ? valueSaid(value) : all;
}

/** How far into a text whose secrets are masked the failure of a check says it; past its end where it is said whole. */
export function saidTo(text: string): number {
  const said = toldShort(text, VALUE_LETTERS);
  const before = text.length - text.trimStart().length;
  return said === text || said === text.trim() ? text.length + 1 : before + said.length - 1;
}
