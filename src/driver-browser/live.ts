// The live end of the pixel source: the page's window as the screen shows it now, sent when the
// screen changes. DevTools' screencast from outside, on the page's kept session (stopped when nobody
// watches, the session kept): no picture is asked for while nothing changes, and the page takes no part.
//
// The bell's small pictures come from it too, at most 160 by 120: Chrome makes them small itself, on
// a DevTools session of their own, so they never stop the Page tab's live picture. The light bell
// asks for one when the page's stamp moved: the screencast is started for that one picture and
// stopped (measured: 16 ms and about a kilobyte). The heavy bell keeps it running, each picture
// acknowledged late, so Chrome sends at most a few a second; the failure recording's screen, at
// full size, is paced the same way.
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

/** How long a page on its way to another address may keep the pictures from starting (ms). */
const LEAVING_MS = 5000;

/**
 * Start a screencast. Chrome refuses one while the page is on its way to another address ("Not
 * attached to an active page"), so it is asked again until the next page stands.
 */
async function startCast(cdp: CDPSession, how: Record<string, unknown>, within = LEAVING_MS): Promise<void> {
  for (const end = Date.now() + within; ; await new Promise((r) => setTimeout(r, 25))) {
    try {
      await cdp.send('Page.startScreencast', how);
      return;
    } catch (e) {
      if (Date.now() > end || !/active page/i.test((e as Error).message)) throw e;
    }
  }
}

/** Stop the screencast when nobody has asked for a picture for this long. */
const IDLE_MS = 5000;

let seq = 0;

