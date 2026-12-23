// The wheel, as a person turns it over what does not show all it holds.
import type { ElementHandle, Locator, Page } from '@playwright/test';

/** How long a page's own script takes to move a box after the wheel (ms). */
const SCRIPT = 60;

/**
 * Turn the wheel where the mouse is. A box that its page scrolls itself (`over`) may take a turn sideways for
 * one up or down, unless Shift is held, as a person holds it who has a wheel alone: where nothing in it went
 * sideways, what went the other way is turned back, and it is turned once more with Shift.
 */
export async function turnWheel(
  page: Page,
  dx: number,
  dy: number,
  over?: Locator | ElementHandle<Element>,
): Promise<void> {
  const inIt = ':scope > *';
  const held = dx && over ? ('locator' in over ? over.locator(inIt).first() : await over.$(inIt)) : undefined;
  const was = await held?.boundingBox();
  await page.mouse.wheel(dx, dy);
  if (!was) return;
  await page.waitForTimeout(SCRIPT);
  const now = await held!.boundingBox().catch(() => null);
  if (!now || Math.abs(now.x - was.x) > 0.5) return;
  const back = Math.round(dy - (was.y - now.y));
  if (back) await page.mouse.wheel(0, back);
  await page.keyboard.down('Shift');
  try {
    await page.mouse.wheel(dx, 0);
  } finally {
    await page.keyboard.up('Shift');
  }
}
