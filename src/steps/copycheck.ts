// The complete copy's self-check: the copy is opened in the same browser at the live page's size and
// scroll, and its picture is compared with a screenshot of the live viewport. Past the threshold the
// copy is marked unreliable for positions and pictures (on its <html> element), so whoever reads it
// (a person, an agent, the copy's views) knows its boxes and pictures may not be what was on screen.
// Everything is read from outside the live page: its screenshot and its scroll come from the browser.
import type { Page } from '@playwright/test';
import { openCopy } from '../driver-browser/index.ts';
import { decodePng, type Image } from '../select/index.ts';

/** Past this share of differing pixels, the copy is unreliable for positions and pictures. */
export const COPY_CHECK_THRESHOLD = 0.1;

export interface CopyCheck {
  /** Share of the viewport's pixels that differ between the live page and the copy (0..1). */
  differs: number;
  reliable: boolean;
}

/** Share of pixels that differ by more than a little in any channel (every 2nd pixel each way). */
export function differingShare(a: Image, b: Image): number {
  const w = Math.min(a.width, b.width);
  const h = Math.min(a.height, b.height);
  if (!w || !h) return 1;
  let seen = 0;
  let off = 0;
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) {
      const i = (y * a.width + x) * 4;
      const j = (y * b.width + x) * 4;
      seen++;
      if (
        Math.abs(a.data[i] - b.data[j]) > 32 ||
        Math.abs(a.data[i + 1] - b.data[j + 1]) > 32 ||
        Math.abs(a.data[i + 2] - b.data[j + 2]) > 32
      )
        off++;
    }
  // A copy of another size than the live page differs where it does not overlap.
  const area = Math.max(a.width * a.height, b.width * b.height);
  return (off + (area - w * h) / 4) / (seen + (area - w * h) / 4);
}

/**
 * Compare a copy with the live viewport, and mark the copy when it is past the threshold. Gives the
 * html (marked or as it was) and the check, or no check when the page cannot be compared here.
 */
export async function checkCopy(
  page: Page,
  html: string,
  threshold = COPY_CHECK_THRESHOLD,
): Promise<{ html: string; check?: CopyCheck }> {
  const browser = page.context().browser();
  const size = page.viewportSize();
  if (!browser || !size || browser.browserType().name() !== 'chromium') return { html };
  const live = decodePng(await page.screenshot({ scale: 'css', animations: 'allow' }));
  let scroll = { x: 0, y: 0 };
  const cdp = await page.context().newCDPSession(page);
  try {
    const m = (await cdp.send('Page.getLayoutMetrics')) as {
      cssVisualViewport?: { pageX: number; pageY: number };
    };
    scroll = { x: m.cssVisualViewport?.pageX ?? 0, y: m.cssVisualViewport?.pageY ?? 0 };
  } finally {
    await cdp.detach().catch(() => {});
  }
  const opened = await openCopy(html, { browser, viewport: size });
  try {
    await opened.page.evaluate(([x, y]) => window.scrollTo(x, y), [scroll.x, scroll.y] as const);
    const copy = decodePng(await opened.page.screenshot({ scale: 'css', animations: 'allow' }));
    const differs = Math.round(differingShare(live, copy) * 1000) / 1000;
    const reliable = differs <= threshold;
    const mark = ` data-pb-check="${differs}"${reliable ? '' : ' data-pb-unreliable="positions pictures"'}`;
    return { html: html.replace(/<html\b/i, `<html${mark}`), check: { differs, reliable } };
  } finally {
    await opened.close();
  }
}
