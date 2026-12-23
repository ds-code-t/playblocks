// A masked value in a text, however the text writes it. The mask works by value, and a file writes a
// value in its own way: a quote in JSON is `\"`, an `&` in markup is `&amp;`, a space in an address is
// `%20` or `+`. So a value is looked for letter by letter, each as it is and as those write it. White
// space is matched by any white space, since a page shows two spaces or a line break as one, and a
// value has none at its ends (`addSecret`). In markup a tag may stand between two letters, where a page
// marks what matched (`Sek<b>ret</b>`): the letters go and the tag stays. And a page lets a long value
// wrap by what nobody sees between its letters (a soft hyphen, a space of no width): it is one value.
//
// How a value begins is found the same way (`maskBegun`): a page that repeats a secret as it is typed
// shows its first letters, and no mask of the whole finds those. Nor does it where Playwright cut a text
// inside a value before anybody masked it (`maskCut`): there alone any beginning is masked. A text that
// PlayBlocks cut before anyone knew the value ends between two words of it: so many of its words are masked.

/** What stands in place of a masked value. */
export const MASK = '******';

/** Whether a text is the one that was kept masked, which may have any text where a secret stood. */
export function readsAs(kept: string, text: string): boolean {
  if (!kept.includes(MASK)) return text === kept;
  const parts = kept.split(MASK);
  let at = 0;
  return (
    text.startsWith(parts[0]) &&
    text.endsWith(parts.at(-1)!) &&
    parts.every((p) => (at = text.indexOf(p, at) + p.length) >= p.length)
  );
}

/**
 * A map as it may be told: each value by `value`, and each name by `name`, asked once for one that comes
 * again (a list of rows has the same ones in each). Two names that say the same once they are masked stay
 * two, the second with a number: `******` and `****** 2`.
 */
export function mapTold(
  map: object,
  name: (key: string) => string,
  value: (v: unknown, key: string) => unknown,
): Record<string, unknown> {
  const said = new Set<string>();
  return Object.fromEntries(
    Object.entries(map).map(([key, v]) => {
      const told = name(key);
      let as = told;
      for (let n = 2; said.has(as); n++) as = `${told} ${n}`;
      said.add(as);
      return [as, value(v, key)];
    }),
  );
}

/** What gives a text's answer again without asking twice. */
export function askedOnce(ask: (text: string) => string): (text: string) => string {
  const had = new Map<string, string>();
  return (text) => {
    let as = had.get(text);
    if (as === undefined) had.set(text, (as = ask(text)));
    return as;
  };
}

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

/** White space of any kind, as it is and as each file writes it, and the signs Playwright writes for a line break and a tab. */
const WHITE =
  '(?:[\\s\\u21b5\\u21c6]|\\+|\\\\{1,4}[nrtfv]|%(?:20|0[9aAdD]|[cC]2%[aA]0)|&nbsp;|&#(?:32|160|9|10|13|x(?:20|[aA]0|0?[9aAdD]));|\\\\u00(?:20|0[9aAdD]|[aA]0))';
/** However much of it. */
const SPACE = `${WHITE}+`;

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

/** White space with tags in it: cells that each stand on a line of their own, and their words too. */
const PARTED_SPACE = `${WHITE}(?:${WHITE}|${BETWEEN})*`;

/** Letters one after the other as one pattern, `parted` by tags and by what nobody sees. */
const inTurn = (letters: string[], parted: boolean) => {
  const some = letters.filter(Boolean);
  if (!parted) return some.join('');
  return some
    .map((l, i) => (l === SPACE ? PARTED_SPACE : i + 1 < some.length ? `${l}${BETWEEN}*` : l))
    .join('');
};

