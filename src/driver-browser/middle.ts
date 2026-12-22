// What a person sees in the middle of an element, asked of Chrome from outside: DevTools' own hit
// test, which sees into shadow roots, open and closed, and into the frames of the page's process.
import type { Page } from '@playwright/test';
import { outside } from './session.ts';

/**
 * The element a person sees in the middle of another one (both by backend id), when the other stands
 * whole in the window as one box; undefined when it does not, or when that cannot be told. Not for an
 * element of a frame of another process.
 */
export async function inMiddleOf(page: Page, backendNodeId: number): Promise<number | undefined> {
  const cdp = await outside(page, 'bell');
  if (!cdp) return undefined;
  const [{ quads }, { cssVisualViewport: at }] = await Promise.all([
    cdp.send('DOM.getContentQuads', { backendNodeId }),
    cdp.send('Page.getLayoutMetrics'),
  ]);
  if (quads.length !== 1) return undefined;
  const xs = quads[0].filter((_, i) => i % 2 === 0);
  const ys = quads[0].filter((_, i) => i % 2 === 1);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (x0 < 0 || y0 < 0 || x1 > at.clientWidth || y1 > at.clientHeight || x1 <= x0 || y1 <= y0)
    return undefined;
  const { backendNodeId: hit } = await cdp.send('DOM.getNodeForLocation', {
    x: Math.round((x0 + x1) / 2 + at.pageX),
    y: Math.round((y0 + y1) / 2 + at.pageY),
  });
  return hit;
}
