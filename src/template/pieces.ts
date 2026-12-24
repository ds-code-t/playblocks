// A masked value that a page shows in pieces: `Sek<b>ret</b>-W9x` is one word to a person and three
// texts to whoever reads the page, and no mask finds the value in any of them. So the texts are looked
// at in a row, as they stand on the page, and each loses its part.
import { WORDS } from './apart.ts';
import { bareOf, goesOn, type Hidden, knownApart, MASK, mayTouch } from './masking.ts';
import { maskedBeginnings, maskedValues } from './resolve.ts';
import { seenLetters } from './written.ts';

/**
 * The words of a text a secret is looked for by, three characters or more, where only their hashes are
 * known (the reporter, in another process). The `…` where a text was cut is no letter of the word before it, nor are the
 * signs Playwright writes for a line break and a tab.
 */
export const WORD = /[^\s"'`<>()[\]{},;=\u2026\u21b5\u21c6]{3,}/g;

/** A stretch of a text: from, and up to, and the letters of the masked value it shows. */
type Stretch = [from: number, to: number, value: string];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/** Letters as a page shows them: white space is any white space, and none where the words may touch. */
const shownAs = (value: string) =>
  value
    .split(/\s+/)
    .map(escapeRe)
    .join(mayTouch(value) ? '\\s*' : '\\s+');

/**
 * Where a page's text shows a masked value, whole or (where a page repeats one) how it begins; `drawn`:
 * the text is as it is drawn, where a style may show other letters (capitals). With `only`, one of these, and how
 * one of them begins that says so (`least`).
 */
export function maskedStretches(said: string, drawn = false, only?: readonly Hidden[]): Stretch[] {
  // Between its letters may stand what nobody sees: found without it, told by where they stood.
  const { text, at } = seenLetters(said);
  if (at)
    return maskedStretches(text, drawn, only).map(([from, to, value]) => [at[from], at[to - 1] + 1, value]);
  const found: Stretch[] = [];
  const either = <T extends { anyCase: boolean }>(m: T) => ({ ...m, anyCase: drawn || m.anyCase });
  const begun = only
    ? only.flatMap(({ least, ...m }) => (least ? [{ ...m, least }] : []))
    : maskedBeginnings();
  for (const { value, anyCase } of (only ?? maskedValues()).map(either))
    if (!anyCase && !/\s/.test(value))
      for (let at = text.indexOf(value); at >= 0; at = text.indexOf(value, at + value.length))
        found.push([at, at + value.length, value]);
    else
      for (const m of text.matchAll(new RegExp(shownAs(value), anyCase ? 'gi' : 'g')))
        found.push([m.index, m.index + m[0].length, value]);
  for (const { value, anyCase, least } of begun.map(either)) {
    const same = (a: string, b: string) => (anyCase ? a.toLowerCase() === b.toLowerCase() : a === b);
    const apart = knownApart(bareOf(value));
    for (const m of text.matchAll(new RegExp(shownAs(value.slice(0, least)), anyCase ? 'gi' : 'g'))) {
      let end = m.index + m[0].length;
      let many = least;
      while (many < value.length && end < text.length && same(text[end], value[many])) {
        many++;
        end++;
      }
      // A long one goes on in groups (`4539 148`).
      const to = apart ? goesOn(text, value, many, end, anyCase ? 'yi' : 'y').end : end;
      found.push([m.index, to, to > end ? text.slice(m.index, to) : value.slice(0, end - m.index)]);
    }
  }
  return found;
}

/** Each text's own stretches of the masked values that texts in a row show together, one cut between them. */
function cut(texts: string[], drawn: boolean): Stretch[][] {
  const starts: number[] = [];
  let whole = '';
  for (const t of texts) {
    starts.push(whole.length);
    whole += t;
  }
  const all = maskedStretches(whole, drawn);
  return texts.map((t, i) =>
    all.flatMap(([from, to, value]): Stretch[] => {
      const at = Math.max(0, from - starts[i]);
      const end = Math.min(t.length, to - starts[i]);
      // White space in it may be longer or shorter there: then its letters are those the text shows.
      const shown = value.length === to - from ? value : whole.slice(from, to);
      return at < end ? [[at, end, shown.slice(at + starts[i] - from, end + starts[i] - from)]] : [];
    }),
  );
}

/** The fewest letters and digits of a value that fields are known to hold together: fewer stand in two fields by chance. */
const LEAST_TOGETHER = 4;

/**
 * Those of some values whose letters and digits stand in a text, whatever parts them there, all of them or
 * the first `least`: nearly every text has none, and a long one is not taken apart for nothing.
 */
function lettersThere<V extends { value: string; least?: number }>(text: string, values: readonly V[]): V[] {
  if (!values.length) return [];
  const row = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  return values.filter(({ value, least }) => {
    const sought = bareOf(value);
    const few = Math.max(LEAST_TOGETHER, least ?? sought.length);
    return sought.length >= few && row.includes(sought.slice(0, few));
  });
}

/** What a field holds of a masked value. */
interface Held {
  value: string;
  /** The field's own text from the first word of it to the last: a group of the value, or a letter. */
  part: string;
}

/**
 * Fields in a row that hold a masked value together, one for each group or letter of it (a licence key's
 * boxes, a code's), by their place in the row, each with its part. No mask finds it in any of them. The
 * first and the last may hold words of their own beside it (`LIC-TR4V`). So do those that hold how one begins
 * that a page writes letter by letter (`least`), as far as it has come.
 */
export function fieldsTogether(
  fields: readonly string[],
  only: readonly { value: string; least?: number }[] = [...maskedValues(), ...maskedBeginnings()],
): Map<number, Held> {
  const there = lettersThere(fields.join(' '), only);
  if (!there.length) return new Map();
  return fieldsAcross(fields, (row) =>
    there.flatMap(({ value, least }) => {
      const sought = bareOf(value);
      const few = Math.max(LEAST_TOGETHER, least ?? sought.length);
      const first = sought.slice(0, few);
      const at: Across[] = [];
      for (let i = row.indexOf(first); i >= 0; i = row.indexOf(first, i + 1))
        for (let n = few; n <= sought.length && row[i + n - 1] === sought[n - 1]; n++)
          at.push([i, i + n, value]);
      return at;
    }),
  );
}

/** A value found in what fields hold in a row, their letters and digits alone (`bareOf`): from, up to, and which. */
type Across = [from: number, to: number, value: string];

/** The same, of the values that `sought` finds in the row. */
export function fieldsAcross(
  fields: readonly string[],
  sought: (row: string) => Across[],
): Map<number, Held> {
  const found = new Map<number, Held>();
  const words = fields.flatMap((text, field) =>
    Array.from(text.matchAll(WORDS), (m) => ({ field, from: m.index, to: m.index + m[0].length })),
  );
  /** Which word begins, and which one ends, at a place in what they hold in a row. */
  const starts = new Map<number, number>();
  const ends = new Map<number, number>();
  let row = '';
  words.forEach(({ field, from, to }, i) => {
    starts.set(row.length, i);
    row += fields[field].slice(from, to).toLowerCase();
    ends.set(row.length, i);
  });
  if (words[0]?.field === words.at(-1)?.field) return found;
  for (const [from, to, value] of sought(row)) {
    const [first, last] = [starts.get(from), ends.get(to)];
    if (first === undefined || last === undefined || words[first].field === words[last].field) continue;
    for (let i = words[first].field; i <= words[last].field; i++) {
      const mine = words.slice(first, last + 1).filter((w) => w.field === i);
      const part = mine.length ? fields[i].slice(mine[0].from, mine.at(-1)!.to) : '';
      found.set(i, { value, part });
    }
  }
  return found;
}

/** What a person reads on a page as one text, without the words that hold a masked value together: what such fields hold is there too. */
export function withoutTogether(text: string): string {
  if (!lettersThere(text, maskedValues()).length) return text;
  const words = text.split(/(\s+)/);
  // White space is in the list too, and holds no letter: it goes with the words around it.
  const together = fieldsTogether(words);
  return words.map((word, i) => (!together.has(i) ? word : together.has(i - 1) ? '' : MASK)).join('');
}

/** Texts that stand in a row on a page, each without its part of a masked value they show together. */
export function maskPieces(texts: string[], drawn = false): string[] {
  const parts = cut(texts, drawn);
  return texts.map((t, i) => {
    let out = '';
    let at = 0;
    for (const [from, to] of parts[i].sort((a, b) => a[0] - b[0])) {
      if (to <= at) continue;
      out += t.slice(at, Math.max(at, from)) + (from >= at ? MASK : '');
      at = to;
    }
    return out + t.slice(at);
  });
}

/**
 * The words of texts in a row that are a part of a masked value cut between them, three letters or
 * more: what takes them out of a page someone else wrote, where they stand each on a line of its own.
 * Of texts as they are `drawn` each word is given as the page wrote it too, which such a page may hold.
 */
export function cutWords(texts: string[], drawn = false): string[] {
  const parts = cut(texts, drawn);
  // Each value that stands there whole, but for one in a longer one: a part may be a value too, as its page wrote it.
  const all = maskedStretches(texts.join(''), drawn);
  const known = new Set(maskedValues().map((m) => m.value));
  const whole = all.filter(
    ([at, end, value]) => known.has(value) && !all.some(([a, b]) => a <= at && b >= end && b - a > end - at),
  );
  let start = 0;
  const words = new Set<string>();
  texts.forEach((t, i) => {
    for (const m of t.matchAll(WORD)) {
      const end = m.index + m[0].length;
      if (whole.some(([from, to]) => from >= start + m.index && to <= start + end)) continue;
      const mine = parts[i].filter(([from, to]) => from < end && to > m.index);
      if (mine.length) words.add(m[0]);
      for (const [from, to, value] of mine)
        words.add(
          m[0].slice(0, Math.max(0, from - m.index)) +
            value.slice(Math.max(0, m.index - from), end - from) +
            t.slice(Math.min(to, end), end),
        );
    }
    start += t.length;
  });
  return [...words];
}

/** A text someone else wrote of a page, without the words a value was cut into there (`cutWords`). */
export function withoutWords(text: string, words: string[]): string {
  if (!words.length) return text;
  const gone = new Set(words);
  return text.replace(WORD, (w) => (gone.has(w) ? MASK : w));
}
