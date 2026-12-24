// A masked value in a text, however the text writes it. The mask works by value, and a file writes a
// value in its own way: a quote in JSON is `\"`, an `&` in markup is `&amp;`, a space in an address is
// `%20` or `+`. So a value is looked for letter by letter, each as it is and as those write it. White
// space is matched by any white space, since a page shows two spaces or a line break as one, and a
// value has none at its ends (`addSecret`); in a longer one by none too (`mayTouch`), since the words a
// page puts each on a line of its own touch in its text. In markup a tag may stand between two letters, where a page
// marks what matched (`Sek<b>ret</b>`): the letters go and the tag stays. And a page lets a long value
// wrap by what nobody sees between its letters (a soft hyphen, a space of no width): it is one value.
//
// How a value begins is found the same way (`maskBegun`): a page that repeats a secret as it is typed
// shows its first letters, and no mask of the whole finds those. Nor does it where Playwright cut a text
// inside a value before anybody masked it (`maskCut`): there alone any beginning is masked. A text that
// PlayBlocks cut before anyone knew the value ends between two words of it: so many of its words are masked.
import { LETTER } from './apart.ts';
import { withoutPacked } from './packed.ts';
import {
  letter,
  type ReadBack,
  readAs,
  readings,
  readThrough,
  seenLetters,
  spacesAsOne,
  UNSEEN_WRITTEN,
  WHITE,
  withoutCutSign,
} from './written.ts';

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

/** So many signs of white space may part two words: the engine keeps a place at each, and has room for some millions. */
const MOST_SPACE = 9999;
/** White space of any kind, and none too where the words of a value may touch. */
const SPACE = `${WHITE}{1,${MOST_SPACE}}`;
const MAYBE_SPACE = `${WHITE}{0,${MOST_SPACE}}`;

/**
 * Whether a value of several words is known where they touch, as a page's text has those that a line break or
 * a block parts (`correct<br>horse`): eight letters and digits or more. Fewer are in other words too.
 */
export const mayTouch = (value: string): boolean =>
  /\s/.test(value.trim()) && bareOf(value).length >= LEAST_APART;

const lettersMade = new Map<string, string[]>();
/** A value's letters as patterns, made once: a run of white space is one, the rest of it, and what nobody sees, is nothing. */
function lettersOf(value: string): string[] {
  let made = lettersMade.get(value);
  if (!made) {
    if (lettersMade.size > 200) lettersMade.clear();
    const space = (c: string | undefined) => c !== undefined && /\s/.test(c);
    const chars = [...seenLetters(value).text];
    const parts = mayTouch(value) ? MAYBE_SPACE : SPACE;
    made = chars.map((c, i) => (!space(c) ? letter(c) : space(chars[i - 1]) ? '' : parts));
    lettersMade.set(value, made);
  }
  return made;
}

const patterns = new Map<string, Map<string, RegExp>>();
/** A pattern made once, by its flags and its source as one text, which is long; the memory stays small whatever a run masks. */
function pattern(source: string, flags: string): RegExp {
  let made = patterns.get(flags);
  if (!made || made.size > 500) patterns.set(flags, (made = new Map()));
  let re = made.get(source);
  if (!re) made.set(source, (re = new RegExp(source, flags)));
  re.lastIndex = 0;
  return re;
}

/** A masked value: whole, or how it begins. */
export interface Masked {
  value: string;
  /** Masked whatever its case. */
  anyCase: boolean;
  /** It is a piece of a secret, as a page showed one. */
  part?: true;
  /** Its longest stretch that every writing leaves as it is (`sureOf`), kept once it was asked. */
  sure?: string;
}

/** What may stand between two letters: a tag, in markup, and what nobody sees. */
const TAG = '<[^<>]*>';
const BETWEEN = `(?:${TAG}|${UNSEEN_WRITTEN})`;
const BETWEEN_OR_WHITE = `(?:${BETWEEN}|${WHITE})`;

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
const PARTED_SPACE = `${WHITE}(?:${WHITE}|${BETWEEN}){0,${MOST_SPACE}}`;
const MAYBE_PARTED = `(?:${WHITE}|${BETWEEN}){0,${MOST_SPACE}}`;

