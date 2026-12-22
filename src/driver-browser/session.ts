// The DevTools session PlayBlocks reads a page through from outside: one for each page (and each
// frame of another process), opened when first asked for and kept while it lives, never closed by a
// read: closing a DevTools session takes the page's virtual passkey devices with it. Nothing of it
// runs in the tab, and it holds no emulation of its own, so what it reads is the page as the screen
// shows it.
import type { CDPSession, Frame, Page } from '@playwright/test';
import { openSession } from '../own/index.ts';
import { PbError } from '../registry/index.ts';

interface Kept {
  session: Promise<CDPSession | undefined>;
  /** How many documents the frame had gone through when it was asked for. */
  turn: number;
}
const sessions = new WeakMap<Page | Frame, Map<string, Kept>>();

const open = (target: Page | Frame) => openSession(target).catch(() => undefined);

const turns = new WeakMap<Frame, number>();
const followed = new WeakSet<Page>();
/** How many documents a frame has gone through; a page's own session goes with it, whatever it shows. */
function turnOf(target: Page | Frame): number {
  if ('context' in target) return 0;
  const page = target.page();
  if (!followed.has(page)) {
    followed.add(page);
    page.on('framenavigated', (f) => turns.set(f, (turns.get(f) ?? 0) + 1));
  }
  return turns.get(target) ?? 0;
}

/**
 * The session of a frame that has gone to another document. It may have moved to a process of its own
 * (another site: an empty frame that gets its page later, a payment or a sign-in), or back to its
 * page's: its session lives while it keeps a process of its own.
 */
async function again(target: Page | Frame, old: Kept['session']): Kept['session'] {
  const cdp = await old;
  const lives = await cdp?.send('Target.getTargetInfo').catch(() => undefined);
  return lives ? cdp : open(target);
}

/**
 * The DevTools session of a page, or of a frame in a process of its own; undefined in a browser that
 * has none (Firefox, WebKit) and for a frame in its page's process (the page's session reads it).
 * `lane` keeps another session for what must not share one with the reads, which leave nothing
 * switched on: a stream (the live picture's screencast, the bell's small pictures, the failure
 * recording's screen) and the list of the page's script worlds (`held.ts`). It is kept and never
 * closed either.
 */
export function outside(
  target: Page | Frame,
  lane: 'reads' | 'screencast' | 'bell' | 'screen' | 'worlds' = 'reads',
): Promise<CDPSession | undefined> {
  let lanes = sessions.get(target);
  if (!lanes) sessions.set(target, (lanes = new Map()));
  const turn = turnOf(target);
  let got = lanes.get(lane);
  if (got?.turn !== turn) {
    got = { session: got ? again(target, got.session) : open(target), turn };
    lanes.set(lane, got);
  }
  return got.session;
}

/**
 * The kept session of a page, or of a frame of another process (the page's own where the frame
 * shares its process), for a read or an input that needs DevTools; refused where a browser has none.
 */
export async function kept(target: Page | Frame, what: string): Promise<CDPSession> {
  const page = 'context' in target ? target : target.page();
  const s = (target !== page ? await outside(target) : undefined) ?? (await outside(page));
  if (!s) throw new PbError('E_UNSUPPORTED', `${what} needs a Chromium browser`);
  return s;
}

/**
 * One DevTools call on the page's session, given up after `timeout` ms: a page that holds a dialog
 * open answers nothing until the dialog is answered.
 */
export async function ask<T>(cdp: CDPSession, method: string, params: object, timeout: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${method} gave no answer in ${timeout} ms`)), timeout);
  });
  try {
    return (await Promise.race([cdp.send(method as never, params as never), late])) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** How many of the screen's pixels one CSS pixel of the page takes: the unit of a window picture. */
export async function screenScale(cdp: CDPSession, timeout = 10_000): Promise<number> {
  const m = await ask<{
    visualViewport?: { clientWidth?: number };
    cssVisualViewport?: { clientWidth?: number };
  }>(cdp, 'Page.getLayoutMetrics', {}, timeout);
  const screen = m.visualViewport?.clientWidth;
  const css = m.cssVisualViewport?.clientWidth;
  return screen && css ? screen / css : 1;
}

/** A page's window and the page beyond it, in CSS pixels. */
interface PageWindow {
  /** How far the window has scrolled into the page. */
  scroll: { x: number; y: number };
  width: number;
  height: number;
  /** The whole page. */
  pageWidth: number;
  pageHeight: number;
}

/** Where the page's window is and how large the page is: from outside where DevTools exist. */
export async function windowOf(page: Page): Promise<PageWindow> {
  const cdp = await outside(page);
  if (!cdp)
    return page.evaluate(() => ({
      scroll: { x: window.scrollX, y: window.scrollY },
      width: window.innerWidth,
      height: window.innerHeight,
      pageWidth: document.documentElement.scrollWidth,
      pageHeight: document.documentElement.scrollHeight,
    }));
  const m = (await cdp.send('Page.getLayoutMetrics')) as {
    cssVisualViewport: { pageX: number; pageY: number; clientWidth: number; clientHeight: number };
    cssContentSize: { width: number; height: number };
  };
  return {
    scroll: { x: m.cssVisualViewport.pageX, y: m.cssVisualViewport.pageY },
    width: m.cssVisualViewport.clientWidth,
    height: m.cssVisualViewport.clientHeight,
    pageWidth: m.cssContentSize.width,
    pageHeight: m.cssContentSize.height,
  };
}
