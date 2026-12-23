// A page may draw a field anew while a text goes into it: the letters still to come go nowhere, and the field
// that stands there now holds a part of them, or none. So once the text is given, the surface says whether the
// page drew the very element away before the text was in it whole. Then the one that stands there now is given it,
// once, unless it says it already. One the page drew anew with the whole text in hand (a box of tags, a scanner's
// field) did with it what it does.
import { PbError, valueShort } from '../registry/index.ts';
import type { DoKit } from './doers.ts';

const lettersOf = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

/** Whether what a field holds says a text, whatever its mask or its rules wrote round the letters; its beginning does not. */
const says = (value: string, text: string): boolean =>
  value.trim() === text.trim() ||
  (!!lettersOf(text) && !text.startsWith(value) && lettersOf(value).includes(lettersOf(text)));

/** What is given to a field. */
interface Given {
  /** What it is to hold in the end. */
  whole: string;
  /** The text that goes in; none in a field drawn in parts (a date), whose keys are not its letters. */
  text?: string;
  /** What stood there, where the text goes in after it: it has to stand there again first. */
  after?: string;
}

/** Give a field a text, and once more where the page drew it anew meanwhile. */
export async function filledIn(
  hit: unknown,
  { whole, text, after }: Given,
  { surface, mode }: DoKit,
  give: () => Promise<void>,
): Promise<void> {
  const it = text === undefined ? { value: whole } : { letters: Array.from(text).length };
  for (let again = false; ; again = true) {
    const drawnAway = await surface.drawnAway?.(hit);
    let failed: unknown;
    try {
      await give();
    } catch (e) {
      failed = e;
    }
    const now = (await drawnAway?.(it)) ? await surface.look(hit) : undefined;
    // Not drawn anew, or gone with nothing in its place.
    if (!now?.role) {
      if (failed) throw failed;
      return;
    }
    const value = now.value ?? '';
    if (says(value, whole)) return;
    if (again)
      throw (
        failed ??
        new PbError(
          'E_STATE',
          `the page drew the field anew while the text went in; it holds ${valueShort(value)}`,
          {
            possibleCause:
              'this may be because the page draws it anew at each letter, and what is typed after that goes nowhere',
          },
        )
      );
    if (after !== undefined && value !== after)
      await surface.input(hit, { text: after, how: mode === 'full' ? 'set' : 'replace' });
  }
}
