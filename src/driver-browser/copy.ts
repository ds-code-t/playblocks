// Opening a Drawable copy: a page drawn from a frame (`drawFrame`), which has no scripts and asks no
// server for anything, opened in a browser of its own (or a context of one already open) at the
// window size it was taken at, or another one asked for. Its views (other sizes, one component) and
// the self-check open it here.
import type { Browser, Page } from '@playwright/test';
import { later } from '../registry/index.ts';

export async function openCopy(
  html: string,
  opts: {
    viewport?: { width: number; height: number };
    /** Starts a browser when none is given (Chrome by default). */
    launch?: () => Promise<Browser>;
    /** A browser already open: only a context and a page are opened in it. */
    browser?: Browser;
  } = {},
): Promise<{ page: Page; close: () => Promise<void> }> {
  const viewport = opts.viewport ?? { width: 1280, height: 720 };
  const own = opts.browser
    ? undefined
    : await (
        opts.launch ?? (async () => (await later(() => import('@playwright/test'))).chromium.launch())
      )();
  const browser = opts.browser ?? own!;
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  // The page closes before its context: after a test has failed, Playwright takes a picture of each
  // page of a context that closes, and the copy is PlayBlocks' own, never the test's.
  return {
    page,
    close: async () => {
      await page.close();
      await (own ? own.close() : ctx.close());
    },
  };
}
