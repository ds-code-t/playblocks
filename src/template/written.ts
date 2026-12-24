// How the files of a run write a letter of a value, and how a text is read back as it was before one of
// them wrote it. JSON writes a quote as `\"`, markup an `&` as `&amp;`, an address a space as `%20` or, a
// form's, as `+`; and one stands in another (JSON in an attribute: `\&quot;`, in an address: `%5C%22`).
// The test's own mask knows its values and looks for each letter in every writing (`letter`). The reporter
// knows only their hashes, so it reads the text back (`readings`) and looks for them there.

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** What markup calls a letter; it writes any other by its number. */
const NAMES: Record<string, string> = {
  '&': 'amp',
  '<': 'lt',
  '>': 'gt',
  '"': 'quot',
  "'": 'apos',
  '\u00a0': 'nbsp',
  '\u00ad': 'shy',
  '\u200b': 'ZeroWidthSpace',
  '\u200c': 'zwnj',
  '\u200d': 'zwj',
  '\u2060': 'NoBreak',
};
const NAMED = new Map(Object.entries(NAMES).map(([c, name]) => [name, c]));

/** A number in hex as a pattern, whatever its case. */
const hex = (n: number, digits: number) =>
  n
    .toString(16)
    .padStart(digits, '0')
    .replace(/[a-f]/g, (c) => `[${c}${c.toUpperCase()}]`);

/** A sign as it is, and as an address writes it, an address in another too. */
const sign = (c: string) => `(?:\\${c}|%(?:25)*${hex(c.charCodeAt(0), 2)})`;
/** The backslash of a text in quotes. */
const SLASH = sign('\\');
const [HASH, END] = [sign('#'), sign(';')];
/** What markup puts in front of a letter's name, markup in markup too. */
const AMP = `${sign('&')}(?:(?:amp|${HASH}(?:38|[xX]26))${END})*`;
/** A letter as markup writes it: by one of its names, or by its number. */
const entity = (names: string, numbers: string) =>
  `${AMP}(?:${names && `${names}|`}${HASH}(?:${numbers}))${END}`;

/** The letters past ASCII of the alphabet that a form of an old page writes an address in, each by its byte. */
const OLD_LETTERS = new TextDecoder('windows-1252').decode(
  Uint8Array.from({ length: 128 }, (_, i) => 128 + i),
);
/** The byte such an address has for a letter, 128 and more; less for one it has none for. */
const oldByte = (c: string): number => 128 + (c < '\u0080' ? -1 : OLD_LETTERS.indexOf(c));

/** What markup, JSON and an address write for any of these letters, and each as it is. */
function written(letters: string[]): string {
  const code = (c: string) => c.codePointAt(0)!;
  const units = letters.map((c) => Array.from({ length: c.length }, (_, i) => hex(c.charCodeAt(i), 4)));
  const old = letters.map(oldByte).filter((byte) => byte >= 128);
  return [
    entity(
      letters.flatMap((c) => NAMES[c] ?? []).join('|'),
      letters.map((c) => `0*${code(c)}|[xX]0*${hex(code(c), 1)}`).join('|'),
    ),
    `${SLASH}{1,2}u(?:${units.map((of) => of.join(`${SLASH}{1,2}u`)).join('|')})`,
    ...letters.map((c) => [...Buffer.from(c, 'utf8')].map((b) => `%(?:25)*${hex(b, 2)}`).join('')),
    ...old.map((byte) => `%(?:25)*${hex(byte, 2)}`),
    ...letters.map(escapeRe),
  ].join('|');
}

/**
 * One letter as a pattern: as it is, and as JSON, a text in quotes, a pattern, markup, YAML and an address
 * write it, one in another too: three texts deep in quotes a `\` is eight, and up to so many stand in front
 * of any sign. In the path of an address a `\` is a `/`.
 */
export function letter(c: string): string {
  if (/[\w-]/.test(c)) return c;
  const ways = written([c]);
  if (c === '\\') return `(?:${SLASH}{8}|${SLASH}{4}|${SLASH}{2}|${SLASH}|/|${ways})`;
  if (/[\p{L}\p{N}]/u.test(c)) return `(?:${ways})`;
  return `(?:${c === "'" ? "''|" : ''}${SLASH}{0,8}(?:${ways}))`;
}

/**
 * White space of any kind, as it is and as each file writes it, the signs Playwright writes for a line
 * break and a tab, and how a line begins where two texts are compared (`-`; the `+` is a form's too). A mark
 * nobody sees that the engine calls white (`\ufeff`) is no white space: it would be both.
 */