/** The letters of a value that stand in a text from `at` on: how many, where they end, and the tags between. */
function run(
  text: string,
  letters: string[],
  at: number,
  flags: string,
): { many: number; end: number; tags: string } {
  const got = { many: 0, end: at, tags: '' };
  let white = false;
  for (const next of letters) {
    let tags = '';
    for (let from = got.end; ; ) {
      const re = pattern(next, flags);
      re.lastIndex = from;
      if (re.test(text)) {
        got.many++;
        got.tags += tags;
        got.end = re.lastIndex;
        if (next) white = next === SPACE;
        break;
      }
      // White space may go on past a tag.
      const between = pattern(white ? `(?:${BETWEEN}|${WHITE})` : BETWEEN, 'y');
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

/** The fewest letters of a beginning that are masked where a text was cut: fewer tell next to nothing. */
export const LEAST_CUT = 3;

/** A text with any white space in it as one space, the signs Playwright writes for a line break and a tab too. */
export const oneSpaced = (text: string): string => text.replace(/[\s\u21b5\u21c6]+/g, ' ');

/**
 * Letters as how a secret begins is compared: any white space as one space, and a sign without the `\`
 * in front of it, as a text in quotes and a pattern write one.
 */
const begunAs = (text: string): string => oneSpaced(text.replace(/\\(?=[^\w\s])/g, ''));

/** A word of an address as it was before it was written into one. */
export const decoded = (word: string): string =>
  word.replace(/(?:%[\da-f]{2})+/gi, (bytes) => {
    try {
      return decodeURIComponent(bytes);
    } catch {
      return bytes;
    }
  });

/** In front of a value whose number was left out: letters no text of Playwright's has there. */
const PAST = '\u2026';
/**
 * What a value is known by where Playwright may have cut it: how it begins and, where it begins with a
 * number and a sign, how it goes on after those (`7304-Farnok-1` is `-Farnok-1` in a locator it suggests).
 */
export const cutForms = (value: string): string[] => {
  const rest = value.replace(/^[\d.,]+(?=[^.,\w])/, '').trimStart();
  return [value, ...(rest !== value.trimStart() && rest.length >= LEAST_CUT ? [PAST + rest] : [])].map(
    begunAs,
  );
};

/** Where a text of Playwright's may be cut inside a word: `at`, and how far back what it cut may start. */
interface Cut {
  at: number;
  from: number;
  /** A name in a locator, whose number in front may have been left out. */
  name?: true;
  /** Cut between two words, as PlayBlocks cuts. */
  words?: true;
}

/**
 * Where Playwright may have cut what it tells:
 * - an element's text after its 49th letter (`<p>word…</p>`) and its attributes after the 499th (`…>`): a
 *   shorter text that ends in `…` is the page's own;
 * - a call's value after its 200th letter (`…` at the end);
 * - an address it waits for after its 49th letter, in quotes (`waiting for response "https://…"`) or as a
 *   pattern (`/…/i`), and one it went to after its 199th;
 * - a reply after its 997th letter (`...`), or its 1000th with nothing said;
 * - a name in a locator it suggests (`aka getByText('…')`), where a word of it ends, with nothing said, and
 *   after a number it begins with.
 *
 * And where PlayBlocks did (`toldShort`), at any other `…`.
 */
function cutsIn(text: string): Cut[] {
  const cuts: Cut[] = [];
  // No secret begins in front of the `…` before: a text of many of them is looked through once.
  const add = (at: number, letters: number) =>
    cuts.push({ at, from: Math.max(0, at - letters, at && text.lastIndexOf('\u2026', at - 1) + 1) });
  for (const m of text.matchAll(/\u2026(?:<\/([^\s<>]+)>|\/?>|$)/g)) {
    const at = m.index;
    // Letters outside the first plane are two each here.
    if (m[1]) {
      const before = text.slice(Math.max(0, at - 49), at);
      const start = before.lastIndexOf(`<${m[1]}`);
      if (start < 0 || before.slice(start).includes(MASK)) add(at, 98);
    } else if (m[0].length > 1) add(at, 998);
    else if (at >= 200 || text.includes(MASK)) add(at, 200);
  }
  for (const m of text.matchAll(
    /(?:waiting for (?:request|response|navigation)(?: to)?|navigated to) (["/])/g,
  )) {
    const from = m.index + m[0].length;
    const at = text
      .slice(from, from + 400)
      .split('\n', 1)[0]
      .indexOf(`\u2026${m[1]}`);
    if (at >= 0) cuts.push({ at: from + at, from });
  }
  const REPLY = 'Response text:\n';
  // Of two that start within one's length the first is looked through far enough for both.
  for (let i = text.indexOf(REPLY); i >= 0; i = text.indexOf(REPLY, i + 1000)) {
    const from = i + REPLY.length;
    // Masks in it may have made it longer than it was cut to.
    const end = pattern('\\.\\.\\.(?=\\n|$)|(?=\\u001b\\[22m|\\n +at |\\n```|$)', 'g');
    end.lastIndex = from;
    for (let m = end.exec(text); m && m.index <= from + 2000; m = end.exec(text)) {
      cuts.push({ at: m.index, from });
      if (!m[0]) end.lastIndex++;
    }
  }
  for (let i = text.indexOf(' aka '); i >= 0; ) {
    const line = text.slice(i, i + 2000).split('\n', 1)[0];
    for (const m of line.matchAll(/'((?:[^'\\]|\\.)*)'(?!, (?:\{ )?exact)/g)) {
      const from = i + m.index + 1;
      cuts.push({ at: from + m[1].length, from, name: true });
    }
    i = text.indexOf(' aka ', i + line.length);
  }
  const found = new Set(cuts.map((c) => c.at));
  let from = 0;
  for (let at = text.indexOf('\u2026'); at >= 0; at = text.indexOf('\u2026', from)) {
    if (!found.has(at)) cuts.push({ at, from: Math.max(from, at - 2000), words: true });
    from = at + 1;
  }
  return cuts.sort((a, b) => a.at - b.at);
}

/** What ends a word where PlayBlocks cuts a text (`betweenWords`). */
const WORD_END = /[\s"'`<>()[\]{},;=]/;
/** Whether some letters (`begunAs`) begin a secret; `whole`: and end where a word of it does. */
type Begins = (words: string, whole?: boolean) => boolean;

/** Whether some letters (`begunAs`) begin one of these values, each found by its first few. */
export function beginningOf(values: readonly Masked[]): Begins {
  const by = new Map<string, { words: string; anyCase: boolean }[]>();
  const first = (words: string) => words.slice(0, LEAST_CUT).toLowerCase();
  for (const { value, anyCase } of values)
    for (const words of cutForms(value)) {
      const like = by.get(first(words));
      if (like) like.push({ words, anyCase });
      else by.set(first(words), [{ words, anyCase }]);
    }
  return (begun, whole) =>
    !!by
      .get(first(begun))
      ?.some(
        ({ words, anyCase }) =>
          (anyCase ? words.toLowerCase().startsWith(begun.toLowerCase()) : words.startsWith(begun)) &&
          (!whole || WORD_END.test(words.charAt(begun.length)) || WORD_END.test(begun.slice(-1))),
      );
}

/** An address up to where it was cut, as it was before it was written into one: a sign cut in two is none. */
const asAddressed = (text: string): string => begunAs(decoded(text.replace(/%[\da-f]?$/i, '')));

/** From where on the letters up to a cut are how a secret begins, read as `plain` reads them. */
function begunIn(text: string, begins: Begins, plain: (text: string) => string): number | undefined {
  const words = plain(text);
  for (let k = 0; k <= words.length - LEAST_CUT; k++) {
    const begun = words.slice(k);
    if (!begins(begun)) continue;
    // Where it stands in the text as it is written, which has these letters and maybe more.
    for (let i = k; i < text.length; i++) if (plain(text.slice(i)) === begun) return i;
  }
  return undefined;
}

/** How many letters a name in a locator begins with that a secret goes on with after its number. */
function pastIn(name: string, begins: Begins): number {
  const words = PAST + begunAs(name);
  let n = words.length;
  while (n > LEAST_CUT && !begins(words.slice(0, n))) n--;
  if (n <= LEAST_CUT) return 0;
  let i = n - 1;
  while (i < name.length && begunAs(name.slice(0, i)).length < n - 1) i++;
  return i;
}

/** A text with how a secret begins masked wherever Playwright cut one: `begins` says of some letters whether one does so. */
export function maskCut(text: string, begins: Begins): string {
  let out = '';
  let done = 0;
  const mask = (from: number, to: number) => {
    out += text.slice(done, from) + MASK;
    done = to;
  };
  for (const { at, from, name, words } of cutsIn(text)) {
    const past = name && from >= done ? pastIn(text.slice(from, at), begins) : 0;
    if (past) mask(from, from + past);
    const start = Math.max(from, done);
    const cut = text.slice(start, at);
    if (words) {
      const i = begunIn(cut, (said) => begins(said, true), begunAs);
      if (i !== undefined) mask(start + i, at);
      continue;
    }
    const i =
      begunIn(cut, begins, begunAs) ?? (cut.includes('%') ? begunIn(cut, begins, asAddressed) : undefined);
    if (i !== undefined) mask(start + i, at);
  }
  return done ? out + text.slice(done) : text;
}
