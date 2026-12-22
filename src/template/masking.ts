// A masked value in a text, however the text writes it. The mask works by value, and a file writes a
// value in its own way: a quote in JSON is `\"`, an `&` in markup is `&amp;`, a space in an address is
// `%20` or `+`. So a value is looked for letter by letter, each as it is and as those write it. White
// space is matched by any white space, since a page shows two spaces or a line break as one, and a
// value has none at its ends (`addSecret`). In markup a tag may stand between two letters, where a page
// marks what matched (`Sek<b>ret</b>`): the letters go and the tag stays.
//
// How a value begins is found the same way (`maskBegun`): a page that repeats a secret as it is typed
// shows its first letters, and no mask of the whole finds those.

/** What stands in place of a masked value. */
export const MASK = '******';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** What markup and YAML write for a letter, as patterns, the longer first. */
const NAMED: Record<string, string[]> = {
  '&': ['&amp;', '&#38;'],
  '<': ['&lt;', '&#60;'],
  '>': ['&gt;', '&#62;'],
  '"': ['&quot;', '&#34;', '\\\\{3}"'],
  "'": ['&#39;', '&#x27;', '&apos;', "''", "\\\\'"],
  '/': ['\\\\\\/'],
  '\\': ['\\\\{4}'],
};

/** A byte or a code unit in hex, whatever its case. */
const hex = (n: number, digits: number) =>
  n
    .toString(16)
    .padStart(digits, '0')
    .replace(/[a-f]/g, (c) => `[${c}${c.toUpperCase()}]`);

/** White space, however much of it and of which kind, as it is and as each file writes it. */
const SPACE =
  '(?:\\s|\\+|\\\\{1,4}[nrtfv]|%(?:20|0[9aAdD]|[cC]2%[aA]0)|&nbsp;|&#(?:32|160|9|10|13|x(?:20|[aA]0|0?[9aAdD]));|\\\\u00(?:20|0[9aAdD]|[aA]0))+';

/** One letter as a pattern: as it is, and as JSON, markup, YAML and an address write it. */
function letter(c: string): string {
  if (/[\w-]/.test(c)) return c;
  const units = Array.from({ length: c.length }, (_, i) => `\\\\u${hex(c.charCodeAt(i), 4)}`).join('');
  const bytes = [...Buffer.from(c, 'utf8')].map((b) => `%${hex(b, 2)}`).join('');
  const json = JSON.stringify(c).slice(1, -1);
  const ways = [...(NAMED[c] ?? []), units, bytes, ...(json === c ? [] : [escapeRe(json)]), escapeRe(c)];
  return `(?:${ways.join('|')})`;
}

const lettersMade = new Map<string, string[]>();
/** A value's letters as patterns, made once: a run of white space is one, the rest of it is nothing. */
function lettersOf(value: string): string[] {
  let made = lettersMade.get(value);
  if (!made) {
    if (lettersMade.size > 200) lettersMade.clear();
    const space = (c: string | undefined) => c !== undefined && /\s/.test(c);
    made = Array.from(value, (c, i) => (!space(c) ? letter(c) : space(value[i - 1]) ? '' : SPACE));
    lettersMade.set(value, made);
  }
  return made;
}

const patterns = new Map<string, RegExp>();
/** A pattern made once; the memory stays small whatever a run masks. */
function pattern(source: string, flags: string): RegExp {
  const key = `${flags} ${source}`;
  let re = patterns.get(key);
  if (!re) {
    if (patterns.size > 1000) patterns.clear();
    patterns.set(key, (re = new RegExp(source, flags)));
  }
  re.lastIndex = 0;
  return re;
}

/** A masked value: whole, or how it begins. */
export interface Masked {
  value: string;
  /** Masked whatever its case. */
  anyCase: boolean;
}

/** Tags between two letters, in markup. */
const TAG = '<[^<>]*>';

/**
 * The longest stretch of a value that every way of writing leaves as it is: a text without it does not
 * hold the value, so of hundreds of values a text is searched for the few it may hold.
 */
function sureOf(value: string): string {
  let sure = sures.get(value);
  if (sure === undefined) {
    if (sures.size > 5000) sures.clear();
    sure = (value.match(/[\w-]+/g) ?? []).reduce((a, b) => (b.length > a.length ? b : a), '');
    sures.set(value, sure);
  }
  return sure;
}
const sures = new Map<string, string>();
const mayHold = (text: string, { value, anyCase }: Masked): boolean =>
  anyCase || text.includes(sureOf(value));

/** The most letters in one pattern: that of a whole reply is more than the engine can run. */
const IN_ONE = 500;

/** Letters one after the other as one pattern, tags between them where the text is markup. */
const inTurn = (letters: string[], tags: boolean) => letters.filter(Boolean).join(tags ? `(?:${TAG})*` : '');

