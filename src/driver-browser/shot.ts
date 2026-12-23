// The one pixel source for a browser page: every stored picture of a page is taken here.
//
// A picture of the window is DevTools' capture, taken from outside on PlayBlocks' own session and
// with no clip, so the page cannot notice it: no script, no style, no resize. (A clip is never sent
// to Chrome on that session: it would put the page back to the screen's own pixel ratio, which a
// page under an emulated one can see.) The picture comes in the screen's pixels. A part of the
// window is cut from it here, what must not show is painted over here, and a picture asked for in
// CSS pixels is resized here: the page takes no part in any of it.
//
// A picture beyond the window (`fullPage`) is the one a page can notice: Chrome lays the page out at
// that size for the instant of the shot, which fires the page's resize event. Playwright takes it,
// on its own session, which holds the page's emulation; the text caret is left as it is, so nothing
// is written into the page. A browser without DevTools (Firefox, WebKit) is pictured the same way.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { CDPSession, Page } from '@playwright/test';
import { mayRun, PbError, type Reach } from '../registry/index.ts';
import { COVER, crop, decodePng, encodePng, type Image, resize } from '../select/index.ts';
import { sourceLevel } from '../snapshot/index.ts';
import { ask, outside, screenScale } from './session.ts';

/** A rectangle of a picture, in CSS pixels. */
export interface PictureBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What must not show in a picture, as asked at one moment. */
export interface Unshown {
  /** Where it stands. */
  boxes: PictureBox[];
  /** It came, went, changed or moved just now: it may have stood elsewhere since it was asked before. */
  passed: boolean;
  /**
   * A style turned it round since then, or it came and was gone again: at one place both times, or at none, it may
   * have been anywhere between them.
   */
  turned?: boolean;
  /** Where it stood in the frames since then, where that is not one place alone: a box round all of it. */
  been?: PictureBox[];
  /** The picture may be older than the first of those frames: it may show it beside that box, on its way there. */
  before?: boolean;
}

/** Whether what must not show stood still, stayed and was all that there was since it was asked before. */
const stood = (u: Unshown): boolean => !u.passed && !u.turned && !u.been?.length;

interface ShotOptions {
  /** PNG unless JPEG is asked for. A picture that was cut, painted over or resized is always a PNG. */
  type?: 'png' | 'jpeg';
  /** JPEG quality, 0 to 100. */
  quality?: number;
  /** Also written to this file. */
  path?: string;
  /** Only this part: of the window, or of the whole page with `fullPage`. */
  clip?: PictureBox;
  /** The whole page, beyond the window. The page can notice this one (a resize event): it needs the level page. */
  fullPage?: boolean;
  /** The level in force where the picture is asked for: a whole page below `page` is refused. */
  reach?: Reach;
  /** In CSS pixels, whatever the screen's pixel ratio: boxes and pixels then share units. */
  scale?: 'css';
  /**
   * What must not show: asked just before and just after the picture is taken. A picture is kept when
   * both say the same; one of a value that moves is painted over along its whole way (`covering`).
   * In the picture's own coordinates before any clip (the window's, or the page's with `fullPage`).
   */
  cover?: () => Promise<Unshown>;
  /**
   * Only measured here and thrown away: its pixels are the screen's, nothing is painted over. Every
   * other picture is taken to be kept, and what must not show is painted over in it whoever asks
   * (`setPictureCover`).
   */
  measured?: boolean;
  /** Give up after this many ms (10 s when not given). */
  timeout?: number;
}

let coverOf: (page: Page) => ShotOptions['cover'] = () => undefined;

/**
 * What must not show in a picture of a page that is kept, in its window (a cover, or nothing when
 * nothing is hidden now). The steps hand it over; this module knows no secret itself.
 */
export function setPictureCover(fn: typeof coverOf): void {
  coverOf = fn;
}

/** The cover a picture is taken with: its own, else what must not show in any that is kept. */
function covered(page: Page, o: ShotOptions): ShotOptions {
  if (o.cover || o.measured) return o;
  const cover = coverOf(page);
  if (!cover) return o;
  if (!o.fullPage) return { ...o, cover };
  // Beyond the window the picture starts at the page's corner, not the window's.
  return {
    ...o,
    cover: async () => {
      const cdp = await outside(page);
      const at = cdp && (await cdp.send('Page.getLayoutMetrics')).cssVisualViewport;
      const { boxes, been, ...how } = await cover();
      const inPage = (b: PictureBox) => ({ ...b, x: b.x + (at?.pageX ?? 0), y: b.y + (at?.pageY ?? 0) });
      return { boxes: boxes.map(inPage), ...(been ? { been: been.map(inPage) } : {}), ...how };
    },
  };
}

