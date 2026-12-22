// The Drawable copy's self-check: the drawing of a frame is opened in the same browser at the live
// page's size and scroll, and its picture is compared with a picture of the live window. Past the
// threshold the drawing is unreliable for positions and pictures, and the diagnosis says so, so
// whoever reads it (a person, an agent) knows its boxes and pictures may not be what was on screen.
// Everything is read from outside the live page: its picture and its scroll come from the browser.
import type { Page } from '@playwright/test';
import { openCopy, shot, windowOf } from '../driver-browser/index.ts';
import { decodePng, type Image } from '../select/index.ts';

/** Past this share of differing pixels, the drawing is unreliable for positions and pictures. */
const COPY_CHECK_THRESHOLD = 0.1;

interface CopyCheck {
  /** Share of the viewport's pixels that differ between the live page and the copy (0..1). */
  differs: number;
  reliable: boolean;
}

/** Share of pixels that differ by more than a little in any channel (every 2nd pixel each way). */
function differingShare(a: Image, b: Image): number {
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
  // A drawing of another size than the live page differs where it does not overlap.
  const area = Math.max(a.width * a.height, b.width * b.height);
  return (off + (area - w * h) / 4) / (seen + (area - w * h) / 4);
}

/**
 * Compare a drawing of the page (`drawFrame`) with the live window: the check, or nothing when the
 * page cannot be compared here.
 */
export async function checkCopy(
  page: Page,
  html: string,
  threshold = COPY_CHECK_THRESHOLD,
): Promise<CopyCheck | undefined> {
  const browser = page.context().browser();
  const size = page.viewportSize();
  if (!browser || !size || browser.browserType().name() !== 'chromium') return undefined;
  const live = decodePng(await shot(page, { scale: 'css', measured: true }));
  const { scroll } = await windowOf(page);
  const opened = await openCopy(html, { browser, viewport: size });
  try {
    await opened.page.evaluate(([x, y]) => window.scrollTo(x, y), [scroll.x, scroll.y] as const);
    const copy = decodePng(await shot(opened.page, { scale: 'css', measured: true }));
    const differs = Math.round(differingShare(live, copy) * 1000) / 1000;
    return { differs, reliable: differs <= threshold };
  } finally {
    await opened.close();
  }
}