/** The letters of a value that stand in a text from `at` on: how many, where they end, and the tags between. */
function run(
  text: string,
  letters: string[],
  at: number,
  flags: string,
): { many: number; end: number; tags: string } {
  const got = { many: 0, end: at, tags: '' };
  for (const next of letters) {
    let tags = '';
    for (let from = got.end; ; ) {
      const re = pattern(next, flags);
      re.lastIndex = from;
      if (re.test(text)) {
        got.many++;
        got.tags += tags;
        got.end = re.lastIndex;
        break;
      }
      const tag = pattern(TAG, 'y');
      tag.lastIndex = from;
      const m = got.many ? tag.exec(text) : null;
      if (!m) return got;
      tags += m[0];
      from = tag.lastIndex;
    }
  }
  return got;
}

/** A text as markup shows it, its tags left out: where nothing of a value stands, none is cut by a tag. */
const bare = (text: string): string | undefined =>
  text.includes('<') && text.includes('>') ? text.replace(pattern(TAG, 'g'), '') : undefined;

/** Whether a text holds a masked value, in any way a file writes it. */
export function holdsValue(text: string, m: Masked): boolean {
  const { value, anyCase } = m;
  if (!value || !mayHold(text, m)) return false;
  if (!anyCase && /^[\w-]*$/.test(value)) return text.includes(value);
  const letters = lettersOf(value);
  if (letters.length > IN_ONE) return maskFrom(text, letters, letters.length, anyCase, '') !== text;
  return pattern(inTurn(letters, false), anyCase ? 'gi' : 'g').test(text);
}

/** A text with a value's letters masked from its first on, wherever at least so many of them stand. */
function maskFrom(
  text: string,
  letters: string[],
  least: number,
  anyCase: boolean,
  as: string,
  shown?: string,
): string {
  const head = letters.slice(0, Math.min(least, IN_ONE));
  const flags = anyCase ? 'gi' : 'g';
  const tags = shown !== undefined && pattern(inTurn(head, false), flags).test(shown);
  const start = pattern(inTurn(head, tags), flags);
  let out = '';
  let from = 0;
  for (let m = start.exec(text); m; m = start.exec(text)) {
    const got = run(text, letters, m.index, anyCase ? 'yi' : 'y');
    if (got.many < least) {
      start.lastIndex = m.index + 1;
      continue;
    }
    out += text.slice(from, m.index) + as + got.tags;
    from = start.lastIndex = got.end;
  }
  return from ? out + text.slice(from) : text;
}

/** A text with a value masked in it (`as` stands in its place), in each way a file writes the value. */
export function maskWhole(text: string, m: Masked, as = MASK, shown = bare(text)): string {
  const { value, anyCase } = m;
  if (!value || !(mayHold(text, m) || (shown !== undefined && mayHold(shown, m)))) return text;
  // Letters every file writes as they are: a plain search.
  const plain = !anyCase && /^[\w-]*$/.test(value);
  const letters = lettersOf(value);
  if (letters.length > IN_ONE) return maskFrom(text, letters, letters.length, anyCase, as, shown);
  const flags = anyCase ? 'gi' : 'g';
  const out = plain
    ? text.includes(value)
      ? text.split(value).join(as)
      : text
    : text.replace(pattern(inTurn(letters, false), flags), as);
  if (shown === undefined || !holdsValue(shown, m)) return out;
  return out.replace(
    pattern(inTurn(letters, true), flags),
    (found) => as + run(found, letters, 0, anyCase ? 'yi' : 'y').tags,
  );
}

/**
 * A text without a value nothing marked as a secret (what a password field holds): `[redacted]` in its
 * place, whatever its case where the text is as it is `drawn`.
 */
export const withoutValue = (text: string, value: string, drawn = false): string =>
  maskWhole(text, { value: value.trim(), anyCase: drawn }, '[redacted]');

/** How a secret begins, masked too: from `least` letters of it on. */
interface Begun extends Masked {
  least: number;
}

/** A text with each beginning of a secret masked, as many of its letters as stand there. */
export function maskBegun(text: string, { value, anyCase, least }: Begun, shown = bare(text)): string {
  const letters = lettersOf(value);
  if (letters.length <= least) return text;
  return maskFrom(text, letters, least, anyCase, MASK, shown);
}

/** A text with every value masked in it, the longest first, and every beginning of those that a page repeats. */
export function maskAll(text: string, whole: Masked[], begun: Begun[]): string {
  if (!whole.length && !begun.length) return text;
  const shown = bare(text);
  let out = text;
  for (const m of whole) out = maskWhole(out, m, MASK, shown);
  for (const m of begun) out = maskBegun(out, m, shown);
  return out;
}