/** How far a letter's ink may stand out of its box (a slanted one, a smoothed edge), in CSS pixels. */
const INK = 2;

/** Paint the boxes over the image; `px` is its pixels for one CSS pixel, `origin` its top left. */
function paint(img: Image, boxes: PictureBox[], px: number, origin: { x: number; y: number }): void {
  for (const b of boxes) {
    const x0 = Math.max(0, Math.floor((b.x - origin.x - INK) * px));
    const y0 = Math.max(0, Math.floor((b.y - origin.y - INK) * px));
    const x1 = Math.min(img.width, Math.ceil((b.x - origin.x + b.width + INK) * px));
    const y1 = Math.min(img.height, Math.ceil((b.y - origin.y + b.height + INK) * px));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set(COVER, (y * img.width + x) * 4);
  }
}

/** A picture with boxes of its window (CSS pixels) painted over, as a PNG; `scale` is the CSS pixels of one of its own. */
export function paintedOver(image: Image, boxes: PictureBox[], scale: number): Buffer {
  const img = { ...image, data: image.data.slice() };
  paint(img, boxes, 1 / scale, { x: 0, y: 0 });
  return encodePng(img);
}

/** Cut, paint over and resize a PNG as the options ask; `px` is its pixels for one CSS pixel. */
function finish(png: Buffer, o: ShotOptions, covers: PictureBox[], px: number): Buffer {
  const toCss = o.scale === 'css' && px !== 1;
  if (!o.clip && !covers.length && !toCss) return png;
  let img = decodePng(png);
  if (o.clip) {
    img = crop(img, o.clip.x * px, o.clip.y * px, o.clip.width * px, o.clip.height * px);
    if (!img.width || !img.height)
      throw new PbError(
        'E_STATE',
        "that part of the page is not in the window, so the window's picture does not hold it",
        {
          possibleCause:
            "it may be scrolled out of the window (a picture beyond the window is the whole page's)",
        },
      );
  }
  paint(img, covers, px, o.clip ?? { x: 0, y: 0 });
  if (toCss) img = resize(img, img.width / px, img.height / px);
  return encodePng(img);
}

/** How often a picture is taken again while what must not show in it comes, goes or moves. */
const TRIES = 3;

const FAR = 1e6;
/** The whole of a picture, whatever its size. */
export const EVERYWHERE: PictureBox = { x: -FAR, y: -FAR, width: 2 * FAR, height: 2 * FAR };

/** Whether two boxes are one place: a value that stands still is read at the same one, to the last digit. */
const samePlace = (a: PictureBox, b: PictureBox) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** Whether what stood somewhere stands there still. */
export const samePlaces = (a: PictureBox[], b: PictureBox[]) =>
  a.length === b.length && a.every((box, i) => samePlace(box, b[i]));

/** Whether a box is in another, but for what rounding makes of its edges. */
const within = (a: PictureBox, b: PictureBox) =>
  a.x > b.x - 1 && a.y > b.y - 1 && a.x + a.width < b.x + b.width + 1 && a.y + a.height < b.y + b.height + 1;

/**
 * What to paint over by where a value stood each time it was asked. A place it stood at twice is that place,
 * and one that was looked at in all the frames between stood somewhere in the box round them. Any other
 * seen once is somewhere on its way: a value that moves along a line is covered from edge to edge of that
 * line, and one that moves both ways, or comes and goes unseen, wherever it may be: the whole picture. So it
 * is where a style turned one round: nothing tells the way it went.
 */
export function coverOver(asked: Unshown[]): PictureBox[] {
  if (asked.some((a) => a.turned)) return [EVERYWHERE];
  const all = asked.flatMap((a, i) => a.boxes.map((box) => ({ box, i })));
  const been = (before: boolean) => asked.flatMap((a) => (!!a.before === before ? (a.been ?? []) : []));
  const places = been(false);
  const once = been(true);
  for (const { box, i } of all) {
    if (places.some((p) => within(box, p))) continue;
    const again = all.some((o) => o.i !== i && samePlace(o.box, box));
    if (!again) once.push(box);
    else places.push(box);
  }
  if (!once.length) return !places.length && asked.some((a) => a.passed) ? [EVERYWHERE] : places;
  const span = (from: 'x' | 'y', size: 'width' | 'height') => {
    const low = Math.min(...once.map((b) => b[from]));
    return [low, Math.max(...once.map((b) => b[from] + b[size])) - low];
  };
  const [x, width] = span('x', 'width');
  const [y, height] = span('y', 'height');
  const [w, h] = [Math.max(...once.map((b) => b.width)), Math.max(...once.map((b) => b.height))];
  if (height <= h + 1) return [...places, { x: -FAR, y, width: 2 * FAR, height }];
  if (width <= w + 1) return [...places, { x, y: -FAR, width, height: 2 * FAR }];
  return [EVERYWHERE];
}

