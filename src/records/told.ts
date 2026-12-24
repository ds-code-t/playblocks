// How a worker tells the reporter, another process, which values are secrets, in the run's own files:
// never the value, but its hash, its length and a quick sum of its letters, all under a key of the run
// that is written nowhere. With the hash a word is known; with the length and the sum a value is found
// wherever it stands in a text (`Your code is Kv7-abc.`), the hash asked only where the sum is right, and
// where a file writes it another way, in the text read back (`readings`). How it begins is told by a few
// hashes more, for what Playwright cut in its middle (`maskCut`).
import { createHash, createHmac } from 'node:crypto';
import {
  apartAt,
  asSeen,
  bareIn,
  bareOf,
  cutForms,
  decoded,
  fieldsAcross,
  knownApart,
  LEAST_CUT,
  MASK,
  maskCut,
  mayTouch,
  packedIn,
  type ReadBack,
  readings,
  readThrough,
  spacesAsOne,
  spacesLeftOut,
  WORD,
} from '../template/index.ts';
import { toPosix } from './paths.ts';

/**
 * The run's own key for what is told of secrets, made by the reporter and handed to its workers. It is
 * written nowhere, so a hash left in an events file tells nobody the value, however short.
 */
export const RUN_KEY = 'PLAYBLOCKS_RUN_KEY';

/** A value's hash, its quick sum in front: of thousands of words the hash is asked only where that is right. */
export function hashSecret(value: string): string {
  const hash = createHmac('sha256', process.env[RUN_KEY] ?? '')
    .update(value)
    .digest('hex')
    .slice(0, 24);
  return `${quickOf(value, factorNow())} ${hash}`;
}

let factor: { key: string; by: number } | undefined;
/** What each letter's place counts for in a sum (of 32 bits): an odd number, the run's own. */
function factorNow(): number {
  const key = process.env[RUN_KEY] ?? '';
  if (factor?.key !== key) {
    const hash = createHash('sha256').update(`sum ${key}`).digest('hex');
    factor = { key, by: Number.parseInt(hash.slice(0, 8), 16) | 1 };
  }
  return factor.by;
}

/** As many marks as the low 16 bits of a sum say. */
const LOW = 0xffff;

/** The low end of a value's sum. */
function quickOf(value: string, by: number): number {
  let sum = 0;
  for (let i = 0; i < value.length; i++) sum = (Math.imul(sum, by) + value.charCodeAt(i)) | 0;
  return sum & LOW;
}

/** Of how many letters of a value the first sum is: a text is looked through for that one alone. */
const FIRST = 3;

/** How a value is found in a text: its length, the quick sum of its letters, and that of the first of them. */
type ToldSum = [length: number, sum: number, first: number];
function sumOf(value: string): ToldSum {
  const by = factorNow();
  let sum = 0;
  let first = 0;
  for (let i = 0; i < value.length; i++) {
    sum = (Math.imul(sum, by) + value.charCodeAt(i)) | 0;
    if (i < FIRST) first = sum;
  }
  return [value.length, sum, first];
}

/** Of how many letters a value's beginnings are told: a longer one is known by the longest of them in it. */
const BEGINNINGS = Array.from({ length: 9 }, (_, i) => LEAST_CUT * 2 ** i);

/** Values told to the reporter: the hashes of their words, of each value as a whole its length and sums, and how it begins. */
export interface ToldValues {
  hashes: string[];
  sums: ToldSum[];
  /** The same of those with white space in them, their words parted by one space each. */
  spaced?: ToldSum[];
  /** The same of those whose words may touch (`mayTouch`), with nothing between them. */
  touching?: ToldSum[];
  beginnings?: string[];
  /** The letters and digits of each value alone, their case aside: how a code's boxes hold it together. */
  letters?: ToldValues;
  /** Of letters alone, the sums of those that are the value however a text parts them (`knownApart`). */
  apart?: ToldSum[];
}

/** The most letters a value is known by alone: nobody parts a whole reply in groups. */
const MOST_APART = 200;
/** How much of a text is looked through for those at a time, and how far on into the next, where one may end. */
const PIECE = 1 << 20;
const OVERLAP = 1 << 12;

/** Of values, their letters and digits alone (`ToldValues.letters`): fewer than four stand in two fields by chance. */
export function lettersToldOf(values: readonly string[]): ToldValues {
  const letters = [...new Set(values.map(bareOf))].filter((v) => v.length >= 4);
  const { hashes, sums } = toldOf(letters);
  const apart = letters.filter((v) => knownApart(v) && v.length <= MOST_APART);
  return { hashes, sums, ...(apart.length ? { apart: apart.map(sumOf) } : {}) };
}

