// Where a line left the mouse and the focus on a page, for its next input that names no thing (`press "x"`, `move the
// mouse by '40, 0'`). Between two phrases of it another line may have pressed or typed something: the line then goes
// on where it was, as a person goes back to the field they were in, and stops where it cannot.
import type { Locator, Page } from '@playwright/test';
import { type Hands, onTakenOver } from '../driver/index.ts';
import { keepFocus } from '../driver-browser/index.ts';
import { PbError } from '../registry/index.ts';

type Point = { x: number; y: number };

/**
 * Where the mouse is, per page: a point, or the element it last clicked or hovered (its centre is
 * read only when a mouse path needs it, so ordinary steps pay nothing).
 */
export const mouseAt = new WeakMap<Page, Point | Locator>();

/** The point the mouse of a page is at, or was at as another line took it; undefined where that is not known. */
export async function mousePoint(page: Page, hands?: Hands): Promise<Point | undefined> {
  const left = hands?.left();
  const m = left ? (left.mouse as Point | Locator | undefined) : mouseAt.get(page);
  if (!m || 'x' in m) return m;
  const b = await m.boundingBox({ timeout: 300 }).catch(() => null);
  return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : undefined;
}

/** How long a page is asked what has the focus (ms): one that a dialog stands over gives no answer. */
const TELLS_IN = 1000;

const isPage = (on: object | string): on is Page => typeof on === 'object' && 'mainFrame' in on;

onTakenOver(async (on) => {
  if (!isPage(on)) return undefined;
  const mouse = mouseAt.get(on);
  let late: NodeJS.Timeout | undefined;
  const no = new Promise<undefined>((ok) => (late = setTimeout(() => ok(undefined), TELLS_IN)));
  const kept = await Promise.race([keepFocus(on).catch(() => undefined), no]).finally(() =>
    clearTimeout(late),
  );
  return { mouse, focus: async () => (await kept?.back()) ?? false, free: () => kept?.free() };
});

/** Before a key or a text that names no thing: the focus is where this line left it, whatever another did since. */
export async function focusBack(hands: Hands): Promise<void> {
  const left = hands.left();
  if (!left || (await left.focus())) return;
  throw new PbError('E_STATE', 'another line has used the keyboard since, and the focus cannot be put back', {
    possibleCause:
      'this may be because what had the focus is gone, or nothing tells what it was; a line that names the thing needs no focus: press "x" on the "City" Textbox',
  });
}
