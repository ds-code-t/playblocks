// The caret of a field a text goes into: brought on to where the text goes on, as the scripts of the page
// leave it once the field is pressed. It is all asked from outside: the page notices the keys alone.
import type { Page } from '@playwright/test';
import { blanksIn } from '../driver/index.ts';
import type { OutsideNode } from './dateparts.ts';
import { type AskedElement, heldToAsk } from './held.ts';

/** What a field a text goes into holds, and where its caret stands. */
export interface Held {
  /** Of what is edited in place (no field of the browser's), its first letter alone. */
  text: string;
  /** What is chosen of it, from and to; not told by every kind (an email, a number). */
  at?: [number, number];
  /** It is as long as it may be. */
  full: boolean;
  /** One line of text; else of several, which no mask is over. */
  line: boolean;
  /** Edited in place. */
  inPlace?: true;
  /** It says that it is for a phone's number, which many a page writes anew after each key. */
  phone?: true;
}

/** Asked of an element: nothing where the focus is elsewhere, or it takes no text. Serialized. */
function held(this: Element): Held | undefined {
  if ((this.getRootNode() as Document).activeElement !== this || !document.hasFocus()) return undefined;
  const { value, type, maxLength, selectionStart, selectionEnd, localName } = this as HTMLInputElement;
  if (typeof value !== 'string') {
    if (!(this as HTMLElement).isContentEditable) return undefined;
    return { text: this.textContent.slice(0, 1), full: false, line: false, inPlace: true };
  }
  return {
    text: value,
    ...(selectionStart === null ? {} : { at: [selectionStart, selectionEnd!] }),
    full: maxLength >= 0 && value.length >= maxLength,
    line: localName !== 'textarea',
    ...(type === 'tel' ? { phone: true } : {}),
  };
}

/** What a field holds now; undefined where the focus is no more in it. */
export const heldNow = (field: AskedElement | undefined): Promise<Held | undefined> | undefined =>
  field?.ask(held);

/** Whether a field holds the same all the while, looked at in every turn of its page. Serialized. */
function stays(this: Element, ms: number): Promise<boolean> {
  const field = this as HTMLInputElement;
  const [was, end] = [field.value, performance.now() + ms];
  return new Promise((ok) => {
    const look = () => {
      if (field.value !== was) ok(false);
      else if (performance.now() > end) ok(true);
      else setTimeout(look);
    };
    look();
  });
}

/** Whether a field that nobody types into goes on changing what it holds within the time given, in ms. */
export const isRestless = async (field: AskedElement | undefined, ms: number): Promise<boolean> =>
  (await field?.ask(stays, ms)) === false;

/** It runs in the field's document (serialized). */
const passes = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

/**
 * Wait by the clock of a field's document: a page runs its timers in the order they are due, so one its scripts
 * set before, for no later, is over, however slow the machine is.
 */
export const pageTime = async (field: AskedElement | undefined, ms: number): Promise<void> =>
  field ? field.ask(passes, ms) : passes(ms);

/**
 * How long the scripts that hear a field pressed have before the first key comes, in ms, as they have it when a
 * hand types: a mask puts its caret by a timer of 10 ms, and letters that are in before it end up turned.
 */
const HEARD_IN = 20;
/** How long a mask that shows its blanks has to put the caret at the next one, in ms: not all are heard to hear the press. */
const CARET_IN = 50;

/** The time from one key to the next that a mask's timer after each (10 ms) is over in, in ms. */
export const HANDS_PACE = 15;

/** A field pressed for a text. */
export interface PressedField {
  /** The element that has the focus since. */
  field?: AskedElement;
  /** A script of the page hears the click on it, so where its mask wants the caret is where it stands. */
  placed: boolean;
}

/** Press an element a text goes into, and give the scripts of the page the time a person gives them. */
export async function pressForText(
  node: OutsideNode | undefined,
  press: () => Promise<void>,
): Promise<PressedField> {
  const [heard, on] = node ? await Promise.all([heardOn(node), heldToAsk(node)]) : [[]];
  const hears = (what: RegExp) => heard.some((type) => what.test(type));
  try {
    await press();
    let field = await on?.focus();
    const now = await heldNow(field);
    const wait = now?.line && blanksIn(now.text) ? CARET_IN : hears(OF_PRESS) ? HEARD_IN : 0;
    if (wait) {
      await pageTime(on, wait);
      field?.free();
      field = await on?.focus();
    }
    return { field, placed: hears(OF_CLICK) };
  } finally {
    on?.free();
  }
}

/** What a press on a field tells its scripts. */
const OF_CLICK = /^(click|(mouse|pointer)(down|up))$/;
const OF_PRESS = /^(focus(in)?|click|(mouse|pointer)(down|up))$/;
/** The name DevTools keeps what is asked here under, let go at once. */
const ASKED = 'pb-hears';

/** The events that scripts of the page listen for on an element itself. */
async function heardOn({ cdp, backendNodeId }: OutsideNode): Promise<string[]> {
  try {
    const { object } = await cdp.send('DOM.resolveNode', { backendNodeId, objectGroup: ASKED });
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: object.objectId! });
    cdp.send('Runtime.releaseObjectGroup', { objectGroup: ASKED }).catch(() => {});
    return listeners.map((l) => l.type);
  } catch {
    // Gone: the press says so.
    return [];
  }
}

/** The key that goes behind the last letter of a field, of one line or of several. */
export const endKey = (line: boolean): string =>
  line ? 'End' : process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End';
/** The most keys that bring the caret on to a blank. */
const KEYS = 100;

/**
 * The key that brings the caret on to where the text goes on: the end, or the next blank of a mask that shows
 * its blanks, past which it takes no letter. Nothing where it stands there, and where a script of the mask has
 * put it (`placed`; one that fills from the right has it at its end), but `anyway` goes to a blank all the same, and
 * nowhere else.
 */
export function caretKey({ text, at, line }: Held, placed: boolean, anyway = false): string | undefined {
  if (!text) return undefined;
  const [from, to] = at ?? [];
  // A mask that fills from the right takes End for a move.
  const end = anyway || (placed && from === text.length) ? undefined : endKey(line);
  const blanks = line ? blanksIn(text) : undefined;
  if (!blanks || from === undefined) return end;
  const inBlanks = from === to && from >= blanks.from && from <= blanks.to;
  // A person may have written them, and the press just landed there.
  if (!blanks.sure && !anyway && !(placed && inBlanks)) return end;
  // Signs alone, and none of them a blank: nobody can tell.
  if (blanks.to < blanks.from || inBlanks || (placed && !anyway)) return undefined;
  return to! > blanks.to ? 'ArrowLeft' : 'ArrowRight';
}

/**
 * Bring the caret of a field just pressed on to where its text goes on. A mask may follow the caret by a timer, so
 * it gets the time for that after the arrows.
 */
export async function toItsPlace(page: Page, { field, placed }: PressedField, anyway = false): Promise<void> {
  let stood = '';
  for (let n = 0; n < KEYS; n++) {
    const now = await heldNow(field);
    const key = now ? caretKey(now, placed, anyway) : 'End';
    // A field that lets no arrow through leaves it where it is.
    if (!key || String(now?.at) === stood) return stood ? pageTime(field, HANDS_PACE) : undefined;
    await page.keyboard.press(key);
    if (!/^Arrow/.test(key)) return;
    stood = String(now!.at);
  }
}
