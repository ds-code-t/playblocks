// How a worker tells the reporter, another process, which values are secrets, in the run's own files:
// never the value, but its hash, its length and a quick sum of its letters, all under a key of the run
// that is written nowhere. With the hash a word is known; with the length and the sum a value is found
// wherever it stands in a text (`Your code is Kv7-abc.`), the hash asked only where the sum is right. How
// it begins is told by a few hashes more, for what Playwright cut in its middle (`maskCut`).
import { createHash, createHmac } from 'node:crypto';
import { cutForms, decoded, LEAST_CUT, MASK, maskCut, WORD } from '../template/index.ts';

/**
 * The run's own key for what is told of secrets, made by the reporter and handed to its workers. It is
 * written nowhere, so a hash left in an events file tells nobody the value, however short.
 */
export const RUN_KEY = 'PLAYBLOCKS_RUN_KEY';

export function hashSecret(value: string): string {
  return createHmac('sha256', process.env[RUN_KEY] ?? '')
    .update(value)
    .digest('hex')
    .slice(0, 24);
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

/** A value's length and the quick sum of its letters. */
export function sumOf(value: string): [length: number, sum: number] {
  const by = factorNow();
  let sum = 0;
  for (let i = 0; i < value.length; i++) sum = (Math.imul(sum, by) + value.charCodeAt(i)) | 0;
  return [value.length, sum];
}

/** Of how many letters a value's beginnings are told: a longer one is known by the longest of them in it. */
const BEGINNINGS = Array.from({ length: 9 }, (_, i) => LEAST_CUT * 2 ** i);

/** Values told to the reporter: the hashes of their words, of each value as a whole its length and sum, and how it begins. */
export interface ToldValues {
  hashes: string[];
  sums: [length: number, sum: number][];
  /** The same of those with white space in them, each as one space. */
  spaced?: [length: number, sum: number][];
  beginnings?: string[];
}

/** How a value begins, and how it goes on after a number, as hashes. */
export function beginningsOf(value: string): string[] {
  return cutForms(value).flatMap((words) =>
    BEGINNINGS.filter((n) => n < words.length).map((n) => hashSecret(words.slice(0, n))),
  );
}

/** A colour's code in a text for a terminal. */
const COLOUR = /\u001b\[[\d;]*m/g;

/** What parts a word: the signs of an address, and white space as a text in quotes writes it (`\n`). */
const PARTS = /(\\[nrtfv]|[&?#/:@])/;

/** White space as a page breaks a text over lines, and as a message writes that. */
const SPACED = /(?:[\s\u21b5\u21c6]|\\+[nrtfv])+/g;

/** Values by their lengths, each with the quick sum of its letters. */
class Sums {
  readonly #of = new Map<number, Set<number>>();
  #lengths?: { by: number; all: [length: number, leaves: number, sums: Set<number>][] };

  get empty(): boolean {
    return !this.#of.size;
  }

  clear(): void {
    this.#of.clear();
    this.#lengths = undefined;
  }

  add(told: [length: number, sum: number][]): void {
    for (const [n, sum] of told) {
      const of = this.#of.get(n);
      if (of) of.add(sum);
      else {
        this.#of.set(n, new Set([sum]));
        this.#lengths = undefined;
      }
    }
  }

  /** The lengths told of, the longest first, with what a letter counts for as it leaves a stretch of that length. */
  byLength(by: number): [length: number, leaves: number, sums: Set<number>][] {
    if (this.#lengths?.by !== by) {
      const all = [...this.#of].sort((a, b) => b[0] - a[0]);
      this.#lengths = {
        by,
        all: all.map(([n, sums]) => {
          let leaves = 1;
          for (let i = 1; i < n; i++) leaves = Math.imul(leaves, by);
          return [n, leaves, sums];
        }),
      };
    }
    return this.#lengths.all;
  }

  /** Where these values stand in a text, the longest first and none over another; `has` asks a stretch its hash. */
  foundIn(text: string, has: (value: string) => boolean): [from: number, to: number][] {
    const by = factorNow();
    const found: [from: number, to: number][] = [];
    for (const [n, leaves, sums] of this.byLength(by)) {
      if (n > text.length) continue;
      let [, sum] = sumOf(text.slice(0, n));
      for (let at = 0; ; at++) {
        const end = at + n;
        if (sums.has(sum) && found.every(([from, to]) => end <= from || at >= to) && has(text.slice(at, end)))
          found.push([at, end]);
        if (end >= text.length) break;
        sum -= Math.imul(text.charCodeAt(at), leaves);
        sum = (Math.imul(sum, by) + text.charCodeAt(end)) | 0;
      }
    }
    return found.sort((a, b) => a[0] - b[0]);
  }
}

/** A text with some stretches of it replaced. */
function replaced(text: string, found: [from: number, to: number][], as: string): string {
  let out = '';
  let from = 0;
  for (const [at, end] of found) {
    out += text.slice(from, at) + as;
    from = end;
  }
  return from ? out + text.slice(from) : text;
}

/** The values a worker told of. */
export class ToldSecrets {
  readonly #hashes = new Set<string>();
  readonly #beginnings = new Set<string>();
  /** Which first letters were asked for, and whether a value has them: a text asks for the same ones many times. */
  readonly #first = new Map<string, boolean>();
  readonly #sums = new Sums();
  /** Those with white space in them, each as one space: a page may break one over lines. */
  readonly #spaced = new Sums();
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
    this.#first.clear();
    this.#sums.clear();
    this.#spaced.clear();
  }

  add({ hashes = [], sums = [], spaced = [], beginnings = [] }: Partial<ToldValues>): void {
    if (hashes.some((h) => !this.#hashes.has(h)) || beginnings.some((h) => !this.#beginnings.has(h)))
      this.#learned++;
    for (const h of hashes) this.#hashes.add(h);
    for (const h of beginnings) this.#beginnings.add(h);
    if (beginnings.length) this.#first.clear();
    this.#sums.add(sums);
    this.#spaced.add(spaced);
  }

  has(value: string): boolean {
    return this.#hashes.has(hashSecret(value));
  }

  /** Whether one of the values begins so. */
  #begins(words: string): boolean {
    const told = (n: number) => this.#beginnings.has(hashSecret(words.slice(0, n)));
    const first = words.slice(0, LEAST_CUT);
    let known = this.#first.get(first);
    if (known === undefined) {
      if (this.#first.size > 10_000) this.#first.clear();
      this.#first.set(first, (known = told(LEAST_CUT)));
    }
    return known && told(BEGINNINGS.findLast((n) => n <= words.length)!);
  }

  /**
   * A text with each of the values masked: wherever it stands (`Your code is Kv7-abc.`, `CodeKv7-abc`),
   * how it begins where Playwright cut it, and each word of one that stands by itself (an address told
   * without its `https://`), as a part of an address (`?token=…&page=2`), as it was before it was
   * written into one, or next to a line break written as `\n`. Each part of this takes time by the text's
   * length alone, a text of one word too.
   */
  maskIn(text: string): string {
    if (!this.size) return text;
    const out = this.#maskPlain(text);
    if (!out.includes('\u001b')) return out;
    // Where the runner compares two texts it marks what differs in colours, in the middle of a word too:
    // one that holds a secret so is told without them.
    const plain = out.replace(COLOUR, '');
    const masked = this.#maskPlain(plain);
    return masked === plain ? out : masked;
  }

  #maskPlain(text: string): string {
    let out = this.replaceIn(text, MASK);
    if (!this.#spaced.empty && out.search(SPACED) >= 0) out = this.#maskSpaced(out);
    if (out.includes('%'))
      out = out.replace(/\S+/g, (address) => {
        const plain = decoded(address);
        const masked = plain === address ? address : this.replaceIn(plain, MASK);
        return masked === plain ? address : masked;
      });
    const known = (word: string) => {
      const plain = decoded(word);
      return this.has(word) || (plain !== word && this.has(plain));
    };
    // Of one cut between two words each word is known by itself.
    return maskCut(out, (words, whole) => !whole && this.#begins(words)).replace(WORD, (word) =>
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

  /** A text with each value of several words in it masked, whatever white space parts them there. */
  #maskSpaced(text: string): string {
    // With one space for each run of it, and where each of the letters stood.
    const at: number[] = [];
    let said = '';
    let from = 0;
    const take = (to: number) => {
      for (let i = from; i < to; i++) at.push(i);
      said += text.slice(from, to);
    };
    for (const m of text.matchAll(SPACED)) {
      take(m.index);
      at.push(m.index);
      said += ' ';
      from = m.index + m[0].length;
    }
    take(text.length);
    const found = this.#spaced.foundIn(said, (value) => this.has(value));
    return replaced(
      text,
      found.map(([a, b]) => [at[a], at[b - 1] + 1]),
      MASK,
    );
  }

  /** A text with each of the values in it replaced, the longest first, whatever stands beside it. */
  replaceIn(text: string, as: string): string {
    return replaced(
      text,
      this.#sums.foundIn(text, (value) => this.has(value)),
      as,
    );
  }
}
