// Going back and forward in a page's history, as the browser's own buttons do.
import type { Page } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { outside } from './session.ts';

/**
 * Go one page back or forward, and wait until the page there is loaded; refused where the history has
 * none, as the browser's button is grey there. Chrome may give back a page it kept whole (its
 * back-forward cache, on in an agent's session as in a person's Chrome), and a page may keep two
 * addresses of its own: neither loads anything, so no load is waited for. DevTools says which it was.
 */
export async function goInHistory(page: Page, to: 'back' | 'forward'): Promise<void> {
  const cdp = await outside(page);
  const there = { waitUntil: 'commit' } as const;
  const go = () => (to === 'back' ? page.goBack(there) : page.goForward(there));
  if (!cdp) {
    await go();
    return page.waitForLoadState('load');
  }
  const [{ frameTree }, history] = await Promise.all([
    cdp.send('Page.getFrameTree'),
    cdp.send('Page.getNavigationHistory'),
  ]);
  if (!history.entries[history.currentIndex + (to === 'back' ? -1 : 1)])
    throw new PbError('E_STATE', `there is no page to go ${to} to`, {
      possibleCause: `this may be because this page is the ${to === 'back' ? 'first' : 'last'} of its tab's history`,
    });
  let nothingLoads = () => {};
  const arrived = new Promise<void>((done) => {
    nothingLoads = done;
  });
  const onNavigated = (e: { frame: { parentId?: string }; type: string }) => {
    if (!e.frame.parentId && e.type === 'BackForwardCacheRestore') nothingLoads();
  };
  const onWithin = (e: { frameId: string }) => {
    if (e.frameId === frameTree.frame.id) nothingLoads();
  };
  cdp.on('Page.frameNavigated', onNavigated);
  cdp.on('Page.navigatedWithinDocument', onWithin);
  try {
    // It stays on: a frame's drawing reads the page's files over this session too (`frame.ts`).
    await cdp.send('Page.enable');
    await go();
    const loaded = page.waitForLoadState('load');
    loaded.catch(() => {});
    await Promise.race([loaded, arrived]);
  } finally {
    cdp.off('Page.frameNavigated', onNavigated);
    cdp.off('Page.navigatedWithinDocument', onWithin);
  }
}
