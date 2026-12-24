// A drag in its parts, with the real mouse: taken hold of, carried, let go. A page may draw what is dragged anew
// on the way, as a list does that is loaded once more after the drop before, and then nothing is in the mouse's hand
// as it lets go. So the very element is asked for just before that. Where the page has another in its place, the
// mouse stays where it is until the page stands still, and lets go then: a page that carries on with the one it drew
// answers that, and where nothing answers, the drag is done once more, on the one that stands there.
//
// What Chrome itself drags (`draggable`) is what stands under the press at the first move after it: another row,
// where the list moved up in between. So that move is made at once, and what stands there now is asked.
import type { ElementHandle, Locator, Page, Request } from '@playwright/test';
import { PbError } from '../registry/index.ts';

/** How long a page that was let go on has to show that it took the drop (ms). */
const TAKES = 500;
/** How long a page may take to stand still again once it drew what is dragged anew (ms). */
const SETTLES = 2000;
/** How often it is looked at meanwhile (ms). */
const LOOKS = 80;
/** The most goes a drag has, and the most times the mouse is brought on one that moves. */
const GOES = 3;

/**
 * Where a drag starts and goes: `reach` brings the mouse on the element, `carry` brings it, pressed, where it goes.
 * `on`: where on the element it is taken hold of, from the corner of its box, where that is not its middle.
 */
interface Parts {
  reach(): Promise<void>;
  carry(): Promise<void>;
  on?: { x: number; y: number };
}

/** How far the mouse goes for Chrome to begin a drag of its own (px). */
const BEGINS = 5;

type Box = { x: number; y: number; width: number; height: number };
const sameSpot = (a: Box | null, b: Box | null) => !!a && !!b && Math.hypot(a.x - b.x, a.y - b.y) < 1;

/** The very element, with the mouse on it: the page may have drawn it anew, or moved it, as the mouse came. */
async function inReach(
  what: Locator | ElementHandle,
  reach: () => Promise<void>,
  timeout?: number,
): Promise<{ held: ElementHandle; at: Box | null }> {
  for (let n = 1; ; n++) {
    const held = 'elementHandle' in what ? await what.elementHandle({ timeout }) : what;
    const was = await held.boundingBox();
    await reach();
    const at = await held.boundingBox();
    if (sameSpot(was, at) || n === GOES) return { held, at };
    if (held !== what) await held.dispose().catch(() => {});
  }
}

/** Whether what Chrome began to drag, of its own, is the one that was pressed `at` a place. */
async function isInHand(
  page: Page,
  what: Locator | ElementHandle,
  held: ElementHandle,
  at: Box,
  on = { x: at.width / 2, y: at.height / 2 },
): Promise<boolean> {
  await page.mouse.move(at.x + on.x + BEGINS, at.y + on.y);
  if (await held.boundingBox()) return true;
  const now = await what.boundingBox({ timeout: LOOKS }).catch(() => null);
  return sameSpot(at, now);
}

/** Let go of one that the page has drawn anew: whether it took the drop. */
async function letGoOf(
  page: Page,
  what: Locator | ElementHandle,
  held: ElementHandle,
  timeout?: number,
): Promise<boolean> {
  const wait = () => page.waitForTimeout(LOOKS);
  const again = 'count' in what ? what : undefined;
  const isThere = async () => !again || (await again.count()) > 0;
  const box = async () =>
    again && JSON.stringify(await again.boundingBox({ timeout: LOOKS }).catch(() => null));
  const body = (await held.ownerFrame())?.locator('body');
  const looks = async () => `${await box()} ${await body?.innerHTML({ timeout })}`;
  let before = '';
  for (const end = Date.now() + SETTLES; ; await wait()) {
    const [there, now] = [await isThere(), await looks()];
    if ((there && now === before) || Date.now() > end) break;
    before = now;
  }
  // One that is on the page still, and not drawn, is hidden by it while it is carried.
  if (again && (await isThere()) && (await box()) === 'null') {
    await page.mouse.up();
    return true;
  }
  let asked = false;
  const hear = (r: Request) => {
    asked ||= /^(document|fetch|xhr)$/.test(r.resourceType());
  };
  page.on('request', hear);
  try {
    await page.mouse.up();
    for (const end = Date.now() + TAKES; Date.now() < end; ) {
      await wait();
      if (asked || (await looks()) !== before) return true;
    }
    return false;
  } finally {
    page.off('request', hear);
  }
}

/** Drag an element; `timeout` is how long it may take to be there (ms). */
export async function dragIt(
  page: Page,
  what: Locator | ElementHandle,
  { reach, carry, on }: Parts,
  timeout?: number,
): Promise<void> {
  for (let go = 1; go <= GOES; go++) {
    const { held, at } = await inReach(what, reach, timeout);
    try {
      const itself = await held.$('xpath=ancestor-or-self::*[@draggable="true"]');
      await page.mouse.down();
      if (itself && at && !(await isInHand(page, what, held, at, on))) {
        await page.mouse.up();
        continue;
      }
      await carry();
      // Asked from outside: an element that is on the page no more has no box.
      if (await held.boundingBox()) return await page.mouse.up();
      if (await letGoOf(page, what, held, timeout)) return;
    } finally {
      if (held !== what) await held.dispose().catch(() => {});
    }
  }
  throw new PbError('E_STATE', 'the page drew it anew while it was dragged, and took no drop', {
    possibleCause:
      'this may be because the page draws it anew at each move of the mouse, so nothing is in its hand as it lets go',
  });
}
