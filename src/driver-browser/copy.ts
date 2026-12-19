// Opening a Drawable copy: a page drawn from a frame (`drawFrame`), which has no scripts and asks no
// server for anything, opened in a browser of its own (or a context of one already open) at the
// window size it was taken at, or another one asked for. Its views (other sizes, one component) and
// the self-check open it here.
import type { Browser, Page } from '@playwright/test';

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
    : await (opts.launch ?? (async () => (await import('@playwright/test')).chromium.launch()))();
  const browser = opts.browser ?? own!;
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  return { page, close: async () => (own ? own.close() : ctx.close()) };
}