/** How a value begins, and how it goes on after a number, as hashes. */
export function beginningsOf(value: string): string[] {
  return cutForms(value).flatMap((words) =>
    BEGINNINGS.filter((n) => n < words.length).map((n) => hashSecret(words.slice(0, n))),
  );
}

/** Values as the reporter is told of them: it finds each wherever it stands, and each of the `words` by itself. */
export function toldOf(told: readonly string[], words = told): ToldValues {
  // One that looks written itself (`50%41`) as a text read back has it too, but for a sign or two; and an
  // address writes a `\` in its path as `/`.
  const read = told
    .flatMap((v) => [readThrough(v), ...(v.includes('\\') ? [toPosix(v)] : [])])
    .filter((v) => v.length >= LEAST_CUT);
  const values = [...new Set([...told, ...read])];
  const several = values.filter((v) => /\s/.test(v));
  const spaced = several.filter((v) => !mayTouch(v)).map((v) => spacesAsOne({ text: v }).text);
  const touching = several.filter(mayTouch).map((v) => spacesLeftOut({ text: v }).text);
  return {
    hashes: [...new Set([...values, ...words, ...spaced, ...touching])].map(hashSecret),
    sums: values.map(sumOf),
    ...(spaced.length ? { spaced: spaced.map(sumOf) } : {}),
    ...(touching.length ? { touching: touching.map(sumOf) } : {}),
  };
}

/** A value and each of its words of 3 or more characters. */
export const wordsOf = (value: string): string[] => [value, ...(value.match(WORD) ?? [])];

