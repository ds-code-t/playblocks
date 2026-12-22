// How a worker tells the reporter, another process, which values are secrets, in the run's own files:
// never the value, but its hash, its length and a quick sum of its letters, all under a key of the run
// that is written nowhere. With the hash a word is known; with the length and the sum a value is found
// wherever it stands in a text (`Your code is Kv7-abc.`), the hash asked only where the sum is right.
import { createHash, createHmac } from 'node:crypto';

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

/** The values a worker told of. */
export class ToldSecrets {
  readonly #hashes = new Set<string>();
  readonly #sums = new Map<number, Set<number>>();
  /** The lengths told of, the longest first, with what a letter counts for as it leaves a stretch of that length. */
  #lengths?: { by: number; all: [length: number, leaves: number, sums: Set<number>][] };

  get size(): number {
    return this.#hashes.size;
  }

  clear(): void {
    this.#hashes.clear();
    this.#sums.clear();
    this.#lengths = undefined;
  }

  add(hashes: string[] = [], sums: [length: number, sum: number][] = []): void {
    for (const h of hashes) this.#hashes.add(h);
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
