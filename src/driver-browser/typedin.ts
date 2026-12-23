// A text typed into a field, read back. Some masks put the caret by a timer after each key, and some pages
// write a field anew a moment later, so keys that come faster than a hand's land in the wrong place, or are
// lost: the field holds the text jumbled. What was typed is taken out then, and typed once more as a hand types.
import type { Page } from '@playwright/test';
import { blanksIn } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import {
  endKey,
  HANDS_PACE,
  type Held,
  heldNow,
  isRestless,
  type PressedField,
  pageTime,
  toItsPlace,
} from './caret.ts';
import type { AskedElement } from './held.ts';

/** The longest text a mask takes, about. */
const OF_A_MASK = 64;

/** The letters and digits of a text, without the accents that a field may take off. */
const lettersOf = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();

/** Whether the letters of one text are all in another, in their order. */
function within(some: string, all: string): boolean {
  let at = 0;
  for (const c of all) if (c === some[at]) at++;
  return at === some.length;
}

/** Whether two texts hold the same letters, in whatever order. */
const sameLetters = (a: string, b: string) => [...a].sort().join('') === [...b].sort().join('');

/** What a field held in front of its caret. */
const inFront = ({ text, at }: Held) => text.slice(0, at?.[0]);

/** Whether a field handed on all of a text but its last piece, as a box of tags does. */
function handedOn(text: string, left: string): boolean {
  const piece = left.trim();
  return text.endsWith(piece) && /[\s,;|]$/.test(text.slice(0, -piece.length));
}

/**
 * Whether a text went into a field as it does by hand: all its letters, in their order, or as many as it takes. A
 * field of digits leaves the letters out, and a box of tags hands on all but the last piece.
 */
export function wentIn(had: Held, text: string, has: Held): boolean {
  // A number's own zeros in front go as it is typed into (`0.00`).
  const want = lettersOf(inFront(had)).replace(/^0+/, '') + lettersOf(text);
  const got = lettersOf(has.text);
  if (within(want, got) || (has.full && want.startsWith(got))) return true;
  if (has.text === had.text) return false;
  return handedOn(text, has.text) || (/^\d+$/.test(got) && within(want.replace(/\D/g, ''), got));
}

/** The keys, as Playwright names them, that a text is taken out by. */
interface Keys {
  /** Type a text; `between` is waited for after each key. */
  type(text: string, between?: () => Promise<void>): Promise<unknown>;
  /** Choose all that the field holds, and take it out. */
  empty(): Promise<void>;
}

/**
 * Empty the field that was pressed. A mask may undo the choosing of its text by a timer, so the last letter alone
 * goes: such a field is emptied once more. What else it holds then is the mask's own (`+1 (`). What it held before.
 */
export async function emptied({ field }: PressedField, { empty }: Keys): Promise<string> {
  const before = (await heldNow(field))?.text ?? '';
  await empty();
  const left = await heldNow(field);
  if (left?.phone) await pageTime(field, 0);
  const [all, more] = [lettersOf(before), lettersOf(left?.text ?? '')];
  if (!more || more.length < all.length - 1 || !within(more, all)) return before;
  await pageTime(field, HANDS_PACE);
  await empty();
  return before;
}

/** How long a field that is to hold a text may take to show any of it, in ms. */
const SHOWS_IN = 1000;

/**
 * A field that was emptied for a text it is to hold, and holds none of it: it stays empty, or its script put back
 * what it held `before`. It says so itself, but for what is edited in place.
 */
async function holdsSome(field: AskedElement | undefined, text: string, before: string, own: string) {
  const letters = lettersOf(text);
  if (!letters) return;
  for (const end = Date.now() + SHOWS_IN; ; await pageTime(field, 100)) {
    const now = await heldNow(field);
    if (!now || now.inPlace) return;
    const got = lettersOf(now.text);
    if (within(letters, got) || (now.text !== before && now.text !== own && got)) return;
    if (Date.now() < end) continue;
    throw new PbError(
      'E_STATE',
      `the field took none of the text: ${lettersOf(before) && now.text === before ? 'it holds what it held before' : 'it is still empty'}`,
      {
        possibleCause:
          'this may be because its mask or its rules take no such text, or it hands on what is typed (a box of tags, a scanner), for which `enter` is the word',
      },
    );
  }
}