export const WHITE = `(?:\\n-(?=\\s)|[^\\S\\ufeff]|[\\u21b5\\u21c6]|\\+|${SLASH}{1,4}[nrtfv]|%(?:25)*(?:20|2[bB]|0[9aAdD]|[cC]2%(?:25)*[aA]0)|${entity('nbsp', '32|160|9|10|13|[xX](?:20|[aA]0|0?[9aAdD])')}|${SLASH}{1,2}u00(?:20|0[9aAdD]|[aA]0))`;

/** What a page writes between two letters and nobody sees: a soft hyphen, spaces and joiners of no width. */
const UNSEEN = '\u00ad\u200b\u200c\u200d\u2060\ufeff';
export const UNSEEN_CHAR = new RegExp(`[${UNSEEN}]`, 'g');
/** The same, as each file writes it. */
export const UNSEEN_WRITTEN = `(?:${written([...UNSEEN])})`;

/** A text without what nobody sees in it, and where each of its letters stood; itself where there is none. */
export function seenLetters(text: string): { text: string; at?: number[] } {
  if (text.search(UNSEEN_CHAR) < 0) return { text };
  const at: number[] = [];
  let seen = '';
  for (let i = 0; i < text.length; i++)
    if (!UNSEEN.includes(text[i])) {
      seen += text[i];
      at.push(i);
    }
  return { text: seen, at };
}

/** A text read back, and where each of its letters stands in the text as it is written, its end last; none: as it is. */
export interface ReadBack {
  text: string;
  at?: Int32Array;
}

/** A text with each `written` part of it read `as` something no longer, or nothing where none is read otherwise. */
export function readAs(from: ReadBack, written: RegExp, as: (part: string) => string): ReadBack | undefined {
  const { text } = from;
  let at: Int32Array | undefined;
  let said = '';
  let end = 0;
  const take = (to: number) => {
    for (let i = end, n = said.length; i < to; i++) at![n++] = i;
    said += text.slice(end, to);
  };
  for (const m of text.matchAll(written)) {
    const read = as(m[0]);
    if (read === m[0]) continue;
    at ??= new Int32Array(text.length + 1);
    take(m.index);
    at.fill(m.index, said.length, said.length + read.length);
    said += read;
    end = m.index + m[0].length;
  }
  if (!at) return undefined;
  take(text.length);
  at[said.length] = text.length;
  at = at.subarray(0, said.length + 1);
  return { text: said, at: from.at ? at.map((i) => from.at![i]) : at };
}

/** A text without what nobody sees in it (`seenLetters`), as one read back; undefined where it holds none. */
export const asSeen = (said: ReadBack): ReadBack | undefined => readAs(said, UNSEEN_CHAR, () => '');

/**
 * What few write for a letter, each a sign with a `\` in front: a pattern and a selector made of a text by the
 * browser's own means (`\x46`; `\ ` and `\37 `), a style's own way to write any sign (`\22 `), and a colour's code
 * that is told as a text, which is none.
 */
const RARE = String.raw`\\(?:x1b|u001b)\[[\d;]*m|\\(?:x[\da-f]{2}|[2-7][\da-f] | )`;
/** The same in a text, and a colour's code as a terminal is given it. */
const RARE_HERE = new RegExp(String.raw`\u001b\[[\d;]*m|${RARE}`, 'gi');
/** What an address, markup and a text in quotes write for a letter. */
const WRITTEN = new RegExp(
  String.raw`%[0-7][\da-f]|%[cd][\da-f]%[89ab][\da-f]|%e[\da-f](?:%[89ab][\da-f]){2}|%f[0-7](?:%[89ab][\da-f]){3}|%[89a-f][\da-f]|&(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z]{2,14});|${RARE}|\\(?:u[\da-f]{4}|[nrtfv]|[^\w\s])|(?<!\\)''`,
  'gi',
);
const BREAKS: Record<string, string> = { n: '\n', r: '\r', t: '\t', f: '\f', v: '\v' };

