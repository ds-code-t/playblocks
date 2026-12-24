// What the pages of one test made known of a secret in part: how it begins, where a page repeats it as it is
// typed, and the groups and cuts a field or an element shows it in. It is masked in what is that test's and
// nowhere else. Keys of one service begin alike: with `sec_live_` taken out of every test, all that is secret of
// another key would stand in clear beside it, and nobody would find that key once a later test tells of it. And a
// test that has no secret would lose words, styles and pictures to it.
import { type Begun, MASK, maskAll, maskedValues, WORD } from '../template/index.ts';
import type { StampedEvent } from './events.ts';
import { hashSecret, ToldSecrets, type ToldValues } from './told.ts';

type Stretch = [from: number, to: number];
/** Where the values told of stand in a text. */
type Stretches = (text: string) => Stretch[];

/** The words of some parts of a text, by where they stand, in which one of these values goes on past its part. */
const cutWords = (text: string, parts: Stretch[], found: Stretch[]): string[] =>
  parts.flatMap(([from, to]) => {
    const mine = found.filter(([a, b]) => a < to && b > from && (a < from || b > to));
    return mine.length
      ? [...text.slice(from, to).matchAll(WORD)]
          .map((m) => ({ word: m[0], at: from + m.index }))
          .filter(({ word, at }) => mine.some(([a, b]) => a < at + word.length && b > at))
          .map(({ word }) => word)
      : [];
  });

/** The words that a page's elements and the texts in them cut a value into, by its markup. */
export function cutInPage(html: string, stretches: Stretches): string[] {
  let text = '';
  const open: { name: string; from: number }[] = [];
  const parts: Stretch[] = [];
  for (const [said, close, name] of html.matchAll(/<(\/?)([a-z][\w:-]*)[^<>]*>|<[^<>]*>|[^<]+|</gi)) {
    if (name && !close) open.push({ name, from: text.length });
    else if (name) {
      // What is never closed (`<br>`) goes with what it stands in.
      const i = open.findLastIndex((e) => e.name === name);
      if (i < 0) continue;
      parts.push([open[i].from, text.length]);
      open.length = i;
    } else if (!said.startsWith('<')) {
      parts.push([text.length, text.length + said.length]);
      text += said;
    }
  }
  const found = stretches(text);
  return found.length ? cutWords(text, parts, found) : [];
}

/** The same of texts of which one stands in another, as those of elements one inside another do. */
export function cutInTexts(texts: string[], stretches: Stretches): string[] {
  const each = [...new Set(texts)];
  return each.flatMap((whole) => {
    const found = stretches(whole);
    if (!found.length) return [];
    const parts = each.flatMap((part) => {
      const at: Stretch[] = [];
      if (part.trim().length >= 3 && part.length < whole.length)
        for (let i = whole.indexOf(part); i >= 0; i = whole.indexOf(part, i + 1))
          at.push([i, i + part.length]);
      return at;
    });
    return cutWords(whole, parts, found);
  });
}

export class ShownParts {
  readonly told = new ToldSecrets();
  /** How a value begins that this process knows itself: it is found in groups and between tags too. */
  readonly #begun = new Map<string, Begun>();
  /** The words a page cut a value into, by hash: each is one whole, whatever part of it is known by itself. */
  readonly #cut = new Set<string>();

  learn(e: Partial<StampedEvent>): void {
    const told = e as Partial<ToldValues>;
    this.told.add(told);
    if (!told.sums?.length) for (const hash of told.hashes ?? []) this.#cut.add(hash);
    const { of, least } = (e.begun ?? {}) as { of?: string; least: number };
    if (of)
      for (const { value, anyCase } of maskedValues())
        if (hashSecret(value) === of)
          this.#begun.set(value, {
            value,
            anyCase,
            least: Math.min(least, this.#begun.get(value)?.least ?? least),
          });
  }

  /** A text of the test, its whole values masked by now, without these. */
  maskIn(text: string): string {
    const without = this.#cut.size
      ? text.replace(WORD, (word) => (this.#cut.has(hashSecret(word)) ? MASK : word))
      : text;
    return this.told.maskIn(this.#begun.size ? maskAll(without, [], [...this.#begun.values()]) : without);
  }
}
