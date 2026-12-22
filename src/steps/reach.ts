// How much a picture covers: `page` (the default: what the
// page shows; works headless), `window` (the whole browser window, with its own bars and anything
// native over it, such as a file picker), or `screen` (every monitor: notifications, other windows,
// the taskbar). An inherited setting, timeline.pictureReach. Window and screen are taken with the platform's
// own helper (the one desktop apps use); a headless run has no desktop, so it falls back to the page
// and says so once.
import type { Page } from '@playwright/test';
import { kept } from '../driver-browser/index.ts';
import { recordEvent } from '../records/index.ts';
import { later } from '../registry/index.ts';

type Reach = 'page' | 'window' | 'screen';

type Grabber = { screenshot(rect: [number, number, number, number]): Promise<Buffer> };
let grabber: Grabber | null | undefined;
let noted = false;

async function platformGrabber(): Promise<Grabber | null> {
  if (grabber !== undefined) return grabber;
  try {
    if (process.platform === 'win32') {
      const { defaultBackend } = await later(() => import('../driver-windows/index.ts'));
      grabber = defaultBackend() as unknown as Grabber;
    } else if (process.platform === 'darwin') {
      const { jxaBackend } = await later(() => import('../driver-mac/index.ts'));
      grabber = jxaBackend() as unknown as Grabber;
    } else if (process.platform === 'linux' && process.env.DISPLAY) {
      const { atspiBackend } = await later(() => import('../driver-linux/index.ts'));
      grabber = atspiBackend() as unknown as Grabber;
    } else grabber = null;
  } catch {
    grabber = null;
  }
  return grabber;
}

/** The rectangle a reach covers, in screen pixels, or undefined when there is no desktop. */
async function reachRect(page: Page, reach: Reach): Promise<[number, number, number, number] | undefined> {
  if (reach === 'page') return undefined;
  const headless = (page.context().browser() as { _options?: { headless?: boolean } } | null)?._options
    ?.headless;
  if (headless !== false && !process.env.PLAYBLOCKS_HEADED) return undefined;
  if (reach === 'window') {
    try {
      const cdp = await kept(page, 'a picture of the window');
      const { bounds } = (await cdp.send('Browser.getWindowForTarget')) as {
        bounds: { left: number; top: number; width: number; height: number };
      };
      return [bounds.left, bounds.top, bounds.width, bounds.height];
    } catch {
      return undefined;
    }
  }
  const { hostFacts } = await later(() => import('../remote/index.ts'));
  const screens = (await hostFacts()).screens;
  if (!screens.length) return undefined;
  const x0 = Math.min(...screens.map((s) => s.x));
  const y0 = Math.min(...screens.map((s) => s.y));
  const x1 = Math.max(...screens.map((s) => s.x + s.width));
  const y1 = Math.max(...screens.map((s) => s.y + s.height));
  return [x0, y0, x1 - x0, y1 - y0];
}

/**
 * A picture at the reach asked for; undefined when it can only be the page here (the caller takes
 * the page's own picture). Never in the page: taken from outside.
 */
export async function pictureAtReach(page: Page, reach: Reach): Promise<Buffer | undefined> {
  if (reach === 'page') return undefined;
  const rect = await reachRect(page, reach);
  const backend = rect ? await platformGrabber() : null;
  if (!rect || !backend) {
    if (!noted) {
      noted = true;
      recordEvent({
        type: 'log',
        level: 'info',
        msg: `timeline.pictureReach ${reach}: no desktop here (headless, or no screen helper), so pictures show the page`,
      });
    }
    return undefined;
  }
  return backend.screenshot(rect);
}