class LiveView {
  #page: Page;
  #cdp?: Promise<CDPSession>;
  #frame?: LiveFrame;
  #waiting: (() => void)[] = [];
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
      };
      cdp.on('Page.screencastFrame', this.#onFrame);
      await startCast(cdp, { format: 'jpeg', quality: 60 });
      return cdp;
    })();
    this.#cdp.catch(() => {
      this.#cdp = undefined;
    });
    return this.#cdp;
  }

  /** The screencast stops a few seconds after the last picture was asked for. */
  #rest(): void {
    clearTimeout(this.#idle);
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

/** One picture of the window at full size, for the failure recording. */
interface ScreenPicture {
  /** A JPEG. */
  jpeg: Buffer;
  at: number;
}

type CastFrame = { data: string; sessionId: number; metadata: { deviceWidth: number } };

/**
 * A stream of pictures Chrome sends at a pace: each acknowledged late, so Chrome sends the next only
 * then and at most a few a second cross the session, the newest each time.
 */
interface Pace<P> {
  /** Its own DevTools session, so it never stops another stream. */
  lane: 'bell' | 'screen';
  /** What the screencast is started with. */
  start: Record<string, unknown>;
  /** How late each picture is acknowledged (ms). */
  lateMs: number;
  picture(f: CastFrame): P;
}

/** The bell's small pictures: at most 160 by 120, PNG, made small by Chrome itself. */
const BELL: Pace<SmallPicture> = {
  lane: 'bell',
  start: { format: 'png', maxWidth: 160, maxHeight: 120 },
  lateMs: 250,
  picture: (f) => {
    const png = Buffer.from(f.data, 'base64');
    const image = decodePng(png);
    return { image, png, at: Date.now(), scale: f.metadata.deviceWidth / image.width };
  },
};

/**
 * The screen at full size, JPEG quality 60, about five a second: Chrome keeps about three pictures
 * unacknowledged in flight, so each is acknowledged 600 ms late.
 */
const SCREEN: Pace<ScreenPicture> = {
  lane: 'screen',
  start: { format: 'jpeg', quality: 60 },
  lateMs: 600,
  picture: (f) => ({ jpeg: Buffer.from(f.data, 'base64'), at: Date.now() }),
};

/** A paced stream of one page, while it runs. */
interface Stream<P> {
  cdp: CDPSession;
  newest?: P;
  each: Set<(p: P) => void>;
  /** Chrome sends pictures from here on; it fails where the page gives none. */
  started: Promise<void>;
  off(): void;
}

class PacedView<P> {
  readonly #page: Page;
  readonly #pace: Pace<P>;
  #stream?: Stream<P>;
  /** One picture being taken. */
  #once?: Promise<P | undefined>;

  constructor(page: Page, pace: Pace<P>) {
    this.#page = page;
    this.#pace = pace;
  }

  async #session(): Promise<CDPSession | undefined> {
    if (this.#page.isClosed()) return undefined;
    return outside(this.#page, this.#pace.lane);
  }

  /** One picture now: the stream's newest while it runs, else the screencast started for one. */
  once(timeout: number): Promise<P | undefined> {
    if (this.#stream) return Promise.resolve(this.#stream.newest);
    this.#once ??= this.#take(timeout).finally(() => {
      this.#once = undefined;
    });
    return this.#once;
  }

  async #take(timeout: number): Promise<P | undefined> {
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
      await startCast(cdp, this.#pace.start, timeout);
      const f = await got;
      if (f) await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      return f && this.#pace.picture(f);
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
      if (onFrame) cdp.off('Page.screencastFrame', onFrame as never);
      await cdp.send('Page.stopScreencast').catch(() => {});
    }
  }

  /** Every picture as the screen changes, each acknowledged late; returns the way to stop. */
  async stream(each: (p: P) => void): Promise<() => Promise<void>> {
    if (!this.#stream) {
      await this.#once;
      const cdp = await this.#session();
      if (!cdp) throw new PbError('E_UNSUPPORTED', 'pictures of a page as it changes need DevTools');
      this.#stream ??= this.#run(cdp);
    }
    const s = this.#stream;
    s.each.add(each);
    const stop = async () => {
      s.each.delete(each);
      if (s.each.size || this.#stream !== s) return;
      this.#stream = undefined;
      s.off();
      await s.cdp.send('Page.stopScreencast').catch(() => {});
    };
    try {
      await s.started;
    } catch (e) {
      await stop();
      throw e;
    }
    return stop;
  }

  #run(cdp: CDPSession): Stream<P> {
    const onFrame = (f: CastFrame) => {
      const p = this.#pace.picture(f);
      s.newest = p;
      for (const fn of s.each) fn(p);
      setTimeout(() => {
        if (this.#stream === s)
          cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      }, this.#pace.lateMs).unref();
    };
    cdp.on('Page.screencastFrame', onFrame as never);
    const s: Stream<P> = {
      cdp,
      each: new Set(),
      started: startCast(cdp, this.#pace.start),
      off: () => cdp.off('Page.screencastFrame', onFrame as never),
    };
    return s;
  }
}

const paced = new WeakMap<Page, Map<Pace<unknown>, PacedView<unknown>>>();
const pacedOf = <P>(page: Page, pace: Pace<P>): PacedView<P> => {
  let all = paced.get(page);
  if (!all) paced.set(page, (all = new Map()));
  let v = all.get(pace as Pace<unknown>);
  if (!v) all.set(pace as Pace<unknown>, (v = new PacedView(page, pace as Pace<unknown>)));
  return v as PacedView<P>;
};

/**
 * One small picture of the page's window now, or undefined where the browser has no DevTools, the
 * page is gone or no picture came within `timeout` ms (a page holding a dialog open sends none).
 */
export function smallPicture(page: Page, timeout = 1000): Promise<SmallPicture | undefined> {
  return pacedOf(page, BELL).once(timeout);
}

/**
 * Every small picture of the page's window as the screen changes, each acknowledged late (the
 * heavy bell), handed to `each` until the function this resolves to is called. Fails where the
 * browser has no DevTools.
 */
export function smallPictures(page: Page, each: (p: SmallPicture) => void): Promise<() => Promise<void>> {
  return pacedOf(page, BELL).stream(each);
}

/**
 * Every picture of the page's window at full size as the screen changes, at most five a second
 * (the failure recording's screen), until the function this resolves to is called. Fails where the
 * browser has no DevTools.
 */
export function screenPictures(page: Page, each: (p: ScreenPicture) => void): Promise<() => Promise<void>> {
  return pacedOf(page, SCREEN).stream(each);
}
