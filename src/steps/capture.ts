// One capture per page per moment (composite rebuild C4 and C7; docs/design.md, "The rebuild").
// Picture queries, the closed-root and canvas stand-ins and {{page: ...}} read the same composite
// snapshot instead of each capturing the page again. A capture is reused while the page has not
// changed: the same URL, scroll and viewport, and the same change count (a counter in the page
// that DOM mutations, input, focus and canvas drawing bump), and for at most a short time, since
// CSS animations and hover change what is on screen without any of these.
import type { Page } from '@playwright/test';
import type { BrowserDriver } from '../driver-browser/index.ts';
import type { SnapshotFile } from '../snapshot/index.ts';

/** How long an unchanged capture is reused (ms). */
export const CAPTURE_REUSE_MS = 750;

interface Kept {
  key: string;
  at: number;
  file: SnapshotFile;
  driver: BrowserDriver;
}

const kept = new WeakMap<Page, Kept>();
let reused = 0;
let moment = 0;

/** A new phrase starts: captures from before it are never reused (it may act on the page). */
export function newMoment(): void {
  moment++;
}

/** The page's change key: URL, scroll, viewport and change count (installs the counter once). */
export async function changeKey(page: Page): Promise<string> {
  return page
    .evaluate(() => {
      const w = window as any;
      const k = Symbol.for('playblocks.changes');
      if (!w[k]) {
        const c = { n: 0 };
        w[k] = c;
        const bump = () => {
          c.n++;
        };
        new MutationObserver(bump).observe(document, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
        for (const t of ['input', 'change', 'focusin', 'focusout', 'toggle', 'transitionend', 'animationend'])
          document.addEventListener(t, bump, true);
        // A fresh counter knows nothing about what happened before it: start unmatched.
        c.n = 1;
      }
      return `${location.href}|${w[k].n}|${scrollX},${scrollY}|${innerWidth}x${innerHeight}`;
    })
    .then((k) => `${moment}|${k}`)
    .catch(() => `gone:${Date.now()}`);
}

/** The composite snapshot of the page now, reusing the last one while nothing changed. */
export async function pageCapture(
  page: Page,
): Promise<{ file: SnapshotFile; driver: BrowserDriver; reused: boolean }> {
  const key = await changeKey(page);
  const k = kept.get(page);
  if (k && k.key === key && Date.now() - k.at <= CAPTURE_REUSE_MS && !key.startsWith('gone:')) {
    reused++;
    return { file: k.file, driver: k.driver, reused: true };
  }
  const { BrowserDriver } = await import('../driver-browser/index.ts');
  const driver = new BrowserDriver(page);
  const { applyOverrides } = await import('../snapshot/index.ts');
  const file = applyOverrides(await driver.snapshot());
  // The capture itself may bump the counter (closed roots are handed over): key it after.
  kept.set(page, { key: await changeKey(page), at: Date.now(), file, driver });
  return { file, driver, reused: false };
}

/** The last capture of the page if it is still current, without capturing. */
export async function currentCapture(page: Page): Promise<SnapshotFile | undefined> {
  const k = kept.get(page);
  if (!k || Date.now() - k.at > CAPTURE_REUSE_MS) return undefined;
  return k.key === (await changeKey(page)) ? k.file : undefined;
}

/** Forget the page's capture (after an action the page may not have noticed yet). */
export function dropCapture(page: Page): void {
  kept.delete(page);
}

/** How many captures were reused in this process (for timing reports and tests). */
export function captureStats(): { reused: number } {
  return { reused };
}
