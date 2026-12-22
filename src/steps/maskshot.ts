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
import type { Page } from '@playwright/test';
import {
  boxesShowing,
  coverOver,
  paintedOver,
  type PictureBox,
  samePlaces,
  setPictureCover,
  type SmallPicture,
  type Sought,
  type Unshown,
  useMaskedWords,
} from '../driver-browser/index.ts';
import { decodePng } from '../select/index.ts';
import { currentSettings } from '../settings/index.ts';
import { type Snapshot, useKeptWords } from '../snapshot/index.ts';
import { halfTyped, holdsValue, MASK, maskedStretches, maskText, screenMasks } from '../template/index.ts';
import { feedOf } from '../watch/index.ts';
import { pageStamp } from './capture.ts';

/** Where a text shows a masked value: from, and up to. */
const maskedParts = (text: string) => maskedStretches(text).map(([from, to]): [number, number] => [from, to]);

/** What a page's texts are looked through for: a masked value, or the letters of one typed at this moment. */
function hiding(): Sought | undefined {
  const holds = holdsMasked();
  return holds && { holds, across: maskedParts };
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
 * A picture of an app's window as it may be kept: painted over where the app's tree, read beside it,
 * shows a masked value (the innermost elements that do; the boxes are the picture's own pixels).
 */
export function keptWindow(png: Buffer, snap: Snapshot): Buffer {
  const holds = masking() && holdsMasked();
  if (!holds) return png;
  const all = snap.nodes.filter((n) => holds(n.name) || holds(n.text) || holds(snap.heldValue(n)));
  const outer = new Set(all.flatMap((n) => snap.ancestors(n)));
  const boxes = all.flatMap((n) =>
    n.box && !outer.has(n) ? [{ x: n.box.x, y: n.box.y, width: n.box.w, height: n.box.h }] : [],
  );
  return boxes.length ? paintedOver(decodePng(png), boxes, 1) : png;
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
 * value shows, since a style may move it with nothing changing; `shown` is how many boxes the last
 * read found.
 */
export function maskCover(page: Page, on: boolean): { cover: () => Promise<Unshown>; shown: () => number } {
  let last: { at: number; stamp: string | undefined; boxes: PictureBox[] } | undefined;
  return {
    shown: () => last?.boxes.length ?? 0,
    cover: async () => {
      if (!on || !hiding()) return { boxes: [], passed: false };
      const at = Date.now();
      // The stamp is taken before the read: a change in between only makes the next ask read again. With
      // it comes what a page's own script made of a secret, so what is looked for is asked after it.
      const stamp = (await pageStamp(page).catch(() => undefined))?.any;
      const sought = hiding();
      if (!sought) return { boxes: [], passed: false };
      const changed = !!last && (stamp === undefined || stamp !== last.stamp);
      const passed = changed && (await cameOrWent(page, last!.at).catch(() => false));
      const boxes = !last || changed || last.boxes.length ? await boxesShowing(page, sought) : last.boxes;
      last = { at, stamp, boxes };
      return { boxes, passed: moving(page, at, boxes) || passed };
    },
  };
}

/** Whether pictures hide masked values (the setting); one taken outside a step hides them. */
function masking(): boolean {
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
useMaskedWords((text) => maskText(text) !== text, maskedParts);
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
  c.before = { ...now, passed: false };
  return boxes.length ? paintedOver(p.image, boxes, p.scale) : p.png;
}
