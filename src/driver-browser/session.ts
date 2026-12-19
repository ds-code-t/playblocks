// The DevTools session PlayBlocks reads a page through from outside: one for each page (and each
// frame of another process), opened when first asked for and kept while it lives, never closed by a
// read: closing a DevTools session takes the page's virtual passkey devices with it. Nothing of it
// runs in the tab, and it holds no emulation of its own, so what it reads is the page as the screen
// shows it.
import type { CDPSession, Frame, Page } from '@playwright/test';

const sessions = new WeakMap<Page | Frame, Promise<CDPSession | undefined>>();

/**
 * The DevTools session of a page, or of a frame in a process of its own; undefined in a browser that
 * has none (Firefox, WebKit) and for a frame in its page's process (the page's session reads it).
 */
export function outside(target: Page | Frame): Promise<CDPSession | undefined> {
  let s = sessions.get(target);
  if (!s) {
    const context = 'context' in target ? target.context() : target.page().context();
    s = context.newCDPSession(target).catch(() => undefined);
    sessions.set(target, s);
  }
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
