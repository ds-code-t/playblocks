// What the failure of a check says beside two values of which it tells the beginning alone: where they part,
// and where in the one the words stand that it was not to hold. Both are told as the comparison sees them,
// so a space or a capital it passes over is no difference, and counted in the values as they are. Nothing is
// quoted from there: a piece of a text's middle could be the end of a secret that only a later line says is one.
import { lettersIn, masked, saidTo, valueSaid, valueShort } from '../registry/index.ts';
import type { CompareOptions } from './compare.ts';
import { standsFor } from './kept.ts';
import { readValue, textOf } from './reading.ts';
import { hasLineBreak, seeText } from './text.ts';
import { partOf } from './valuetypes.ts';

type See = (text: string) => string;
/** How a comparison sees a text that is held against what is wanted. */
const seenBy = (want: unknown, o: CompareOptions): See => {
  const lines = typeof want === 'string' && hasLineBreak(want);
  return (text) => seeText(text, o.adverb, lines, o.at);
};

/** A place where a text may be cut and each part seen by itself: in front of a plain sign that follows one, or a space. */
const CUT = /[\t\n -~][!-~]/;
/** The last such place before `end`, after `from`; `from` where there is none. */
function cutBefore(text: string, from: number, end: number): number {
  for (let at = end - 1; at > from; at--) if (CUT.test(text.slice(at - 1, at + 1))) return at;
  return from;
}

/** Up to where a text goes, as it is written, with the letter that stands at `k` of what is seen of it. */
function endOf(text: string, k: number, see: See, seen: string): number {
  if (seen === text) return k + 1;
  // The space it is seen by, or its end, comes right after the word before.
  if (k >= seen.length || /\s/.test(seen[k]!)) return k ? endOf(text, k - 1, see, seen) + 1 : 1;
  let [least, most] = [1, text.length];
  // What stands before `from` is read once: `known` letters are seen of it, the space after it among them.
  let [from, known] = [0, 0];
  while (least < most) {
    const mid = (least + most) >> 1;
    if (known + see(text.slice(from, mid)).length > k) {
      most = mid;
      continue;
    }
    least = mid + 1;
    const cut = cutBefore(text, from, mid);
    const more = see(text.slice(from, cut)).length;
    const blanks = /\s*$/.exec(text.slice(from, cut))![0];
    known += more && more + see(`a${blanks}a`).length - 2;
    from = cut;
  }
  return least;
}

/** From which letter on two texts differ; nothing where they do not, or where the failure says both so far. */
function lettersApart(a: string, b: string, see: See): string[] {
  const [x, y] = [masked(a), masked(b)];
  const [s, t] = [see(x), see(y)];
  if (s === t) return [];
  let k = 0;
  while (k < s.length && s[k] === t[k]) k++;
  const [ends, other] = [endOf(x, k, see, s), endOf(y, k, see, t)];
  if (ends <= saidTo(x) && other <= saidTo(y)) return [];
  // Past its end, a text has no letter more: the one after its last is meant.
  const [n, m] = [
    [x, ends],
    [y, other],
  ].map(
    ([text, end]) =>
      lettersIn((text as string).slice(0, end as number)) + +((end as number) > (text as string).length),
  );
  return [n === m ? `from letter ${n} on` : `from letter ${n} of the first and ${m} of the second on`];
}

const isKeys = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v));

/** Where two parts of keys, values and lists differ: the item, or the key and where in what stands under it. */
function apart(a: unknown, b: unknown, see: See): string[] {
  const inOrder = partOf('structure', 'compared')!;
  const alike = (x: unknown, y: unknown): boolean => {
    const [s, t] = [x, y].map((v) => textOf(inOrder(v)));
    return s === t || see(masked(s!)) === see(masked(t!));
  };
  if (Array.isArray(a) && Array.isArray(b)) {
    let n = 0;
    while (n < Math.max(a.length, b.length) && alike(a[n], b[n])) n++;
    return n < Math.max(a.length, b.length) ? [`from item ${n + 1} on`] : [];
  }
  if (isKeys(a) && isKeys(b)) {
    const key = [...new Set([...Object.keys(a), ...Object.keys(b)])].find((k) => !alike(a[k], b[k]));
    return key === undefined ? [] : [`in ${valueShort(key)}`, ...apart(a[key], b[key], see)];
  }
  return typeof a === 'string' && typeof b === 'string' ? lettersApart(a, b, see) : [];
}

/** Where two values part that are not the same, where what the failure says of them does not show it. */
export function partSaid(have: unknown, want: unknown, o: CompareOptions = {}): string {
  const see = seenBy(want, o);
  let at: string[];
  if ([have, want].some((v) => Array.isArray(v) || isKeys(v))) {
    if ([have, want].every((v) => valueSaid(v) === valueShort(v, Infinity))) return '';
    const [a, b] = [readValue(have, 'structure'), readValue(want, 'structure')];
    at = a.ok && b.ok ? apart(a.plain, b.plain, see) : [];
  } else at = lettersApart(textOf(have), textOf(want), see);
  return at.length ? ` (they differ ${at.join(', ')})` : '';
}

/**
 * From which letter on a text holds what it was not to, where the failure does not say it so far; of a list, in
 * which item, and of keys and values, under which key.
 */
export function thereSaid(have: unknown, want: unknown, o: CompareOptions = {}): string {
  const [text, see] = [textOf(have), seenBy(want, o)];
  const words = want instanceof RegExp ? want : see(textOf(want));
  const found = (seen: string): number =>
    words instanceof RegExp ? seen.search(words) : words ? seen.indexOf(words) : -1;
  const seen = see(text);
  const k = found(seen);
  if (k < 0) return '';
  const last = typeof words === 'string' ? k + words.length - 1 : k;
  const upTo = (at: number): string => masked(text.slice(0, endOf(text, at, see, seen) - 1));
  if (upTo(last).length < saidTo(masked(text))) return '';
  const held = standsFor(have);
  const holds = (v: unknown): boolean => found(see(textOf(v))) >= 0;
  if (Array.isArray(held)) {
    const at = held.findIndex(holds);
    return at < 0 ? '' : ` (it is there in item ${at + 1})`;
  }
  if (isKeys(held)) {
    const at = Object.keys(held).find((key) => holds(held[key]));
    return at === undefined ? '' : ` (it is there in ${valueShort(at)})`;
  }
  return ` (it is there from letter ${lettersIn(upTo(k)) + 1} on)`;
}
