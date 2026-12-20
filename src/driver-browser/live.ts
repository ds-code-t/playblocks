// The live end of the pixel source: the page's window as the screen shows it now, sent when the
// screen changes. DevTools' screencast from outside, on the page's kept session (stopped when nobody
// watches, the session kept): no picture is asked for while nothing changes, and the page takes no part.
import type { CDPSession, Page } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { outside } from './session.ts';

type ScreencastFrame = {
  data: string;
  sessionId: number;
  metadata: { deviceWidth: number; deviceHeight: number };
};

/** One picture of the live window. */
interface LiveFrame {
  /** Counts up with every picture, of whichever page: a later picture has a higher one. */
  seq: number;
  /** A JPEG, base64. */
  data: string;
  /** The window in CSS pixels: a point on the picture is a point of the page by these. */
  width: number;
  height: number;
}

/** Stop the screencast when nobody has asked for a picture for this long. */
const IDLE_MS = 5000;

let seq = 0;

class LiveView {
  #page: Page;
  #cdp?: Promise<CDPSession>;
  #frame?: LiveFrame;
  #waiting: (() => void)[] = [];
  #watchers = new Set<(frame: LiveFrame) => void>();
  #idle?: NodeJS.Timeout;
  #onFrame?: (f: ScreencastFrame) => void;

  constructor(page: Page) {
    this.#page = page;
  }

  #start(): Promise<CDPSession> {
    clearTimeout(this.#idle);
    this.#cdp ??= (async () => {
      const cdp = await outside(this.#page, 'screencast');
      if (!cdp)
        throw new PbError('E_UNSUPPORTED', 'the live picture of a page needs DevTools', {
          possibleCause: 'this may be because the browser is not Chrome or Edge',
        });
      this.#onFrame = (f) => {
        cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
        const frame = {
          seq: ++seq,
          data: f.data,
          width: Math.round(f.metadata.deviceWidth),
          height: Math.round(f.metadata.deviceHeight),
        };
        this.#frame = frame;
        for (const w of this.#waiting.splice(0)) w();
        for (const w of this.#watchers) w(frame);
      };
      cdp.on('Page.screencastFrame', this.#onFrame);
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60 });
      return cdp;
    })();
    this.#cdp.catch(() => {
      this.#cdp = undefined;
    });
    return this.#cdp;
  }

  /** With nobody watching, the screencast stops a few seconds after the last picture was asked for. */
  #rest(): void {
    clearTimeout(this.#idle);
    if (this.#watchers.size) return;
    this.#idle = setTimeout(() => void this.stop(), IDLE_MS);
    this.#idle.unref();
  }

  /** The newest picture after `after`, waiting up to `within` ms for the screen to change. */
  async next(after: number, within: number): Promise<LiveFrame | undefined> {
    await this.#start();
    try {
      if (!this.#frame || this.#frame.seq <= after)
        await new Promise<void>((done) => {
          const timer = setTimeout(done, within);
          this.#waiting.push(() => {
            clearTimeout(timer);
            done();
          });
        });
      return this.#frame && this.#frame.seq > after ? this.#frame : undefined;
    } finally {
      this.#rest();
    }
  }

  /** Every picture as it comes, until the function handed back is called. */
  async watch(each: (frame: LiveFrame) => void): Promise<() => void> {
    await this.#start();
    this.#watchers.add(each);
    return () => {
      this.#watchers.delete(each);
      this.#rest();
    };
  }

  async stop(): Promise<void> {
    clearTimeout(this.#idle);
    const cdp = await this.#cdp?.catch(() => undefined);
    this.#cdp = undefined;
    this.#frame = undefined;
    for (const w of this.#waiting.splice(0)) w();
    if (!cdp) return;
    if (this.#onFrame) cdp.off('Page.screencastFrame', this.#onFrame);
    this.#onFrame = undefined;
    await cdp.send('Page.stopScreencast').catch(() => {});
  }
}

const views = new WeakMap<Page, LiveView>();

const viewOf = (page: Page): LiveView => {
  let v = views.get(page);
  if (!v) {
    v = new LiveView(page);
    views.set(page, v);
  }
  return v;
};

/**
 * The page's window as it shows now: the newest picture later than `after` (a picture's `seq`; 0
 * for the first), waiting up to `within` ms for the screen to change, and undefined when it did
 * not. The screencast starts with the first call and stops by itself a few seconds after the last.
 */
export function livePicture(page: Page, after = 0, within = 5000): Promise<LiveFrame | undefined> {
  return viewOf(page).next(after, within);
}

/**
 * Every picture of the page's window as the screen changes, handed to `each` until the function
 * this resolves to is called. Fails where the browser has no DevTools.
 */
export function watchPictures(page: Page, each: (frame: LiveFrame) => void): Promise<() => void> {
  return viewOf(page).watch(each);
}
