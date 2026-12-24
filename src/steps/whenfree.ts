// An input given with the hands on a page or an app (`withHands`), where lines may run at once. What it goes to may
// be away, switched off or covered by then, and it may be another line that brings it back: that one's input waits
// for the hands. So none waits for its element with the hands full while others want them. It looks first where it
// had to wait its turn, and Playwright's own wait is called off once the page shows that it is in vain.
import type { Hands, MayWait } from '../driver/index.ts';
import { CalledOff } from '../driver-browser/index.ts';

/** How often what an input waits for is looked at while others want the hands (ms), and how many looks without it call it off. */
const EVERY = 100;
const LOOKS = 2;

/**
 * Give an input, `ready` saying whether what it goes to would take it now, and `waits` round the part of it that
 * waits for that. False where nothing was given and the hands are free again: it is to be waited for, and given its
 * input anew.
 */
export async function givenInTurn(
  hands: Hands,
  ready: () => Promise<boolean>,
  give: (waits: MayWait) => Promise<unknown>,
): Promise<boolean> {
  if (hands.waited && !(await ready())) {
    hands.none();
    return false;
  }
  const waits: MayWait = async (act) => {
    const off = new AbortController();
    let over = false;
    let wake = () => {};
    const watch = async () => {
      for (let without = 0; without < LOOKS; ) {
        await new Promise<void>((r) => {
          wake = r;
          setTimeout(r, EVERY);
        });
        if (over) return;
        without = hands.wanted() && !(await ready()) ? without + 1 : 0;
      }
      off.abort();
    };
    // What goes wrong in looking is not the input's.
    const watching = watch().catch(() => {});
    try {
      await act(off.signal);
    } finally {
      over = true;
      wake();
      await watching;
    }
  };
  try {
    await give(waits);
    return true;
  } catch (e) {
    if (!(e instanceof CalledOff)) throw e;
    hands.none();
    return false;
  }
}
