// A long value however a text parts it: a card in groups of four, a key in capitals, one with signs nobody
// sees between its letters. It is known by its letters and digits alone (`knownApart`). Who knows a value
// only by the hash of those, the reporter, looks for them here; the test's own mask hears from its pages how
// they write one (`pageSays`).

import { UNSEEN_CHAR } from './written.ts';

/** The words of a text: letters and digits with nothing between them. */
export const WORDS = /[\p{L}\p{N}]+/gu;

/** A text's letters and digits alone, in small letters, and where each of them stands in it. */
interface Bare {
  letters: string;
  at: Int32Array;
}

/** A letter or a digit. */
export const LETTER = /[\p{L}\p{N}]/u;
/** Of each sign of ASCII the small letter or the digit it is, or 0: nearly every text is these alone. */
const SMALL = Uint8Array.from({ length: 128 }, (_, c) =>
  LETTER.test(String.fromCharCode(c)) ? String.fromCharCode(c).toLowerCase().charCodeAt(0) : 0,
);

export function bareIn(text: string): Bare {
  const at = new Int32Array(text.length);
  const codes = new Uint16Array(text.length);
  let n = 0;
  const add = (code: number, i: number) => {
    codes[n] = code;
    at[n++] = i;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 128) {
      if (SMALL[c]) add(SMALL[c], i);
      continue;
    }
    const letter = String.fromCodePoint(text.codePointAt(i)!);
    if (LETTER.test(letter)) {
      // One that is more letters when it is small (`İ`) is left as it is.
      const small = letter.toLowerCase();
      const as = small.length === letter.length ? small : letter;
      for (let k = 0; k < as.length; k++) add(as.charCodeAt(k), i + k);
    }
    i += letter.length - 1;
  }
  const letters = Buffer.from(codes.buffer, 0, n * 2).toString('utf16le');
  return { letters, at: at.subarray(0, n) };
}

/** What parts two groups of a value (`PARTS` in `masking.ts`): white space, a dot or a dash; a comma parts two words. */
const PARTS = /^[\s\u21b5\u21c6+]{0,3}[-._/\u00b7\u2010-\u2015\u2022]?[\s\u21b5\u21c6+]{0,3}$/;

/** Where so many of the letters stand in the text, if nothing but what parts groups is between them. */
export function apartAt(
  text: string,
  { at }: Bare,
  from: number,
  to: number,
): [from: number, to: number] | undefined {
  for (let i = from + 1; i < to; i++) {
    const [end, next] = [at[i - 1] + 1, at[i]];
    if (next > end && !PARTS.test(text.slice(end, next).replace(UNSEEN_CHAR, ''))) return undefined;
  }
  return [at[from], at[to - 1] + 1];
}