const turns = new WeakMap<string[], Map<number, string>>();
/** So many of a value's letters one after the other as one pattern, `parted` by tags and by what nobody sees, made once. */
function inTurn(letters: string[], parted: boolean, many = letters.length): string {
  const made = turns.get(letters) ?? new Map<number, string>();
  turns.set(letters, made);
  const key = parted ? -many : many;
  let source = made.get(key);
  if (source === undefined) {
    const some = letters.slice(0, many).filter(Boolean);
    const inParts = (l: string, i: number) =>
      l === SPACE
        ? PARTED_SPACE
        : l === MAYBE_SPACE
          ? MAYBE_PARTED
          : i + 1 === some.length || some[i + 1] === MAYBE_SPACE
            ? l
            : `${l}${BETWEEN}*`;
    source = (parted ? some.map(inParts) : some).join('');
    made.set(key, source);
  }
  return source;
}

/** A text's letters and digits alone, their case aside. */
export const bareOf = (text: string): string => text.replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/** The fewest letters and digits a value is known by alone. */
export const LEAST_APART = 8;
/**
 * Whether a value is known by its letters and digits alone, whatever signs part them, as a page writes a
 * card or a key in groups: so many or more, one of them a digit. Fewer, or a word, are in other words too.
 */
export const knownApart = (letters: string): boolean =>
  letters.length >= LEAST_APART && /\p{N}/u.test(letters);

/** What parts two groups: white space, a dot or a dash; a comma parts two words. */
const PARTS = `${WHITE}{0,3}[-._/\\u00b7\\u2010-\\u2015\\u2022]?${WHITE}{0,3}`;
/** The same in markup, where each group may be an element of its own. */
const GROUPS = `(?:${TAG})*${PARTS}(?:${TAG})*`;
const TAGS = new RegExp(TAG, 'g');

/**
 * Where a value known by its letters alone goes on to, its first `many` letters ending at `end`, in groups, and
 * the tags on the way. A group ends where a word does: a word behind it may begin as the next one does.
 */
export function goesOn(
  text: string,
  value: string,
  many: number,
  end: number,
  flags: string,
): { end: number; tags: string } {
  let to = end;
  let at = end;
  // A sign of its own may be another one there.
  for (const c of [...seenLetters(value).text].slice(many)) {
    if (!LETTER.test(c)) continue;
    const next = pattern(`${GROUPS}${letter(c)}`, flags);
    next.lastIndex = at;
    if (!next.test(text)) break;
    at = next.lastIndex;
    if (!LETTER.test(text.charAt(at))) to = at;
  }
  return { end: to, tags: (text.slice(end, to).match(TAGS) ?? []).join('') };
}

/** So many letters of how a value begins, in groups, are no words of the page's own though no digit is among them. */
const NO_WORDS = 6;
/** How a long value begins, as it is looked for in groups. */
interface Head {
  value: string;
  flags: string;
  /** Its first letters and digits, as many as tell it, in small letters: a shorter word of them is a first group. */
  letters: string;
  /** A pattern of these in groups, and how many signs of the value they are. */
  source: string;
  many: number;
}
const headsMade = new Map<string, Head | null>();
/** That of one value, made once: from `least` letters on, four at the fewest with a digit among them; none for a short one. */
function headOf({ value, anyCase, least }: Begun): Head | null {
  const key = `${least} ${anyCase} ${value}`;
  let made = headsMade.get(key);
  if (made === undefined) {
    if (headsMade.size > 1000) headsMade.clear();
    made = null;
    if (knownApart(bareOf(value))) {
      const chars = [...seenLetters(value).text];
      const at = [...chars.keys()].filter((i) => LETTER.test(chars[i]));
      const digit = at.findIndex((i) => /\p{N}/u.test(chars[i]));
      const first = at.slice(0, Math.max(least, LEAST_GROUP, Math.min(digit + 1, NO_WORDS)));
      made = {
        value,
        flags: anyCase ? 'yi' : 'y',
        letters: bareOf(first.map((i) => chars[i]).join('')),
        source: first.map((i) => letter(chars[i])).join(GROUPS),
        many: first.at(-1)! + 1,
      };
    }
    headsMade.set(key, made);
  }
  return made;
}

/** What a file writes for a sign that parts words (`%20`, `\\n`): the letters in it begin no word. */
const CODED = /%[0-9a-f]{2}|\\(?:u[0-9a-f]{4}|[nrtbf])/iy;
/** The words of a text, each from and up to, that are shorter than so many letters. */
function* shortWords(text: string, most: number): Generator<[from: number, to: number]> {
  let from = -1;
  for (let i = 0; i <= text.length; i++) {
    const code = text.charCodeAt(i);
    const small = code | 32;
    const plain = (small >= 97 && small <= 122) || (code >= 48 && code <= 57);
    if (plain || (code > 127 && LETTER.test(text[i]))) {
      if (from < 0) from = i;
      continue;
    }
    if (from >= 0 && i - from < most) yield [from, i];
    from = -1;
    if (code !== 37 && code !== 92) continue;
    CODED.lastIndex = i;
    if (CODED.test(text)) i = CODED.lastIndex - 1;
  }
}

