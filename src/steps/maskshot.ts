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
  paintedOver,
  type PictureBox,
  setPictureCover,
  type SmallPicture,
  useMaskedWords,
} from '../driver-browser/index.ts';
import { decodePng } from '../select/index.ts';
import { currentSettings } from '../settings/index.ts';
import { type Snapshot, useKeptWords } from '../snapshot/index.ts';
import { halfTyped, maskText, screenMasks } from '../template/index.ts';
import { pageStamp } from './capture.ts';

/**
 * Where the page shows a masked value now, in the CSS pixels of its window; nothing when the
 * setting is off or no value is masked.
 */
async function maskedBoxes(page: Page, on: boolean): Promise<PictureBox[]> {
  const holds = on && holdsMasked();
  return holds ? boxesShowing(page, holds) : [];
}

/** Whether a text shows a masked value; nothing to ask when no value is masked. */
function holdsMasked(): ((text: string | undefined) => boolean) | undefined {
  const masks = screenMasks().filter((m) => m.value);
  if (!masks.length) return undefined;
  const exact = masks.filter((m) => !m.anyCase).map((m) => m.value);
  const anyCase = masks.filter((m) => m.anyCase).map((m) => m.value.toLowerCase());
  // A secret typed as the picture is taken: the letters that stand there so far.
  const half = halfTyped();
  return (text) => {
    if (!text) return false;
    if (exact.some((v) => text.includes(v)) || half(text)) return true;
    if (!anyCase.length) return false;
    const lower = text.toLowerCase();
    return anyCase.some((v) => lower.includes(v));
  };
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

/**
 * A picture's cover for masked values (`shot`'s `cover`, asked before the picture and after it):
 * where they show now. An ask reads the page again only when its change feed says something moved
 * since the last read; `shown` is how many boxes the last read found.
 */
export function maskCover(
  page: Page,
  on: boolean,
): { cover: () => Promise<PictureBox[]>; shown: () => number } {
  let last: { stamp: string | undefined; boxes: PictureBox[] } | undefined;
  return {
    shown: () => last?.boxes.length ?? 0,
    cover: async () => {
      if (!on || !screenMasks().some((m) => m.value)) return [];
      // The stamp is taken before the read: a change in between only makes the next ask read again.
      const stamp = (await pageStamp(page).catch(() => undefined))?.any;
      if (!last || stamp === undefined || stamp !== last.stamp)
        last = { stamp, boxes: await maskedBoxes(page, on) };
      return last.boxes;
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
export const mayShowMasked = (): boolean => masking() && screenMasks().some((m) => m.value);

// Asked at each picture, also before any value is masked: a secret may be typed while it is taken.
setPictureCover((page) => (masking() ? maskCover(page, true).cover : undefined));

// A kept page is masked by value: a masked text is written in it as the page holds it, not in the
// letters a style draws.
useMaskedWords((text) => maskText(text) !== text);
useKeptWords(maskText);

const smallCovers = new WeakMap<Page, { cover: () => Promise<PictureBox[]>; before: PictureBox[] }>();

/**
 * A small picture Chrome sent of a page as it changed, as it may be kept: painted over where a masked
 * value shows now, or did at the picture before.
 */
export async function keptSmall(page: Page, p: SmallPicture): Promise<Buffer> {
  if (!mayShowMasked()) return p.png;
  let c = smallCovers.get(page);
  if (!c) smallCovers.set(page, (c = { cover: maskCover(page, true).cover, before: [] }));
  const now = await c.cover();
  const boxes = [...c.before, ...now];
  c.before = now;
  return boxes.length ? paintedOver(p.image, boxes, p.scale) : p.png;
}