/** A colour's code in a text for a terminal. */
const COLOUR = /\u001b\[[\d;]*m/g;

/** What parts a word: the signs of an address, the spaces it writes, and those and the `\` of a text in quotes. */
const PARTS = /(\\+[nrtfv]?|%20|[&?#/:@+])/;

/** Hashes (`hashSecret`), asked of a text only where one of them has its quick sum. */
class Hashes {
  readonly #all = new Set<string>();
  readonly #quick = new Uint8Array(LOW + 1);
  /** Read once for all: a hash is told under the run's own key. */
  #by = 0;

  get size(): number {
    return this.#all.size;
  }

  clear(): void {
    this.#all.clear();
    this.#quick.fill(0);
  }

  /** Whether one of these is new. */
  add(told: readonly string[]): boolean {
    const had = this.#all.size;
    if (told.length) this.#by = factorNow();
    for (const hash of told) {
      this.#all.add(hash);
      this.#quick[Number.parseInt(hash, 10)] = 1;
    }
    return this.#all.size > had;
  }

  has(value: string): boolean {
    return this.#quick[quickOf(value, this.#by)] === 1 && this.#all.has(hashSecret(value));
  }
}

/** Values by their lengths, each with the quick sum of its letters. */
class Sums {
  readonly #of = new Map<number, Set<number>>();
  /** A mark for how each value begins, by the low end of its first sum: nearly every place of a text is told apart by it. */
  #marks = new Uint8Array(LOW + 1);
  #by = 0;

  get empty(): boolean {
    return !this.#of.size;
  }

  clear(): void {
    this.#of.clear();
    this.#marks = new Uint8Array(LOW + 1);
  }

  add(told: ToldSum[]): void {
    if (told.length) this.#by = factorNow();
    for (const [n, sum, first] of told) {
      this.#of.set(n, (this.#of.get(n) ?? new Set()).add(sum));
      this.#marks[first & LOW] = 1;
    }
  }

  /** Where these values stand in a text, the longest first and none over another; `has` asks a stretch its hash. */
  foundIn(
    text: string,
    has: (value: string, from: number, to: number) => boolean,
  ): [from: number, to: number][] {
    if (this.empty) return [];
    const by = this.#by;
    /** The sum of all letters up to each place, which gives that of any stretch between two. */
    const upTo = new Int32Array(text.length + 1);
    for (let i = 0; i < text.length; i++) upTo[i + 1] = (Math.imul(upTo[i], by) + text.charCodeAt(i)) | 0;
    const lengths = [...this.#of].sort((a, b) => b[0] - a[0]);
    const shifts = lengths.map(([n]) => shiftOf(by, n));
    const least = Math.min(FIRST, lengths.at(-1)![0]);
    const shift = shiftOf(by, FIRST);
    const maybe: [from: number, to: number][] = [];
    for (let at = 0; at + least <= text.length; at++) {
      // One of fewer letters is all there is of it.
      if (least === FIRST && !this.#marks[(upTo[at + FIRST] - Math.imul(upTo[at], shift)) & LOW]) continue;
      for (let i = 0; i < lengths.length; i++) {
        const [n, sums] = lengths[i];
        if (at + n <= text.length && sums.has((upTo[at + n] - Math.imul(upTo[at], shifts[i])) | 0))
          maybe.push([at, at + n]);
      }
    }
    const found: [from: number, to: number][] = [];
    for (const [at, end] of maybe.sort((a, b) => b[1] - b[0] - (a[1] - a[0])))
      if (found.every(([from, to]) => end <= from || at >= to) && has(text.slice(at, end), at, end))
        found.push([at, end]);
    return found;
  }
}

/** What a letter counts for, so many letters on. */
function shiftOf(by: number, letters: number): number {
  let shift = 1;
  for (let i = 0; i < letters; i++) shift = Math.imul(shift, by);
  return shift;
}

/** A text with some stretches of it replaced, those that share a letter as one. */
export function replaced(text: string, found: [from: number, to: number][], as: string): string {
  let out = '';
  let from = 0;
  for (const [at, end] of found.sort((a, b) => a[0] - b[0])) {
    if (at >= from) out += text.slice(from, at) + as;
    from = Math.max(from, end);
  }
  return from ? out + text.slice(from) : text;
}

/**
 * What each of some texts that follow each other has of the values cut between them: where these stand in the
 * whole is told by `stretches`, and one that stands in one text alone is masked as any is.
 */
export function partsAcross(
  texts: readonly string[],
  stretches: (whole: string) => [from: number, to: number][],
): [from: number, to: number][][] {
  let at = 0;
  const placed = texts.map((text) => {
    const from = at;
    at += text.length;
    return { from, to: at };
  });
  const cut = stretches(texts.join('')).filter(([a, b]) => !placed.some((t) => t.from <= a && b <= t.to));
  return placed.map(({ from, to }) =>
    cut
      .filter(([a, b]) => a < to && b > from)
      .map(([a, b]) => [Math.max(a, from) - from, Math.min(b, to) - from]),
  );
}

/** The values a worker told of. */
export class ToldSecrets {
  readonly #hashes = new Hashes();
  readonly #beginnings = new Hashes();
  readonly #sums = new Sums();
  /** Those with white space in them, their words parted by one space each: a page may break one over lines. */
  readonly #spaced = new Sums();
  /** Those whose words may touch, with nothing between them: a page's text has them so where a block parts them. */
  readonly #touching = new Sums();
  /** The letters and digits of each alone. */
  #letters?: ToldSecrets;
  /** Where this is of letters alone: those that are the value however a text parts them. */
  readonly #apart = new Sums();
  #learned = 0;

  get size(): number {
    return this.#hashes.size;
  }

  /** How often something new was told: a text masked since the last of them holds none of it. */
  get learned(): number {
    return this.#learned;
  }

  clear(): void {
    this.#hashes.clear();
    this.#beginnings.clear();
    this.#sums.clear();
    this.#spaced.clear();
    this.#touching.clear();
    this.#letters = undefined;
    this.#apart.clear();
  }

  add(told: Partial<ToldValues>): void {
    const { hashes = [], sums = [], spaced = [], touching = [], beginnings = [], letters, apart = [] } = told;
    const more = [this.#hashes.add(hashes), this.#beginnings.add(beginnings)];
    if (more.includes(true)) this.#learned++;
    this.#sums.add(sums);
    this.#spaced.add(spaced);
    this.#touching.add(touching);
    this.#apart.add(apart);
    if (letters) (this.#letters ??= new ToldSecrets()).add(letters);
  }

  has(value: string): boolean {
    return this.#hashes.has(value);
  }

  /** Whether one of the values begins so, or is this. */
  begins(words: string): boolean {
    if (words.length < LEAST_CUT) return false;
    const told = (n: number) => this.#beginnings.has(words.slice(0, n));
    return told(LEAST_CUT) && told(BEGINNINGS.findLast((n) => n <= words.length)!);
  }

  /**
   * A text with each of the values masked: wherever it stands (`Your code is Kv7-abc.`, `CodeKv7-abc`),
   * however a file writes it, how it begins where Playwright cut it, and each word of one that stands by
   * itself (an address told without its `https://`), as a part of an address (`?token=…&page=2`), or next
   * to a line break written as `\n`. Each part of this takes time by the text's length alone, a text of one
   * word too.
   */
  maskIn(text: string): string {
    if (!this.size && !this.#letters) return text;
    const whole = this.#inColours(text, (t) => this.replaceIn(t, MASK));
    return this.#inColours(whole, (t) => this.#maskWords(t));
  }

  /**
   * Where the runner compares two texts it marks what differs in colours, in the middle of a word and line
   * by line: a text where one parts what is masked is told without them.
   */
  #inColours(text: string, mask: (text: string) => string): string {
    const out = mask(text);
    if (!text.includes('\u001b')) return out;
    const plain = mask(text.replace(COLOUR, ''));
    return plain === out.replace(COLOUR, '') ? out : plain;
  }

  /** A text without the words and the beginnings of the values: each is masked where it stands whole by now. */
  #maskWords(text: string): string {
    const known = (word: string) => {
      const plain = decoded(word);
      return this.has(word) || (plain !== word && this.has(plain));
    };
    // Of one cut between two words each word is known by itself.
    return maskCut(text, (words, at) => !at && this.begins(words)).replace(WORD, (word) =>
      known(word)
        ? MASK
        : PARTS.test(word)
          ? word
              .split(PARTS)
              .map((part) => (part.length > 2 && known(part) ? MASK : part))
              .join('')
          : word,
    );
  }

  /** Whether a text was cut in one of the values, with so many letters of it or more in front of the `…`. */
  cutIn(text: string, least: number): boolean {
    let cut = false;
    maskCut(text, (words) => words.length >= least && this.begins(words) && (cut = true));
    return cut;
  }

  /** Which fields in a row hold one of the values together, a group or a letter of it in each. */
  acrossFields(fields: readonly string[]): number[] {
    const letters = this.#letters;
    if (!letters) return [];
    return [...fieldsAcross(fields, (row) => letters.stretchesIn(row).map((at) => [...at, ''])).keys()];
  }

  /** A text with each of the values in it replaced, whatever stands beside it. */
  replaceIn(text: string, as: string): string {
    return replaced(text, this.stretchesIn(text), as);
  }

  /**
   * Where the values stand in a text, the longest first: as they are, with other white space between their
   * words or, in a longer one, none, as an address, markup, a text in quotes or base64 writes them, with what
   * nobody sees between their letters, and a long one in other groups or in capitals.
   */
  stretchesIn(text: string): [from: number, to: number][] {
    const has = (value: string) => this.has(value);
    const found: [from: number, to: number][] = [];
    /** What was found where: read on, a value that ends with a `'` takes the quote behind it for its own. */
    const known = new Set<string>();
    const add = (stretches: [from: number, to: number][], { text: said, at }: ReadBack) => {
      for (const [from, to] of stretches) {
        const start = at ? at[from] : from;
        const value = `${start} ${said.slice(from, to)}`;
        if (known.has(value)) continue;
        known.add(value);
        found.push([start, at ? at[to] : to]);
      }
    };
    const look = (said: ReadBack) => {
      add(this.#sums.foundIn(said.text, has), said);
      if (!this.#spaced.empty) {
        const one = spacesAsOne(said);
        add(this.#spaced.foundIn(one.text, has), one);
      }
      if (this.#touching.empty) return;
      const { text: close, at } = spacesLeftOut({ text: said.text });
      // What stands after the last letter is no part of it.
      for (const [from, to] of this.#touching.foundIn(close, has))
        add([at ? [at[from], at[to - 1] + 1] : [from, to]], said);
    };
    for (const said of [{ text }, ...readings(text)]) {
      look(said);
      const seen = asSeen(said);
      if (seen) look(seen);
      add(this.#letters?.apartIn(said.text) ?? [], said);
      for (const { from, to, said: unpacked } of packedIn(said.text))
        if (this.stretchesIn(unpacked).length) add([[from, to]], said);
    }
    return found;
  }

  /** Of letters alone (`ToldValues.letters`): where a text has those of a long value, in whatever case and groups. */
  apartIn(text: string): [from: number, to: number][] {
    const found: [from: number, to: number][] = [];
    if (this.#apart.empty) return found;
    // A long text is read piece by piece, so what is kept of its letters takes little room.
    for (let from = 0; from < text.length; from += PIECE) {
      const piece = text.length > PIECE ? text.slice(from, from + PIECE + OVERLAP) : text;
      if (!/\p{N}/u.test(piece)) continue;
      const bare = bareIn(piece);
      const has = (value: string, a: number, b: number) => !!apartAt(piece, bare, a, b) && this.has(value);
      for (const [a, b] of this.#apart.foundIn(bare.letters, has)) {
        const [at, end] = apartAt(piece, bare, a, b)!;
        found.push([from + at, from + end]);
      }
    }
    return found;
  }
}
