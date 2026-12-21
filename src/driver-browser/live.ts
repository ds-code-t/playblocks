// The live end of the pixel source: the page's window as the screen shows it now, sent when the
// screen changes. DevTools' screencast from outside, on the page's kept session (stopped when nobody
// watches, the session kept): no picture is asked for while nothing changes, and the page takes no part.
//
// The bell's small pictures come from it too, at most 160 by 120: Chrome makes them small itself, on
// a DevTools session of their own, so they never stop the Page tab's live picture. The light bell
// asks for one when the page's stamp moved: the screencast is started for that one picture and
// stopped (measured: 16 ms and about a kilobyte). The heavy bell keeps it running, each picture
// acknowledged late, so Chrome sends at most a few a second.
import type { CDPSession, Page } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { decodePng, type Image } from '../select/index.ts';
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

/** How big Chrome makes a small picture, at most. */
const SIZE = { maxWidth: 160, maxHeight: 120 };
/** How late the heavy bell acknowledges each picture (ms): Chrome sends the next only then. */
const LATE_MS = 250;

/** One small picture of the window. */
export interface SmallPicture {
  image: Image;
  /** Its PNG bytes, as Chrome sent them. */
  png: Buffer;
  /** When it came (ms, this computer's clock). */
  at: number;
  /** The window's CSS pixels for one pixel of the picture. */
  scale: number;
}

type CastFrame = { data: string; sessionId: number; metadata: { deviceWidth: number } };

const pictureOf = (f: CastFrame): SmallPicture => {
  const png = Buffer.from(f.data, 'base64');
  const image = decodePng(png);
  return { image, png, at: Date.now(), scale: f.metadata.deviceWidth / image.width };
};

/** The heavy bell's stream of one page. */
interface Stream {
  cdp: CDPSession;
  newest?: SmallPicture;
  each: Set<(p: SmallPicture) => void>;
  off?: () => void;
}

class SmallView {
  readonly #page: Page;
  /** The heavy bell's stream, while it runs. */
  #stream?: Stream;
  /** One picture being taken. */
  #once?: Promise<SmallPicture | undefined>;

  constructor(page: Page) {
    this.#page = page;
  }

  async #session(): Promise<CDPSession | undefined> {
    if (this.#page.isClosed()) return undefined;
    return outside(this.#page, 'bell');
  }

  /** One picture now: the stream's newest while it runs, else the live picture started for one. */
  once(timeout: number): Promise<SmallPicture | undefined> {
    if (this.#stream) return Promise.resolve(this.#stream.newest);
    this.#once ??= this.#take(timeout).finally(() => {
      this.#once = undefined;
    });
    return this.#once;
  }

  async #take(timeout: number): Promise<SmallPicture | undefined> {
    const cdp = await this.#session();
    if (!cdp) return undefined;
    let onFrame: ((f: CastFrame) => void) | undefined;
    let timer: NodeJS.Timeout | undefined;
    try {
      const got = new Promise<CastFrame | undefined>((done) => {
        onFrame = done;
        timer = setTimeout(() => done(undefined), timeout);
        cdp.on('Page.screencastFrame', onFrame as never);
      });
      await cdp.send('Page.startScreencast', { format: 'png', ...SIZE });
      const f = await got;
      if (f) await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      return f && pictureOf(f);
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
      if (onFrame) cdp.off('Page.screencastFrame', onFrame as never);
      await cdp.send('Page.stopScreencast').catch(() => {});
    }
  }

  /** Every small picture as the screen changes, each acknowledged late; returns the way to stop. */
  async stream(each: (p: SmallPicture) => void): Promise<() => Promise<void>> {
    if (!this.#stream) {
      await this.#once;
      const cdp = await this.#session();
      if (!cdp) return async () => {};
      const s: Stream = { cdp, each: new Set() };
      this.#stream = s;
      const onFrame = (f: CastFrame) => {
        const p = pictureOf(f);
        s.newest = p;
        for (const fn of s.each) fn(p);
        setTimeout(() => {
          if (this.#stream === s)
            cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
        }, LATE_MS).unref();
      };
      cdp.on('Page.screencastFrame', onFrame as never);
      s.off = () => cdp.off('Page.screencastFrame', onFrame as never);
      await cdp.send('Page.startScreencast', { format: 'png', ...SIZE }).catch(() => undefined);
    }
    const s = this.#stream;
    if (!s) return async () => {};
    s.each.add(each);
    return async () => {
      s.each.delete(each);
      if (s.each.size || this.#stream !== s) return;
      this.#stream = undefined;
      s.off?.();
      await s.cdp.send('Page.stopScreencast').catch(() => {});
    };
  }
}

const smallViews = new WeakMap<Page, SmallView>();
const smallViewOf = (page: Page): SmallView => {
  let v = smallViews.get(page);
  if (!v) smallViews.set(page, (v = new SmallView(page)));
  return v;
};

/**
 * One small picture of the page's window now, or undefined where the browser has no DevTools, the
 * page is gone or no picture came within `timeout` ms (a page holding a dialog open sends none).
 */
export function smallPicture(page: Page, timeout = 1000): Promise<SmallPicture | undefined> {
  return smallViewOf(page).once(timeout);
}

/**
 * Every small picture of the page's window as the screen changes, each acknowledged late (the
 * heavy bell), handed to `each` until the function this resolves to is called.
 */
export function smallPictures(page: Page, each: (p: SmallPicture) => void): Promise<() => Promise<void>> {
  return smallViewOf(page).stream(each);
}
