// A text as a field writes it, its own way: with the signs of a mask round it, a unit behind it, dots in the
// place of its letters, a part of it handed on. Whether a field holds a text that went in, and whether one that
// was emptied holds none.
import { blanksIn } from '../driver/index.ts';
import { readValue } from '../lexicon/index.ts';
import type { Held } from './caret.ts';

/** The letters and digits of a text, without the accents that a field may take off. */
export const lettersOf = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();

/** Whether the letters of one text are all in another, in their order. */
export function within(some: string, all: string): boolean {
  let at = 0;
  for (const c of all) if (c === some[at]) at++;
  return at === some.length;
}

/** The signs a page draws in the place of letters that nobody is to read (a PIN's). */
const DOT = /[*•●∙∗＊⚫⬤]/u;

/** The letters of a text and the dots that stand for some, one by one. */
const signsOf = (text: string): string[] =>
  [...text.normalize('NFC').toLowerCase()].filter((c) => DOT.test(c) || /[\p{L}\p{N}]/u.test(c));

/** Whether a field shows dots in the place of letters. */
export const showsDots = (text: string): boolean => DOT.test(text);

/**
 * Whether a field that shows dots shows a text behind what stood in front: as many signs as they are, each its
 * letter or a dot. Nobody can see more of it. The page may leave out what is no letter (`123-45-6789`).
 */
function isDotted(front: string, text: string, has: Held): boolean {
  if (!showsDots(has.text)) return false;
  const got = signsOf(has.text);
  return [[...text.toLowerCase()], signsOf(text)].some((typed) => {
    const want = [...signsOf(front), ...typed];
    return (
      (got.length === want.length || (has.full && got.length < want.length)) &&
      got.every((c, i) => DOT.test(c) || c === want[i])
    );
  });
}

/** A text that is a number alone, whatever signs group its digits. */
const isNumber = (text: string): boolean => /^\s*[+-]?[\d\s.,']*\d[\d\s.,']*$/.test(text);

/**
 * What stands behind the number of a field that a number goes into (`12 kg`, or ` kg` while it is empty): the
 * number goes on in front of it. The signs of a mask (`+1 (`) and what stands in front of a number (`$`) are none.
 */
export const unitOf = (held: string, text: string): string =>
  (isNumber(text) && /(?:(?<=\d)|^(?=[\s%‰°]))\s*[\p{L}\p{Sc}%‰°][^\d_()]*$/u.exec(held)?.[0]) || '';

/** What a field held in front of its caret. */
export const inFront = ({ text, at }: Held): string => text.slice(0, at?.[0]);

/**
 * Whether a field handed on all of a text but its last piece, as a box of tags does: whichever sign ends a tag there,
 * but for those that stand in a number, a name or an address.
 */
function handedOn(text: string, left: string): boolean {
  const [all, piece] = [text.toLowerCase(), left.trim().toLowerCase()];
  return all.endsWith(piece) && /[^\p{L}\p{N}\p{M}.@:_'’-]$/u.test(all.slice(0, -piece.length));
}

/**
 * Whether a text went into a field as it does by hand: all its letters, in their order, or as many as it takes. A
 * field of digits leaves the letters out, a box of tags hands on all but the last piece, and a box for one letter
 * keeps the last.
 */
export function wentIn(had: Held, text: string, has: Held): boolean {
  const [front, typed] = [inFront(had), lettersOf(text)];
  const unit = unitOf(front, text);
  const pairs = [[front, has.text]];
  if (unit && has.text.endsWith(unit)) pairs.push([front, has.text].map((t) => t.slice(0, -unit.length)));
  for (const [before, now] of pairs as [string, string][]) {
    const [was, got] = [lettersOf(before), lettersOf(now)];
    // A number's own zeros in front go as it is typed into (`0.00`).
    const wants = [was + typed, was.replace(/^0+/, '') + typed];
    if (wants.some((want) => within(want, got) || (has.full && want.startsWith(got)))) return true;
  }
  // Dots behind the caret are the blanks of a mask.
  if (!showsDots(had.text.slice(front.length)) && isDotted(front, text, has)) return true;
  const [was, got] = [lettersOf(front), lettersOf(has.text)];
  if (typed.length === 1 && was.length === 1 && got === typed) return true;
  return (
    (has.text !== had.text && handedOn(text, has.text)) ||
    (/^\d+$/.test(got) && within((was + typed).replace(/\D/g, ''), got))
  );
}

/** The number a text says, whatever stands round it; undefined where it says none, or it could be two. */
const numberIn = (text: string): unknown => {
  const read = readValue(/[+-]?\d+(?:[.,]\d+)*/.exec(text)?.[0], 'number');
  return read.ok ? read.plain : undefined;
};

/**
 * Whether what a field holds is a text the way it writes it: the letters, dots for them, the same number (`5` for
 * `05`, `5 kg`), a phone's number without its country, its digits or its other letters alone, or as much of it as
 * there is room for. `own` is what stands in it while it is empty.
 */
export function isItsOwn(text: string, has: Held, own = ''): boolean {
  const [all, got] = [lettersOf(text), lettersOf(has.text)];
  if (!showsDots(own) && isDotted('', text, has)) return true;
  if (!got) return false;
  const said = numberIn(text);
  return (
    within(all, got) ||
    (isNumber(text) && said !== undefined && said === numberIn(has.text)) ||
    (/^\s*(?:\+|00)/.test(text) && all.endsWith(got) && all.length - got.length <= 5) ||
    [/\D/g, /\d/g].some((out) => all.replace(out, '') === got) ||
    (has.full && all.startsWith(got))
  );
}

/** Letters and nothing round them: no sign says that a mask wrote them. */
export const isLettersAlone = (text: string): boolean => /^[\p{L}\p{M}\p{N}]+$/u.test(text);

/**
 * Whether a field that was emptied holds nothing but what its mask writes in an empty one: its blanks, a zero (`0.00`,
 * `0 kg`), a unit, or how it begins (`+1 (`, `ID-`). Of a field that holds what it held `before`, letters say so only
 * where they are few, with a sign beside them.
 */
export function isEmpty(left: string, before: string): boolean {
  const letters = lettersOf(left);
  if (!letters) return true;
  if (isLettersAlone(left)) return /^0+$/.test(left);
  return (
    left !== before ||
    !!blanksIn(left) ||
    /^\p{L}*0+\p{L}*$/u.test(letters) ||
    /^(?:[^\p{L}\p{N}]+\p{L}{1,5}|\+\d{1,3}|[^\p{L}\p{N}]*[\p{L}\p{N}]{1,5}[^\p{L}\p{N}]+)$/u.test(left)
  );
}
