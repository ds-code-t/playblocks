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

/**
 * The beginning of a text that is looked for again as it stands (an element's name, a kept page's words),
 * so that nothing may stand in it in place of a secret: cut between two words, and whole where it holds
 * a secret, which is masked where the text is told.
 */
export const keptShort = (text: string, most: number): string =>
  text.length > most && masked(text) === text ? betweenWords(text, most, 2000) : text;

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

/** The longest first word a message says whole: an address is, a picture written as text is not. */
const LONGEST_WORD = 300;

/** A text as a message says it: its secrets masked, and at most about `most` letters of it, `…` after what is cut. */
export function toldShort(text: string, most: number): string {
  const all = masked(text);
  return all.length <= most ? all : cutShort(all, most, Math.max(most, LONGEST_WORD));
}

/** A value as a message says it: a text in quotes, anything else as JSON, told short. */
export function valueShort(value: unknown, most = 80): string {
  if (typeof value === 'string') return JSON.stringify(toldShort(value, most));
  const json = JSON.stringify(value) ?? String(value);
  // What is cut is written with a space between its parts, to be cut there.
  return json.length <= most || typeof value !== 'object'
    ? toldShort(json, most)
    : toldShort(JSON.stringify(value, null, 1).replace(/\n\s*/g, ' '), most);
}

/** How many letters of a value the failure of a check says. */
const VALUE_LETTERS = 500;

/** A value as the failure of a check says it: told short, and how long one that is cut is. */
export function valueSaid(value: unknown): string {
  const said = valueShort(value, VALUE_LETTERS);
  if (typeof value === 'string') {
    const { length } = masked(value);
    return length > VALUE_LETTERS ? `${said} (${length} letters)` : said;
  }
  return Array.isArray(value) && !said.endsWith(']') ? `${said} (${value.length} items)` : said;
}

/** Where two values part of which the same is said, being cut; empty where what is said tells them apart. */
export function partSaid(a: unknown, b: unknown): string {
  const [x, y] = [a, b].map((v) => masked(typeof v === 'string' ? v : (JSON.stringify(v) ?? '')));
  if (x === y || valueShort(a, VALUE_LETTERS) !== valueShort(b, VALUE_LETTERS)) return '';
  let at = 0;
  while (x[at] === y[at]) at++;
  return ` (they differ from letter ${at + 1} on)`;
}
