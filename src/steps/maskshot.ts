// Masking in pictures: a masked value never shows in a stored picture. Where the page draws one (in
// its text, in a field's typed value, in a shadow root, in a frame) is read from outside, and those
// boxes are painted over on the stored picture; the page itself is never written. Masking works by
// value, not by where it was typed: a value submitted in one field and shown elsewhere later is
// covered there too. No OCR: text drawn on a canvas cannot be found.
//
// Every picture that is kept is taken with this cover (`setPictureCover`): a step's, the one of a
// failure, a kept page's pictures of its frames, a screen block's. What Chrome sends by itself as the
// page changes (the failure recording) is painted here (`keptSmall`), or taken anew. A desktop app's
// window is painted by its accessibility tree (`keptWindow`).
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import {
  boxesShowing,
  covering,
  coverOver,
  EVERYWHERE,
  outside,
  paintedOver,
  type PictureBox,
  samePlaces,
  setPictureCover,
  type SmallPicture,
  type Sought,
  type Unshown,
  useMaskedWords,
  windowOf,
} from '../driver-browser/index.ts';
import { recordEvent, RUNNERS_PICTURE } from '../records/index.ts';
import { decodePng } from '../select/index.ts';
import { currentSettings } from '../settings/index.ts';
import { type Snapshot, useKeptWords } from '../snapshot/index.ts';
import {
  fieldsTogether,
  halfTyped,
  holdsValue,
  MASK,
  maskedStretches,
  maskStamp,
  maskText,
  screenMasks,
} from '../template/index.ts';
import { feedOf, turnedIn, type Turns, turnsIn } from '../watch/index.ts';
import { pageStamp } from './capture.ts';

/** Where a text shows a masked value, one of `only` where they are given: from, and up to. */
const maskedParts = (text: string, only?: Hidden[]) =>
  maskedStretches(text, false, only).map(([from, to]): [number, number] => [from, to]);

type Hidden = ReturnType<typeof screenMasks>[number];

/** What a page's texts are looked through for: any of these values. */
export const sought = (values: Hidden[]): Sought => ({
  holds: (text) => values.some((m) => holdsValue(text, m)),
  across: (texts) => maskedParts(texts, values),
  together: (fields) => fieldsTogether(fields, values).keys(),
});

/** What a page's texts are looked through for: a masked value, or the letters of one typed at this moment. */
function hiding(): Sought | undefined {
  const holds = holdsMasked();
  return (
    holds && {
      holds,
      across: (texts) => maskedParts(texts),
      together: (fields) => fieldsTogether(fields, screenMasks()).keys(),
    }
  );
}

/** Whether a text shows a masked value; nothing to ask when no value is masked. */
function holdsMasked(): ((text: string | undefined) => boolean) | undefined {
  const masks = screenMasks();
  if (!masks.length) return undefined;
  // A secret typed as the picture is taken: the letters that stand there so far.
  const half = halfTyped();
  return (text) => !!text && (masks.some((m) => holdsValue(text, m)) || half(text));
}

/**
 * Where a picture of an app's window shows what is sought: the innermost elements of its tree, read
 * beside it, that do (the boxes are the picture's own pixels).
 */
function windowBoxes(snap: Snapshot, sought: Sought): PictureBox[] {
  const holds = (text: string | undefined) => !!text && sought.holds(text);
  const values = snap.nodes.map((n) => snap.heldValue(n) ?? '');
  const together = new Set(sought.together?.(values));
  const all = snap.nodes.filter(
    (n, i) => holds(n.name) || holds(n.text) || holds(values[i]) || together.has(i),
  );
  const outer = new Set(all.flatMap((n) => snap.ancestors(n)));
  return all.flatMap((n) =>
    n.box && !outer.has(n) ? [{ x: n.box.x, y: n.box.y, width: n.box.w, height: n.box.h }] : [],
  );
}

/** What an app's window is pictured through: its tree, and its pixels. */
interface AppWindow {
  snap(): Promise<Snapshot>;
  driver: { screenshot(): Promise<Buffer> };
}

/** A picture of an app's window as it may be kept. */
interface WindowPicture {
  png: Buffer;
  /** Something was painted over in it. */
  covered: boolean;
  /** Which masks were known just before it was taken (`maskStamp`): it is painted over for these. */
  masked: number;
  /** Its tree just before the picture and just after it; none where nothing is ever hidden in pictures. */
  looks: Snapshot[];
}

/**
 * The one way an app's window is pictured to be kept: its tree is read just before and just after, and
 * what shows a masked value is painted over as on a page. A window may glide while it is pictured, so
 * where the two reads differ on that, it is pictured again, and one that never stands still loses the
 * whole way between them (`covering`). `read` is its tree where it was read a moment ago.
 */
