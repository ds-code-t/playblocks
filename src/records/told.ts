// How a worker tells the reporter, another process, which values are secrets, in the run's own files:
// never the value, but its hash, its length and a quick sum of its letters, all under a key of the run
// that is written nowhere. With the hash a word is known; with the length and the sum a value is found
// wherever it stands in a text (`Your code is Kv7-abc.`), the hash asked only where the sum is right. How
// it begins is told by a few hashes more, for what Playwright cut in its middle (`maskCut`).
import { createHash, createHmac } from 'node:crypto';
import { begunAs, LEAST_CUT, MASK, maskCut, WORD } from '../template/index.ts';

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

/** How a value begins, as hashes. */
export function beginningsOf(value: string): string[] {
  const words = begunAs(value);
  return BEGINNINGS.filter((n) => n < words.length).map((n) => hashSecret(words.slice(0, n)));
}

/** A word of an address as it was before it was written into one. */
const decoded = (word: string): string =>
  word.replace(/(?:%[\da-f]{2})+/gi, (bytes) => {
    try {
      return decodeURIComponent(bytes);
    } catch {
      return bytes;
    }
  });

/** What parts a word: the signs of an address, and white space as a text in quotes writes it (`\n`). */
const PARTS = /(\\[nrtfv]|[&?#/:@])/;

/** The values a worker told of. */
export class ToldSecrets {
  readonly #hashes = new Set<string>();
  readonly #beginnings = new Set<string>();
  /** Which first letters were asked for, and whether a value has them: a text asks for the same ones many times. */
  readonly #first = new Map<string, boolean>();
  readonly #sums = new Map<number, Set<number>>();
  /** The lengths told of, the longest first, with what a letter counts for as it leaves a stretch of that length. */
  #lengths?: { by: number; all: [length: number, leaves: number, sums: Set<number>][] };

  get size(): number {
    return this.#hashes.size;
  }

  clear(): void {
    this.#hashes.clear();
    this.#beginnings.clear();
    this.#first.clear();
    this.#sums.clear();
    this.#lengths = undefined;
  }

  add(hashes: string[] = [], sums: [length: number, sum: number][] = [], beginnings: string[] = []): void {
    for (const h of hashes) this.#hashes.add(h);
    for (const h of beginnings) this.#beginnings.add(h);
    if (beginnings.length) this.#first.clear();
    for (const [n, sum] of sums) {
      const of = this.#sums.get(n);
      if (of) of.add(sum);
      else {
        this.#sums.set(n, new Set([sum]));
        this.#lengths = undefined;
      }
    }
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
    let out = this.replaceIn(text, MASK);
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
    return maskCut(out, (words) => this.#begins(words)).replace(WORD, (word) =>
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

  #byLength(by: number): [length: number, leaves: number, sums: Set<number>][] {
    if (this.#lengths?.by !== by) {
      const all = [...this.#sums].sort((a, b) => b[0] - a[0]);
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

  /** A text with each of the values in it replaced, the longest first, whatever stands beside it. */
  replaceIn(text: string, as: string): string {
    const by = factorNow();
    const found: [from: number, to: number][] = [];
    for (const [n, leaves, sums] of this.#byLength(by)) {
      if (n > text.length) continue;
      let [, sum] = sumOf(text.slice(0, n));
      for (let at = 0; ; at++) {
        const end = at + n;
        if (
          sums.has(sum) &&
          found.every(([from, to]) => end <= from || at >= to) &&
          this.has(text.slice(at, end))
        )
          found.push([at, end]);
        if (end >= text.length) break;
        sum -= Math.imul(text.charCodeAt(at), leaves);
        sum = (Math.imul(sum, by) + text.charCodeAt(end)) | 0;
      }
    }
    if (!found.length) return text;
    let out = '';
    let from = 0;
    for (const [at, end] of found.sort((a, b) => a[0] - b[0])) {
      out += text.slice(from, at) + as;
      from = end;
    }
    return out + text.slice(from);
  }
}
