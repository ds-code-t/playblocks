// A drag in its parts, with the real mouse: taken hold of, carried, let go. A page may draw what is dragged anew
// on the way, and then nothing is in the mouse's hand as it lets go. So the very element is asked for just before
// it: where the page has it no more and letting go changes nothing there, the drag is done once more, on the one
// that stands in its place.
import type { ElementHandle, Locator, Page } from '@playwright/test';
import { PbError } from '../registry/index.ts';

/** How long a page that was let go on has to show that it took the drop (ms). */
const TAKES = 500;

/** Where a drag starts and goes: `reach` brings the mouse on the element, `carry` brings it, pressed, where it goes. */
interface Parts {
  reach(): Promise<void>;
  carry(): Promise<void>;
}

/** Drag an element; `timeout` is how long it may take to be there (ms). */
export async function dragIt(
  page: Page,
  what: Locator | ElementHandle,
  { reach, carry }: Parts,
  timeout?: number,
): Promise<void> {
  for (let again = false; ; again = true) {
    await reach();
    const held = 'elementHandle' in what ? await what.elementHandle({ timeout }) : what;
    try {
      await page.mouse.down();
      await carry();
      // Asked from outside: an element that is on the page no more has no box.
      const lost = !(await held.boundingBox());
      const body = lost && (await held.ownerFrame())?.locator('body');
      const before = body ? await body.innerHTML({ timeout }) : '';
      await page.mouse.up();
      if (!body) return;
      await page.waitForTimeout(TAKES);
      if ((await body.innerHTML({ timeout })) !== before) return;
    } finally {
      if (held !== what) await held.dispose().catch(() => {});
    }
    if (again)
      throw new PbError('E_STATE', 'the page drew it anew while it was dragged, and took no drop', {
        possibleCause:
          'this may be because the page draws it anew at each move of the mouse, so nothing is in its hand as it lets go',
      });
  }
}