export async function keptWindow(app: AppWindow, read?: Snapshot): Promise<WindowPicture> {
  if (!masking())
    return { png: await app.driver.screenshot(), covered: false, masked: maskStamp(), looks: [] };
  const asked: { snap: Snapshot; masked: number }[] = [];
  const cover = async (): Promise<Unshown> => {
    const snap = (!asked.length && read) || (await app.snap());
    asked.push({ snap, masked: maskStamp() });
    const sought = hiding();
    return { boxes: sought ? windowBoxes(snap, sought) : [], passed: false };
  };
  const [png, boxes] = await covering({ cover }, () => app.driver.screenshot());
  const [before, after] = asked.slice(-2);
  return {
    png: boxes.length ? paintedOver(decodePng(png), boxes, 1) : png,
    covered: boxes.length > 0,
    masked: before.masked,
    looks: [before.snap, after.snap],
  };
}

/**
 * Where a picture of an app's window shows what is sought, by its tree before the picture and after it: the
 * way between the two where it moved, and the whole picture where it came or went meanwhile.
 */
export function windowShows(looks: Snapshot[], sought: Sought): PictureBox[] {
  const [was = [], then = []] = looks.map((snap) => windowBoxes(snap, sought));
  if (samePlaces(was, then)) return then;
  return was.length === then.length
    ? coverOver([was, then].map((boxes) => ({ boxes, passed: false })))
    : [EVERYWHERE];
}

/** Whether the page's change log says that a masked value came, went or changed since a moment. */
async function cameOrWent(page: Page, since: number): Promise<boolean> {
  const seen = await feedOf(page).changes(since);
  return seen.some((e) => [e.text, e.name, e.value].some((said) => said?.includes(MASK)));
}

/** Where each page's masked values stood a moment ago: one on its way may be read twice at one place. */
const trails = new WeakMap<Page, { at: number; boxes: PictureBox[] }[]>();
const TRAIL_MS = 1000;

/** Whether the masked values a page shows moved within the last moments; where they stand now is noted. */
function moving(page: Page, at: number, boxes: PictureBox[]): boolean {
  const trail = (trails.get(page) ?? []).filter((t) => at - t.at < TRAIL_MS);
  trails.set(page, [...trail, { at, boxes }]);
  return trail.some((t) => t.boxes.length === boxes.length && !samePlaces(t.boxes, boxes));
}

/**
 * A picture's cover for masked values (`shot`'s `cover`, asked before the picture and after it):
 * where they show now, and whether one came, went or changed since it was asked before, or moved just now. An ask reads
 * the page again when its change feed says something changed since the last read, and always while a
 * value shows or stands in what a style moves, which it may with nothing changing; `shown` is how many
 * boxes the last read found.
 */
export function maskCover(page: Page, on: boolean): { cover: () => Promise<Unshown>; shown: () => number } {
  let last: { at: number; stamp: string | undefined; boxes: PictureBox[]; turns: Turns[] } | undefined;
  return {
    shown: () => last?.boxes.length ?? 0,
    cover: async () => {
      if (!on || !hiding()) return { boxes: [], passed: false };
      const at = Date.now();
      // The stamp is taken before the read: a change in between only makes the next ask read again. With
      // it comes what a page's own script made of a secret, so what is looked for is asked after it.
      const now = await pageStamp(page).catch(() => undefined);
      const stamp = now?.any;
      const sought = hiding();
      if (!sought) return { boxes: [], passed: false };
      const changed = !!last && (stamp === undefined || stamp !== last.stamp);
      const passed = changed && (await cameOrWent(page, last!.at).catch(() => false));
      const turns = turnsIn(now?.turns, sought.holds);
      const boxes =
        !last || changed || turns || last.boxes.length ? await boxesShowing(page, sought) : last.boxes;
      // What a style moves may end its way as it is read: which way it is on is asked again after it.
      const after = turns ? await pageStamp(page).catch(() => undefined) : now;
      const seen = [now?.turns, after?.turns];
      const turned = turnedIn([...(last?.turns ?? []), ...seen], sought.holds);
      last = { at, stamp, boxes, turns: seen };
      return { boxes, passed: moving(page, at, boxes) || passed, ...(turned ? { turned } : {}) };
    },
  };
}

/** Whether pictures hide masked values (the setting); one taken outside a step hides them. */
export function masking(): boolean {
  try {
    return currentSettings().maskScreenshots;
  } catch {
    return true;
  }
}

/** Whether a masked value may show in a picture of a page now. */
export const mayShowMasked = (): boolean => masking() && screenMasks().length > 0;

// Asked at each picture, also before any value is masked: a secret may be typed while it is taken.
setPictureCover((page) => (masking() ? maskCover(page, true).cover : undefined));

