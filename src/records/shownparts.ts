// What the pages of one test made known of a secret in part: how it begins, where a page repeats it as it is
// typed, and the groups and cuts a field or an element shows it in. It is masked in what is that test's and
// nowhere else. Keys of one service begin alike: with `sec_live_` taken out of every test, all that is secret of
// another key would stand in clear beside it, and nobody would find that key once a later test tells of it. And a
// test that has no secret would lose words, styles and pictures to it.
import { type Begun, MASK, maskAll, maskedValues, WORD } from '../template/index.ts';
import type { StampedEvent, TextRow } from './events.ts';
import { hashSecret, partsAcross, ToldSecrets, type ToldValues } from './told.ts';

type Stretch = [from: number, to: number];
/** Where the values told of stand in a text. */
type Stretches = (text: string) => Stretch[];

/** The words of a text in which one of these stretches of it stands. */
const wordsAt = (text: string, found: Stretch[]): string[] =>
  found.length
    ? [...text.matchAll(WORD)]
        .filter(({ 0: word, index }) => found.some(([a, b]) => a < index + word.length && b > index))
        .map(([word]) => word)
    : [];

/** The words of some parts of a text, by where they stand, in which one of these values goes on past its part. */
const cutWords = (text: string, parts: Stretch[], found: Stretch[]): string[] =>
  parts.flatMap(([from, to]) =>
    wordsAt(
      text.slice(from, to),
      found
        .filter(([a, b]) => a < to && b > from && (a < from || b > to))
        .map(([a, b]): Stretch => [a - from, b - from]),
    ),
  );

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

/** The same of texts that follow each other on a page or in a window, in the letters a style draws too. */
export function cutInRow({ texts, drawn }: TextRow, stretches: Stretches): string[] {
  const parts = partsAcross(texts, stretches);
  const words = texts.flatMap((text, i) => wordsAt(text, parts[i]!));
  // Each letter stands where it was written, but where a style makes two of one (`ß`).
  return drawn && drawn.as.length === texts[drawn.at]!.length
    ? [...words, ...wordsAt(drawn.as, parts[drawn.at]!)]
    : words;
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