/** The letter a part of a text stands for; the part itself where it stands for none. */
function letterOf(part: string): string {
  if (part.startsWith('%')) {
    try {
      return decodeURIComponent(part);
    } catch {
      return part.length > 3 ? part : OLD_LETTERS[Number.parseInt(part.slice(1), 16) - 128];
    }
  }
  if (part.startsWith('&')) {
    const [, x, n] = /^&#(x?)(\w+);$/i.exec(part) ?? [];
    if (n === undefined) return NAMED.get(part.slice(1, -1)) ?? part;
    const code = Number.parseInt(n, x ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : part;
  }
  if (part.endsWith('m')) return '';
  const c = part[1];
  if (part.length === 4 && part.endsWith(' ')) return String.fromCharCode(Number.parseInt(part.slice(1), 16));
  if (part.length > 2) return String.fromCharCode(Number.parseInt(part.slice(2), 16));
  return BREAKS[c] ?? (/\w/.test(c) ? part : c);
}

/** How a name that markup calls a letter by begins, each longer one first. */
const NAME_BEGUN = Object.values(NAMES)
  .flatMap((name) => Array.from({ length: name.length }, (_, i) => name.slice(0, name.length - i)))
  .join('|');
/** What stands at a cut of a sign that was written longer (`%5`, `&quo`, `\\u00`), and of a letter in several bytes. */
const CUT_SIGN = new RegExp(
  `(?:(?:%[89a-f][\\da-f])*(?:%[\\da-f]?)?|&(?:#(?:x[\\da-f]*|\\d*)|${NAME_BEGUN})?|\\\\(?:u[\\da-f]{0,3})?)$`,
  'i',
);
/** A text read back up to where it was cut, without a sign that was cut in two. */
export const withoutCutSign = ({ text, at }: ReadBack): ReadBack => ({
  text: text.replace(CUT_SIGN, ''),
  at,
});

/**
 * A text without what few write for a letter (`RARE`), and without colours; itself where it has nothing of it. A
 * mask that knows its values looks for each letter as most write it, and in such a text once more.
 */
export function withoutRare(text: string): string {
  if (text.search(RARE_HERE) < 0) return text;
  // A text in quotes has two of each `\`.
  return text.replace(/\\{2,8}(?=x[\da-f]{2}|u001b|[2-7][\da-f] | )/gi, '\\').replace(RARE_HERE, letterOf);
}

/** The first bytes of a letter whose others a cut took, as an address writes them: by themselves each may be read as another letter. */
const HALF_LETTER =
  /%(?:[cd][\da-f]|e[\da-f](?:%[89ab][\da-f])?|f[0-7](?:%[89ab][\da-f]){0,2})(?:%[\da-f]?)?$/i;

/** How deep one writing is read in another: JSON in JSON in an attribute, in quotes, is four. */
const DEEPEST = 5;

/**
 * A text as it was before it was written into an address, into markup or into quotes, and before that
 * into another of these, as long as something in it is written so. A value that looks written itself
 * (`50%41`) is read on too: it is looked for as the last of its own readings as well (`readThrough`). `cut`: a
 * letter that was cut in two at its end is none.
 */
export function* readings(text: string, cut = false): Generator<ReadBack> {
  let said: ReadBack | undefined = { text };
  for (let depth = 0; depth < DEEPEST; depth++) {
    if (cut) said = { ...said, text: said.text.replace(HALF_LETTER, '') };
    said = readAs(said, WRITTEN, letterOf);
    if (!said) return;
    yield said;
  }
}

/** A value as it is where nothing in it can be read back any more; a `\\` at its end would go with the sign after it. */
export const readThrough = (value: string): string =>
  ([...readings(value)].at(-1)?.text ?? value).replace(/\\+$/, '');

/** Any white space and a form's `+`. */
const SPACED = /[\s\u21b5\u21c6+]+/g;
/** How a line begins where two texts are compared (`-`; the `+` is a form's too). */
const LINE_MARK = /(?<=\n)-(?=\s)/g;

/**
 * A text with its white space read as something, how a line begins in a comparison first, by itself: of one sign
 * after the other the engine has room for some millions, not of two.
 */
const spacesAs = (said: ReadBack, as: string): ReadBack =>
  readAs({ ...said, text: said.text.replace(LINE_MARK, ' ') }, SPACED, () => as) ?? said;

/** A text with one space for all that parts its words: so a value of several words is looked for. */
export const spacesAsOne = (said: ReadBack): ReadBack => spacesAs(said, ' ');

/** A text with nothing between its words: so a value is looked for whose words may touch (`mayTouch`). */
export const spacesLeftOut = (said: ReadBack): ReadBack => spacesAs(said, '');

/**
 * Where each text in quotes of a JSON text stands, its quotes with it. Looked for quote by quote: a pattern
 * keeps a place for each letter of one, and a film or a picture in it has more than the engine has room for.
 */
export function* textsIn(json: string): Generator<[from: number, to: number]> {
  for (let from = json.indexOf('"'); from >= 0; ) {
    let to = from;
    // A quote behind an odd number of `\` is a letter of the text.
    for (let slashes = 1; slashes % 2; ) {
      to = json.indexOf('"', to + 1);
      if (to < 0) return;
      for (slashes = 0; json[to - 1 - slashes] === '\\'; ) slashes++;
    }
    yield [from, to + 1];
    from = json.indexOf('"', to + 1);
  }
}