// A kept page is masked by value: a masked text is written in it as the page holds it, not in the
// letters a style draws.
useMaskedWords(
  (text) => maskText(text) !== text,
  (text) => maskedParts(text),
);
useKeptWords(maskText);

/** A picture of one grey dot, in the place of one that may show a masked value and was not taken here. */
const DOT = 'data:image/gif;base64,R0lGODlhAQABAIAAAICAgAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';

/**
 * A report another program wrote of a page (Lighthouse), as it may be kept: known secrets masked in its
 * text, and its pictures of the page left out while one may show in them, since none was covered.
 */
export const keptReport = (html: string): string =>
  maskText(mayShowMasked() ? html.replace(/data:image\/(?:png|jpeg|webp);base64,[\w+/=]+/g, DOT) : html);

const smallCovers = new WeakMap<Page, { cover: () => Promise<Unshown>; before: Unshown }>();

/**
 * A small picture Chrome sent of a page as it changed, as it may be kept: painted over where a masked
 * value shows now or did at the picture before, and along its way between the two.
 */
export async function keptSmall(page: Page, p: SmallPicture): Promise<Buffer> {
  if (!mayShowMasked()) return p.png;
  let c = smallCovers.get(page);
  if (!c)
    smallCovers.set(page, (c = { cover: maskCover(page, true).cover, before: { boxes: [], passed: false } }));
  const now = await c.cover();
  const boxes = coverOver([c.before, now]);
  c.before = { boxes: now.boxes, passed: false };
  return boxes.length ? paintedOver(p.image, boxes, p.scale) : p.png;
}

/** How long before its file the runner's picture may have been taken (ms). */
const PICTURED = 500;

/** Whether a page's document is younger than a moment: what it showed then is not known. */
async function openedSince(page: Page, since: number): Promise<boolean> {
  const cdp = await outside(page);
  if (!cdp) return true;
  await cdp.send('Performance.enable');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const at = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
  return (at('Timestamp') - at('NavigationStart')) * 1000 < Date.now() - since;
}

/** Paint over in a picture the runner took of a page what shows there; undefined where it is another page's. */
async function paintedAs(png: Buffer, page: Page, since: number): Promise<Buffer | undefined> {
  const image = decodePng(png);
  const w = await windowOf(page);
  /** Its pixels for one CSS pixel, where it has the shape of this. */
  const scaleTo = (width: number, height: number) => {
    const px = image.width / width;
    return Math.abs(image.height - height * px) <= 2 * px ? px : undefined;
  };
  const whole = scaleTo(w.width, w.height) === undefined;
  const px = scaleTo(w.width, w.height) ?? scaleTo(w.pageWidth, w.pageHeight);
  if (px === undefined) return undefined;
  const { cover } = maskCover(page, true);
  const asked = [await cover(), await cover()];
  if ((await openedSince(page, since)) || (await cameOrWent(page, since)))
    asked.push({ boxes: [], passed: true });
  // Which way a style moved it when that picture was taken, nobody asked.
  const holds = holdsMasked();
  if (holds && turnsIn((await pageStamp(page))?.turns, holds))
    asked.push({ boxes: [], passed: true, turned: true });
  const [dx, dy] = whole ? [w.scroll.x, w.scroll.y] : [0, 0];
  const boxes = coverOver(asked).map((b) => ({ ...b, x: b.x + dx, y: b.y + dy }));
  return boxes.length ? paintedOver(image, boxes, 1 / px) : png;
}

/**
 * The pictures Playwright took of a test's pages as it ended (`use: { screenshot }`), painted over where
 * a masked value shows, before any report is told of them. Which page each is of is not said, so each
 * loses what shows on any page of its shape. The reporter is told which were looked at, and whether one
 * that comes later may show such a value: that of a browser the test closed itself, when nothing tells
 * any more what showed in it.
 */
export async function coverRunnersPictures(info: TestInfo, pages: Page[]): Promise<void> {
  const taken = info.attachments.flatMap(({ name, path }) =>
    name === 'screenshot' && path && RUNNERS_PICTURE.test(path) ? [path] : [],
  );
  const hides = mayShowMasked();
  for (const path of hides ? taken : []) {
    const since = statSync(path).mtimeMs - PICTURED;
    const was = readFileSync(path);
    let png: Buffer = was;
    let known = false;
    for (const page of pages) {
      const painted = await paintedAs(png, page, since).catch(() => undefined);
      if (painted) [png, known] = [painted, true];
    }
    if (!known) png = paintedOver(decodePng(was), [EVERYWHERE], 1);
    if (png !== was) writeFileSync(path, png);
  }
  if (hides || taken.length)
    recordEvent({ type: 'covered', pictures: taken.map((path) => basename(path)), hides });
}
