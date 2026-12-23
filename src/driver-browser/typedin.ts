// A text typed into a field whose own scripts hear its keys, read back. Some masks put the caret by a timer
// after each key, so keys that come faster than a hand's land in the wrong place, or are lost: the field holds
// the text jumbled. It is emptied then, and the text typed once more as a hand types.
import type { Page } from '@playwright/test';
import { blanksIn } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import { askDocuments } from './held.ts';

/** The time from one key to the next that a mask's timer after each (10 ms) is over in, in ms. */
const HANDS_PACE = 15;
/** The longest a page is waited for that does not say its time is over (a dialog stands over it), in ms. */
const NO_ANSWER = 1000;

/** It runs in an isolated world (serialized: nothing outside it is used). */
function passes(ms: string): Promise<true> | undefined {
  if (!document.hasFocus() || /^i?frame$/i.test(document.activeElement?.tagName ?? '')) return undefined;
  return new Promise((ok) => setTimeout(() => ok(true), Number(ms)));
}

/**
 * Wait by the clock of the document that has the focus: a page runs its timers in the order they are due, so one
 * its scripts set before, for no later, is over, however slow the machine is.
 */
export async function pageTime(page: Page, ms: number): Promise<void> {
  let late: NodeJS.Timeout | undefined;
  const no = new Promise((ok) => (late = setTimeout(ok, NO_ANSWER)));
  await Promise.race([askDocuments(page, passes, String(ms)), no]);
  clearTimeout(late);
}

/** The longest text a mask takes, about. */
const OF_A_MASK = 64;

/** A field's text, and whether no more goes into it. */
interface Held {
  text: string;
  full: boolean;
}

/**
 * What the field that has the focus holds, asked `before` a text is typed and `after`: undefined where it is no
 * text field, and after where the focus is in another by then (a code's boxes hand it on). It runs in an
 * isolated world (serialized: nothing outside it is used).
 */
function held(when: string): Held | undefined {
  const kept = globalThis as { pbTypedIn?: Element };
  let at = document.activeElement;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  if (!at || !document.hasFocus() || (when === 'after' && kept.pbTypedIn !== at)) return undefined;
  kept.pbTypedIn = at;
  const { value: text, maxLength } = at as HTMLInputElement;
  return typeof text === 'string' ? { text, full: maxLength >= 0 && text.length >= maxLength } : undefined;
}

const lettersOf = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/** Whether the letters of one text are all in another, in their order. */
function within(some: string, all: string): boolean {
  let at = 0;
  for (const c of all) if (c === some[at]) at++;
  return at === some.length;
}

/** Whether two texts hold the same letters, in whatever order. */
const sameLetters = (a: string, b: string) => [...a].sort().join('') === [...b].sort().join('');

/**
 * Type a text into the field that has the focus, and again at a hand's pace where not all of its letters are in
 * it in their order. A field may leave letters out or write them in a way of its own (a digits' field, a date),
 * so what a hand's pace gives stands, unless it is the same letters in another order still.
 */
export async function typeReadBack(
  page: Page,
  text: string,
  type: (text: string, between?: () => Promise<void>) => Promise<unknown>,
  empty: () => Promise<void>,
  noted?: (said: string) => void,
): Promise<void> {
  if (text.length > OF_A_MASK) return void (await type(text));
  const had = await askDocuments(page, held, 'before');
  await type(text);
  if (!had) return;
  const to = blanksIn(had.text)?.to ?? had.text.length;
  const front = had.text.slice(0, to);
  const want = lettersOf(front + text + had.text.slice(to));
  const has = await askDocuments(page, held, 'after');
  // One that is empty handed the text on, and one that is full took as much of it as it takes.
  if (!has?.text || within(want, lettersOf(has.text))) return;
  if (has.full && want.startsWith(lettersOf(has.text))) return;
  noted?.(
    'the text stood otherwise in the field than it was typed: emptied, and typed again as a hand types',
  );
  const pause = () => pageTime(page, HANDS_PACE);
  // The caret that the last key set would undo the choosing of it all.
  await pause();
  await empty();
  await pause();
  // The signs that the mask itself writes stand there again.
  const own = (await askDocuments(page, held, 'before'))?.text ?? '';
  const others = (all: string) => [...all].filter((c, i) => c !== own[i]).join('');
  const typed = others(front) + text;
  await type(typed, pause);
  const now = (await askDocuments(page, held, 'after'))?.text;
  if (!now || now === has.text) return;
  const [got, given] = [lettersOf(others(now)), lettersOf(typed)];
  if (got === given || !sameLetters(got, given)) return;
  throw new PbError(
    'E_STATE',
    'the letters of the text stand in another order in the field than they were typed',
    {
      possibleCause: 'this may be because a script of the page moves the caret while a text is typed',
    },
  );
}
