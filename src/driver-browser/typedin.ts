// A text typed into a field, read back. Some masks put the caret by a timer after each key, and some pages
// write a field anew a moment later, so keys that come faster than a hand's land in the wrong place, or are
// lost: the field holds the text jumbled. What was typed is taken out then, and typed once more as a hand types.
import type { Page } from '@playwright/test';
import { blanksIn } from '../driver/index.ts';
import { PbError, valueShort } from '../registry/index.ts';
import {
  arrow,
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
import {
  inFront,
  isEmpty,
  isItsOwn,
  isLettersAlone,
  lettersOf,
  showsDots,
  unitOf,
  wentIn,
  within,
} from './ownway.ts';

/** The longest text a mask takes, about. */
const OF_A_MASK = 64;

/** Whether two texts hold the same letters, in whatever order. */
const sameLetters = (a: string, b: string) => [...a].sort().join('') === [...b].sort().join('');

/** The keys, as Playwright names them, that a text goes in and out by. */
export interface Keys {
  /** Type a text; `between` is waited for after each key. */
  type(text: string, between?: () => Promise<void>): Promise<unknown>;
  /** Choose all that the field holds. */
  choose(): Promise<void>;
  /** Choose it, and take it out. */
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

/** How long a field that is to hold a text, or none, may take to show it, in ms. */
const SHOWS_IN = 1000;

/** Whether a field comes to hold what it is to; one edited in place says nothing of it. What it holds in the end, else. */
async function comesTo(
  field: AskedElement | undefined,
  is: (now: Held) => boolean,
): Promise<string | undefined> {
  for (const end = Date.now() + SHOWS_IN; ; await pageTime(field, 100)) {
    const now = await heldNow(field);
    if (!now || now.inPlace || is(now)) return undefined;
    if (Date.now() >= end) return now.text;
  }
}

/**
 * A field that was emptied for a text it is to hold, and holds none of it: it stays empty (its `own` signs alone),
 * or its script put back what it held `before`. Over that very value, its own way of writing the text is the text.
 */
async function holdsSome(field: AskedElement | undefined, text: string, before: string, own: string) {
  if (!lettersOf(text)) return;
  const holds = await comesTo(
    field,
    (now) => isItsOwn(text, now, own) || (now.text !== before && now.text !== own && !!lettersOf(now.text)),
  );
  if (holds === undefined) return;
  const why =
    holds === before && lettersOf(before)
      ? 'it holds what it held before'
      : isLettersAlone(holds)
        ? `the page puts ${valueShort(holds)} there`
        : 'it is still empty';
  throw new PbError('E_STATE', `the field took none of the text: ${why}`, {
    possibleCause:
      'this may be because its mask or its rules take no such text, or it hands on what is typed (a box of tags, a scanner), for which `enter` is the word',
  });
}

/** A field that was emptied, and holds a text all the same: what it held, or what its page puts there. */
async function holdsNone(field: AskedElement | undefined, before: string) {
  const holds = await comesTo(field, (now) => isEmpty(now.text, before));
  if (holds === undefined) return;
  throw new PbError('E_STATE', `the field is not empty: it holds ${valueShort(holds)}`, {
    possibleCause:
      'this may be because a script of the page puts a text there where the field has none; `set` gives another in its place',
  });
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
  let had = await heldNow(field);
  if (!text && before !== undefined) return holdsNone(field, before);
  // The page puts a text there where the field has none (a 1): it is typed over, as by hand.
  if (had && !had.inPlace && before !== undefined && isLettersAlone(had.text)) {
    await keys.choose();
    had = { ...had, at: [0, had.text.length] };
  }
  await keys.type(text, had?.phone && (() => pageTime(field, 0)));
  if (!had || had.inPlace) return;
  if (text.length <= OF_A_MASK && had.text.length <= OF_A_MASK)
    await typeAgain(page, pressed, had, text, keys, before !== undefined, noted);
  if (before !== undefined) await holdsSome(field, text, before, had.text);
}

/** The refusal of a field whose page works against the keys. */
const stops = (why: string) =>
  new PbError('E_STATE', why, {
    possibleCause:
      'this may be because a script of the page writes the field anew, or moves its caret, while a text is typed',
  });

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
  // A mask that took nothing has its caret past the blanks, or behind its unit; any other field is emptied for it.
  const unit = unitOf(inFront(had), text);
  const kept = has.text === had.text && had.line && (unit || blanksIn(had.text));
  const out = kept
    ? { masked: true, front: '' }
    : await takeOut(page, pressed, inFront(had), unit, has, keys);
  if (!out) return;
  noted?.(
    'the text stood otherwise in the field than it was typed: taken out, and typed again as a hand types',
  );
  await toItsPlace(page, pressed, { unit, masked: out.masked });
  await keys.type(out.front + text, pause);
  const now = await heldNow(field);
  if (!now?.text) return;
  await pause();
  if (await isRestless(field, 2 * HANDS_PACE))
    throw stops('the field goes on changing what it holds, with nothing typed any more');
  if (
    now.text !== has.text &&
    !wentIn(had, text, now) &&
    sameLetters(lettersOf(inFront(had) + text), lettersOf(now.text))
  )
    throw stops('the letters of the text stand in another order in the field than they were typed');
}

/** Choose what a field holds from a place in it to its end; whether it is chosen so. */
async function chooseFrom(
  page: Page,
  field: AskedElement | undefined,
  { text, line, rtl }: Held,
  from: number,
): Promise<boolean> {
  await page.keyboard.press(endKey(line));
  // An arrow goes over a letter as it is drawn (an emoji, one with its accent), so the caret is asked after each.
  for (let n = text.length - from; n >= 0; n--) {
    const { at } = (await heldNow(field)) ?? {};
    if (!at) return false;
    if (at[0] === from) return true;
    await page.keyboard.press(`Shift+${arrow(true, rtl)}`);
  }
  return false;
}

/**
 * Take out what was typed: what stands behind what the field held in front of the caret, or, where that stands
 * there no more, all of it, so that what it shows then is its mask's alone (`masked`). The `front` is what is to be
 * typed again of what it held, without its unit. Undefined where nothing is to be typed: of several lines a new one may
 * send them.
 */
async function takeOut(
  page: Page,
  pressed: PressedField,
  front: string,
  unit: string,
  has: Held,
  keys: Keys,
): Promise<{ front: string; masked: boolean } | undefined> {
  const { field } = pressed;
  const pause = () => pageTime(field, HANDS_PACE);
  if (has.at && has.text.startsWith(front) && has.text !== front) {
    if (await chooseFrom(page, field, has, front.length)) {
      await page.keyboard.press('Backspace');
      await pause();
      const left = (await heldNow(field))?.text;
      if (left?.startsWith(front) && !lettersOf(left.slice(front.length)))
        return { front: '', masked: false };
    } else await page.keyboard.press(endKey(has.line));
  }
  if (!has.line) return undefined;
  await emptied(pressed, keys);
  await pause();
  // The signs that the mask itself writes stand there again.
  const own = (await heldNow(field))?.text ?? '';
  if (showsDots(front) && !showsDots(own))
    throw stops('the text went astray, and what the field held shows as dots, so it cannot be typed again');
  const held = [...front.slice(0, front.length - unit.length)];
  return { front: held.filter((c, i) => c !== own[i]).join(''), masked: true };
}
