// A masked value in a text, however the text writes it. The mask works by value, and a file writes a
// value in its own way: a quote in JSON is `\"`, an `&` in markup is `&amp;`, a space in an address is
// `%20` or `+`. So a value is looked for letter by letter, each as it is and as those write it. White
// space is matched by any white space, since a page shows two spaces or a line break as one, and a
// value has none at its ends (`addSecret`). In markup a tag may stand between two letters, where a page
// marks what matched (`Sek<b>ret</b>`): the letters go and the tag stays. And a page lets a long value
// wrap by what nobody sees between its letters (a soft hyphen, a space of no width): it is one value.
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

/** What a page writes between two letters and nobody sees: a soft hyphen, spaces and joiners of no width. */
const UNSEEN = '\u00ad\u200b\u200c\u200d\u2060\ufeff';
const UNSEEN_CHAR = new RegExp(`[${UNSEEN}]`, 'g');
/** The same, as each file writes it. */
const UNSEEN_WRITTEN = `(?:${[...UNSEEN].map((c) => letter(c)).join('|')}|&(?:shy|ZeroWidthSpace|zwnj|zwj|NoBreak|#(?:173|820[345]|8288|65279|[xX](?:[aA][dD]|200[bBcCdD]|2060|[fF][eE][fF]{2})));)`;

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

const lettersMade = new Map<string, string[]>();
/** A value's letters as patterns, made once: a run of white space is one, the rest of it, and what nobody sees, is nothing. */
function lettersOf(value: string): string[] {
  let made = lettersMade.get(value);
  if (!made) {
    if (lettersMade.size > 200) lettersMade.clear();
    const space = (c: string | undefined) => c !== undefined && /\s/.test(c);
    const chars = [...seenLetters(value).text];
    made = chars.map((c, i) => (!space(c) ? letter(c) : space(chars[i - 1]) ? '' : SPACE));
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
  /** Its longest stretch that every writing leaves as it is (`sureOf`), kept once it was asked. */
  sure?: string;
}

/** What may stand between two letters: a tag, in markup, and what nobody sees. */
const TAG = '<[^<>]*>';
const BETWEEN = `(?:${TAG}|${UNSEEN_WRITTEN})`;

/**
 * The longest stretch of a value that every way of writing leaves as it is: a text without it does not
 * hold the value, so of hundreds of values a text is searched for the few it may hold.
 */
function sureOf(m: Masked): string {
  m.sure ??= (m.value.match(/[\w-]+/g) ?? []).reduce((a, b) => (b.length > a.length ? b : a), '');
  return m.sure;
}
const mayHold = (text: string, m: Masked): boolean => m.anyCase || text.includes(sureOf(m));

/** The most letters in one pattern: that of a whole reply is more than the engine can run. */
const IN_ONE = 500;

/** Letters one after the other as one pattern, `parted` by tags and by what nobody sees. */
const inTurn = (letters: string[], parted: boolean) =>
  letters.filter(Boolean).join(parted ? `${BETWEEN}*` : '');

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
      const between = pattern(BETWEEN, 'y');
      between.lastIndex = from;
      const m = got.many ? between.exec(text) : null;
      if (!m) return got;
      if (m[0].startsWith('<')) tags += m[0];
      from = between.lastIndex;
    }
  }
  return got;
}

/**
 * A text as a person sees it, its tags and what nobody sees left out: where nothing of a value stands,
 * none is cut by them. Null where it holds neither.
 */
const bare = (text: string): string | null => {
  const tags = text.includes('<') && text.includes('>');
  const unseen = pattern(UNSEEN_WRITTEN, 'g').test(text);
  return tags || unseen ? text.replace(pattern(unseen ? BETWEEN : TAG, 'g'), '') : null;
};

/** Whether a text holds a masked value, in any way a file writes it. */
export function holdsValue(said: string, m: Masked): boolean {
  const { value, anyCase } = m;
  const { text } = seenLetters(said);
  if (!value || !mayHold(text, m)) return false;
  if (!anyCase && /^[\w-]*$/.test(value)) return text.includes(value);
  const letters = lettersOf(value);
  if (letters.length > IN_ONE) return maskFrom(text, letters, letters.length, anyCase, '', null) !== text;
  return pattern(inTurn(letters, false), anyCase ? 'gi' : 'g').test(text);
}

/**
 * Whether letters that begin like a secret are in a word PlayBlocks writes itself: outside quotes, where
 * a page's words stand in what it says, and in a longer word that goes on another way (`action`, where a
 * secret begins `act`). Such a word tells nothing of the secret.
 */
function inOwnWord(text: string): (at: number, end: number) => boolean {
  let quoted: { at: number; end: number }[] | undefined;
  const isLetter = (c: string | undefined) => c !== undefined && /\p{L}/u.test(c);
  return (at, end) => {
    if (!/^\p{L}+$/u.test(text.slice(at, end)) || !(isLetter(text[at - 1]) || isLetter(text[end])))
      return false;
    quoted ??= [...text.matchAll(/"(?:[^"\\]|\\.)*"/g)].map((m) => ({
      at: m.index,
      end: m.index + m[0].length,
    }));
    return !quoted.some((q) => at > q.at && at < q.end);
  };
}

/** A text with a value's letters masked from its first on, wherever at least so many of them stand and are not left (`leaves`). */
function maskFrom(
  text: string,
  letters: string[],
  least: number,
  anyCase: boolean,
  as: string,
  shown: string | null,
  leaves?: (at: number, end: number) => boolean,
): string {
  const head = letters.slice(0, Math.min(least, IN_ONE));
  const flags = anyCase ? 'gi' : 'g';
  const parted = shown !== null && pattern(inTurn(head, false), flags).test(shown);
  const start = pattern(inTurn(head, parted), flags);
  let out = '';
  let from = 0;
  for (let m = start.exec(text); m; m = start.exec(text)) {
    const got = run(text, letters, m.index, anyCase ? 'yi' : 'y');
    if (got.many < least || leaves?.(m.index, got.end)) {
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
  if (!value || !(mayHold(text, m) || (shown !== null && mayHold(shown, m)))) return text;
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
  if (shown === null || !holdsValue(shown, m)) return out;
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
export interface Begun extends Masked {
  least: number;
}

/** A text with each beginning of a secret masked, as many of its letters as stand there; `own`: PlayBlocks wrote it, and its own words stay. */
export function maskBegun(
  text: string,
  { value, anyCase, least }: Begun,
  shown = bare(text),
  own = false,
): string {
  const letters = lettersOf(value);
  if (letters.length <= least) return text;
  return maskFrom(text, letters, least, anyCase, MASK, shown, own ? inOwnWord(text) : undefined);
}

/** A text with every value masked in it, the longest first, and every beginning of those that a page repeats. */
export function maskAll(
  text: string,
  whole: readonly Masked[],
  begun: readonly Begun[],
  own = false,
): string {
  if (!whole.length && !begun.length) return text;
  const shown = bare(text);
  let out = text;
  for (const m of whole) out = maskWhole(out, m, MASK, shown);
  for (const m of begun) out = maskBegun(out, m, shown, own);
  return out;
}