/**
 * A picture with what to paint over in it. What must not show is asked before and after it is taken;
 * where the two differ, or it came and went between them, the picture is taken again, and where it
 * never stands still, its whole way is covered.
 */
export async function covering(
  o: Pick<ShotOptions, 'cover'>,
  take: () => Promise<Buffer>,
): Promise<[Buffer, PictureBox[]]> {
  if (!o.cover) return [await take(), []];
  const asked = [await o.cover()];
  for (let tries = 1; ; tries++) {
    const pic = await take();
    const before = asked[asked.length - 1];
    const after = await o.cover();
    asked.push(after);
    if (samePlaces(before.boxes, after.boxes) && stood(after)) return [pic, after.boxes];
    if (tries === TRIES) return [pic, coverOver(asked)];
  }
}

/** The window from outside: DevTools' capture with no clip, then cut and painted here. */
async function windowShot(cdp: CDPSession, o: ShotOptions): Promise<Buffer> {
  const timeout = o.timeout ?? 10_000;
  // Asked for beside the picture, so a browser on another machine is not asked again after it.
  const px = o.clip || o.scale === 'css' ? screenScale(cdp, timeout) : undefined;
  px?.catch(() => {});
  const asMade = async () => !o.clip && (o.scale !== 'css' || (await px) === 1);
  const capture = async (jpeg: boolean) => {
    const { data } = await ask<{ data: string }>(
      cdp,
      'Page.captureScreenshot',
      jpeg
        ? { format: 'jpeg', ...(o.quality !== undefined ? { quality: o.quality } : {}) }
        : { format: 'png' },
      timeout,
    );
    return Buffer.from(data, 'base64');
  };
  // JPEG only when the picture goes out as Chrome made it; pixels are worked on as PNG. What must not
  // show may come up as it is taken: then it is taken again.
  const shows = async () => {
    const now = await o.cover?.();
    return !!now && (!stood(now) || now.boxes.length > 0);
  };
  if (o.type === 'jpeg' && (await asMade()) && !(await shows())) {
    const pic = await capture(true);
    if (!(await shows())) return pic;
  }
  const [pic, covers] = await covering(o, () => capture(false));
  if (!covers.length && (await asMade())) return pic;
  return finish(pic, o, covers, await (px ?? screenScale(cdp, timeout)));
}

/**
 * Beyond the window, or a browser without DevTools: Playwright's picture, the caret left alone.
 * Playwright cuts and scales it; only the painting is left for here. A picture with covers and no
 * clip is taken in CSS pixels, where its boxes need no scale.
 */
async function playwrightShot(page: Page, o: ShotOptions): Promise<Buffer> {
  const css = o.scale === 'css' || (!!o.cover && !o.clip);
  const [pic, covers] = await covering(o, () =>
    page.screenshot({
      type: o.cover ? 'png' : (o.type ?? 'png'),
      ...(o.quality !== undefined && !o.cover && o.type === 'jpeg' ? { quality: o.quality } : {}),
      ...(o.fullPage ? { fullPage: true } : {}),
      ...(o.clip ? { clip: o.clip } : {}),
      ...(css ? { scale: 'css' as const } : {}),
      ...(o.timeout !== undefined ? { timeout: o.timeout } : {}),
      caret: 'initial',
    }),
  );
  if (!covers.length) return pic;
  const img = decodePng(pic);
  paint(img, covers, css || !o.clip ? 1 : img.width / o.clip.width, o.clip ?? { x: 0, y: 0 });
  return encodePng(img);
}

/** A picture of a page: its window as the screen shows it, or the whole page with `fullPage`. */
export async function shot(page: Page, options: ShotOptions = {}): Promise<Buffer> {
  if (options.fullPage && options.reach)
    mayRun('a picture of the whole page', sourceLevel('page-picture'), options.reach);
  const cdp = options.fullPage ? undefined : await outside(page);
  const o = covered(page, options);
  const pic = cdp ? await windowShot(cdp, o) : await playwrightShot(page, o);
  if (options.path) {
    mkdirSync(dirname(options.path), { recursive: true });
    writeFileSync(options.path, pic);
  }
  return pic;
}