/**
 * A text with how long values begin masked where their first letters stand in groups (`S7 MD`): from the start of
 * a word on. Its short words are looked through once, however many values there are.
 */
function maskGroupsBegun(text: string, begun: readonly Begun[]): string {
  const by = new Map<string, Head[]>();
  let most = 0;
  for (const m of begun) {
    const head = headOf(m);
    if (!head) continue;
    most = Math.max(most, head.letters.length);
    for (let n = 1; n < head.letters.length; n++) {
      const group = head.letters.slice(0, n);
      const like = by.get(group);
      if (like) like.push(head);
      else by.set(group, [head]);
    }
  }
  let out = '';
  let done = 0;
  for (const [from, to] of by.size ? shortWords(text, most) : []) {
    const heads = from < done ? undefined : by.get(text.slice(from, to).toLowerCase());
    let end = 0;
    let tags = '';
    for (const { value, flags, source, many } of heads ?? []) {
      const start = pattern(source, flags);
      start.lastIndex = from;
      const m = start.exec(text);
      const got = m && goesOn(text, value, many, start.lastIndex, flags);
      if (!got || got.end <= end || LETTER.test(text.charAt(got.end))) continue;
      end = got.end;
      tags = (m[0].match(TAGS) ?? []).join('') + got.tags;
    }
    if (!end) continue;
    out += text.slice(done, from) + MASK + tags;
    done = end;
  }
  return done ? out + text.slice(done) : text;
}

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
        if (next) white = next === SPACE || next === MAYBE_SPACE;
        break;
      }
      // White space may go on past a tag.
      const between = pattern(white ? BETWEEN_OR_WHITE : BETWEEN, 'y');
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

/** A masked value as something is looked through for it: with `least`, how it begins too, from so many of its letters on. */
export type Hidden = Masked & { least?: number };