/**
 * Type a text into the field that was pressed for it, and again at a hand's pace where it did not go in as by
 * hand. What a hand's pace gives stands, unless it is the same letters in another order still. A field that
 * holds nothing then handed the text on (a tag, a scanner's code), but not one that was emptied to hold it, of
 * which `before` is what it held.
 */
export async function typeReadBack(
  page: Page,
  pressed: PressedField,
  text: string,
  keys: Keys,
  { before, noted }: { before?: string; noted?: (said: string) => void },
): Promise<void> {
  const { field } = pressed;
  const had = await heldNow(field);
  await keys.type(text, had?.phone && (() => pageTime(field, 0)));
  if (!had || had.inPlace) return;
  if (text.length <= OF_A_MASK && had.text.length <= OF_A_MASK)
    await typeAgain(page, pressed, had, text, keys, before !== undefined, noted);
  if (before !== undefined) await holdsSome(field, text, before, had.text);
}

/** Look at a text just typed, and type it once more where it did not go in as by hand. */
async function typeAgain(
  page: Page,
  pressed: PressedField,
  had: Held,
  text: string,
  keys: Keys,
  stays: boolean,
  noted?: (said: string) => void,
): Promise<void> {
  const { field } = pressed;
  const pause = () => pageTime(field, HANDS_PACE);
  const isIn = (now: Held) => (now.text ? wentIn(had, text, now) : !stays);
  let has = await heldNow(field);
  if (!has || isIn(has)) return;
  // The page may write it a moment later; and the caret that the last key set would undo a choosing.
  await pause();
  has = await heldNow(field);
  if (!has || isIn(has)) return;
  // A mask that took nothing has its caret past the blanks; any other field is emptied for it.
  const kept = has.text === had.text && had.line && blanksIn(had.text);
  const again = kept ? '' : await takeOut(page, pressed, had, has, keys);
  if (again === undefined) return;
  noted?.(
    'the text stood otherwise in the field than it was typed: taken out, and typed again as a hand types',
  );
  await toItsPlace(page, pressed, true);
  await keys.type(again + text, pause);
  const now = (await heldNow(field))?.text;
  if (!now) return;
  const stops = (why: string) =>
    new PbError('E_STATE', why, {
      possibleCause:
        'this may be because a script of the page writes the field anew, or moves its caret, while a text is typed',
    });
  await pause();
  if (await isRestless(field, 2 * HANDS_PACE))
    throw stops('the field goes on changing what it holds, with nothing typed any more');
  const [want, got] = [lettersOf(inFront(had) + text), lettersOf(now)];
  if (now !== has.text && !within(want, got) && sameLetters(want, got))
    throw stops('the letters of the text stand in another order in the field than they were typed');
}

/**
 * Take out what was typed: what stands behind what the field held in front of the caret, or, where that stands
 * there no more, all of it. What is to be typed again of what it held; undefined where nothing is to be: of
 * several lines a new one may send them.
 */
async function takeOut(
  page: Page,
  pressed: PressedField,
  had: Held,
  has: Held,
  keys: Keys,
): Promise<string | undefined> {
  const { field } = pressed;
  const front = inFront(had);
  const pause = () => pageTime(field, HANDS_PACE);
  const more = has.text.length - front.length;
  if (has.at && has.text.startsWith(front) && more && (lettersOf(front) || !has.line)) {
    await page.keyboard.press(endKey(has.line));
    for (let n = more; n > 0; n--) await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Backspace');
    await pause();
    const left = (await heldNow(field))?.text;
    if (left?.startsWith(front) && !lettersOf(left.slice(front.length))) return '';
  }
  if (!has.line) return undefined;
  await emptied(pressed, keys);
  await pause();
  // The signs that the mask itself writes stand there again.
  const own = (await heldNow(field))?.text ?? '';
  return [...front].filter((c, i) => c !== own[i]).join('');
}