/** Whether a text holds a masked value, in any way a file writes it. */
export function holdsValue(said: string, m: Hidden): boolean {
  const { value, anyCase, least } = m;
  // What holds a longer beginning, or the whole, holds the shortest.
  if (least) return holdsValue(said, { value: value.slice(0, least), anyCase });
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

/**
 * A text with a value's letters masked from its first on, wherever at least so many of them stand and are not
 * left (`leaves`), and on to where they end (`until`).
 */
function maskFrom(
  text: string,
  letters: string[],
  least: number,
  anyCase: boolean,
  as: string,
  shown: string | null,
  leaves?: (at: number, end: number) => boolean,
  until = (_many: number, end: number): { end: number; tags: string } => ({ end, tags: '' }),
): string {
  const head = Math.min(least, IN_ONE);
  const flags = anyCase ? 'gi' : 'g';
  const parted = shown !== null && pattern(inTurn(letters, false, head), flags).test(shown);
  const start = pattern(inTurn(letters, parted, head), flags);
  let out = '';
  let from = 0;
  for (let m = start.exec(text); m; m = start.exec(text)) {
    const got = run(text, letters, m.index, anyCase ? 'yi' : 'y');
    if (got.many < least || leaves?.(m.index, got.end)) {
      start.lastIndex = m.index + 1;
      continue;
    }
    const { end, tags } = until(got.many, got.end);
    out += text.slice(from, m.index) + as + got.tags + tags;
    from = start.lastIndex = end;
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
function maskBegun(text: string, { value, anyCase, least }: Begun, shown = bare(text), own = false): string {
  const letters = lettersOf(value);
  if (letters.length <= least) return text;
  const leaves = own ? inOwnWord(text) : undefined;
  if (!knownApart(bareOf(value))) return maskFrom(text, letters, least, anyCase, MASK, shown, leaves);
  // A page writes a long one in groups as it is typed (`4539 148`).
  const until = (many: number, end: number) => goesOn(text, value, many, end, anyCase ? 'yi' : 'y');
  return maskFrom(text, letters, least, anyCase, MASK, shown, leaves, until);
}

/** A text with every value masked in it, the longest first, and every beginning of those that a page repeats. */
export function maskAll(
  text: string,
  whole: readonly Masked[],
  begun: readonly Begun[],
  own = false,
): string {
  if (!whole.length && !begun.length) return text;
  let out = withoutPacked(text, (said) => whole.some((m) => holdsValue(said, m)), MASK);
  const shown = bare(out);
  for (const m of whole) out = maskWhole(out, m, MASK, shown);
  for (const m of begun) out = maskBegun(out, m, shown, own);
  return maskGroupsBegun(out, begun);
}

/** A colour's code in a text for a terminal, and all of them at a line's ends. */
const COLOUR = String.raw`\u001b\[[\d;]*m`;
const IN_COLOUR = new RegExp(`^((?:${COLOUR})*)(.*?)((?:${COLOUR})*)$`, 's');
/** How a line begins where two texts are compared, and that one is among these: what was expected, what came, or both. */
const COMPARED = /^[-+ ] /;
const IS_COMPARED = new RegExp(`^(?:${COLOUR})*[-+] `, 'm');
/** From where on a line says these words and nothing beside them, but for what stands in front of a quote or behind one. */
function saysAlone(line: string, words: string): number {
  for (let at = line.indexOf(words); at >= 0; at = line.indexOf(words, at + 1)) {
    const [before, after] = [line.slice(0, at), line.charAt(at + words.length)];
    if ((!before.trim() || /["'`]$/.test(before)) && /^["'`]?$/.test(after)) return at;
  }
  return -1;
}
/**
 * A text without the lines of a value of several where it compares two texts line by line, which sets others
 * between them (`- first line`, `+ other`, `- last line`). `several` are the lines of each; a word that is one
 * may be the page's own, so one of them stays where no other is there, nor one that was masked by itself.
 */
export function maskCompared(text: string, several: readonly (readonly string[])[]): string {
  if (!several.length || !IS_COMPARED.test(text)) return text;
  const lines = text.split('\n').map((line) => {
    const [, before, words, after] = IN_COLOUR.exec(line)!;
    // One that a colour parts is told without that.
    const plain = words.replace(new RegExp(COLOUR, 'g'), '');
    return { line, before, said: COMPARED.test(plain) ? plain : '', after };
  });
  const gone = lines.some((l) => l.said && saysAlone(l.said.slice(2), MASK) >= 0);
  for (const own of several) {
    const found = lines.flatMap((l) => {
      const words = l.said && own.find((one) => saysAlone(l.said.slice(2), one) >= 0);
      return words ? [{ l, words }] : [];
    });
    const others = gone && own.some((one) => knownApart(bareOf(one))) ? 1 : 0;
    if (new Set(found.map((f) => f.words)).size + others < 2) continue;
    for (const { l, words } of found) {
      const at = saysAlone(l.said.slice(2), words) + 2;
      l.said = l.said.slice(0, at) + MASK + l.said.slice(at + words.length);
      l.line = l.before + l.said + l.after;
    }
  }
  return lines.map((l) => l.line).join('\n');
}

/** The fewest letters of a beginning that are masked where a text was cut: fewer tell next to nothing. */
export const LEAST_CUT = 3;

/**
 * Letters as how a secret begins is compared: any white space as one space, the signs Playwright writes for
 * a line break and a tab too, and a sign without the `\` in front of it, as a text in quotes and a pattern
 * write one.
 */
const asBegun = (said: ReadBack): ReadBack =>
  readAs(said, /\\(?=[^\w\s])|[\s\u21b5\u21c6]+/g, (part) => (part === '\\' ? '' : ' ')) ?? said;
const begunAs = (text: string): string => asBegun({ text }).text;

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
 * What a value is known by where Playwright may have cut it: how it begins, one that looks written itself
 * (`50%41`) as a text read back has it too, and, where it begins with a number and a sign, how it goes on
 * after those (`7304-Farnok-1` is `-Farnok-1` in a locator it suggests).
 */
export const cutForms = (value: string): string[] => {
  const rest = value.replace(/^[\d.,]+(?=[^.,\w])/, '').trimStart();
  const past = rest !== value.trimStart() && rest.length >= LEAST_CUT ? [PAST + rest] : [];
  return [...new Set([value, readThrough(value), ...past].map(begunAs))];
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
/**
 * Whether some letters (`begunAs`) begin a secret. Where PlayBlocks cut the text, between two words of it:
 * `word`, the secret has to end a word there too; `sign`, what stands there is a sign as something writes it
 * (`&amp;`), which ends one in no other writing.
 */
type Begins = (words: string, at?: 'word' | 'sign') => boolean;

/** The fewest letters and digits, a digit among them, that a long value is known to begin with in groups. */
const LEAST_GROUP = 4;
/** The most signs that part two groups of a value. */
const GROUP_APART = 3;

/**
 * Of a text up to a cut, from where on it is how a long value begins in groups, as a page writes a card or a
 * key: from the start of a word on, whatever its case. One with the value's own signs in it is a word of the
 * page's (`item-2024`, where a secret is `item-2024-x7f3`): PlayBlocks cuts between two words.
 */
type InGroups = (cut: string) => number | undefined;

/** Whether some letters (`begunAs`) begin one of these values, each found by its first few; `inGroups` asks the long ones. */
export function beginningOf(values: readonly Masked[]): Begins & { inGroups: InGroups } {
  const by = new Map<string, { words: string; anyCase: boolean }[]>();
  const long = new Map<string, { letters: string; value: string }[]>();
  /** The letters of the longest of those: no more of a text is how one begins. */
  let most = 0;
  const put = <T>(map: Map<string, T[]>, key: string, one: T) => {
    const like = map.get(key);
    if (like) like.push(one);
    else map.set(key, [one]);
  };
  const first = (words: string) => words.slice(0, LEAST_CUT).toLowerCase();
  for (const { value, anyCase } of values) {
    for (const words of cutForms(value)) put(by, first(words), { words, anyCase });
    const letters = bareOf(value);
    if (!knownApart(letters)) continue;
    put(long, letters.slice(0, LEAST_GROUP), { letters, value: value.toLowerCase() });
    most = Math.max(most, letters.length);
  }
  const begins: Begins = (begun, at) =>
    !!by
      .get(first(begun))
      ?.some(
        ({ words, anyCase }) =>
          (anyCase ? words.toLowerCase().startsWith(begun.toLowerCase()) : words.startsWith(begun)) &&
          (at !== 'word' || WORD_END.test(words.charAt(begun.length)) || WORD_END.test(begun.slice(-1))),
      );
  const inGroups: InGroups = (cut) => {
    let found: number | undefined;
    let said = '';
    let apart = 0;
    for (let k = cut.length - 1; said.length < most && k >= 0 && apart <= GROUP_APART; k--) {
      if (!LETTER.test(cut[k])) {
        apart++;
        continue;
      }
      apart = 0;
      said = cut[k].toLowerCase() + said;
      if (LETTER.test(cut.charAt(k - 1)) || !/\p{N}/u.test(said)) continue;
      const own = cut.slice(k).toLowerCase().trimEnd();
      if (
        long
          .get(said.slice(0, LEAST_GROUP))
          ?.some((v) => v.letters.startsWith(said) && (own === said || !v.value.startsWith(own)))
      )
        found = k;
    }
    return found;
  };
  return Object.assign(begins, { inGroups });
}

/**
 * From where on the letters up to a cut are how a secret begins: as they are written, and as they were before
 * they were written into an address, markup or quotes, a sign that was cut in two left out.
 */
function begunIn(cut: string, begins: (words: string) => boolean, inGroups?: InGroups): number | undefined {
  const from = (said: ReadBack): number | undefined => {
    const { text, at } = asBegun(said);
    const groups = inGroups?.(text);
    for (let k = 0; k <= text.length - LEAST_CUT && k !== groups; k++)
      if (begins(text.slice(k))) return at ? at[k] : k;
    return groups !== undefined && at ? at[groups] : groups;
  };
  const whole: ReadBack = { text: cut };
  // The first of them: a line of one of several lines is a secret too, and stands in it.
  const found = [from(whole)];
  for (const read of [whole, ...readings(cut, true)]) {
    const said = withoutCutSign(read);
    if (said.text !== cut) found.push(from(said));
    // A form's address writes a space as `+`.
    if (said.text.includes('+')) found.push(from(spacesAsOne(said)));
  }
  return found.reduce((a, b) => (a === undefined || (b !== undefined && b < a) ? b : a), undefined);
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

/**
 * A text with how a secret begins masked wherever Playwright cut one: `begins` says of some letters whether one
 * does so, and `inGroups` of a text up to a cut from where on a long one does.
 */
export function maskCut(text: string, begins: Begins, inGroups?: InGroups): string {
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
    // Some languages write no spaces: there PlayBlocks cuts anywhere, but in no word of plain letters.
    const ends = !words || /[^!-~]$/.test(cut) ? undefined : WORD_END.test(cut.slice(-1)) ? 'sign' : 'word';
    const i = begunIn(cut, (said) => begins(said, ends), inGroups);
    if (i !== undefined) mask(start + i, at);
  }
  return done ? out + text.slice(done) : text;
}
