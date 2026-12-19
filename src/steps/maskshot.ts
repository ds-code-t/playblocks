// Masking in pictures: a masked value never shows in a stored picture. Where the page draws one (in
// its text, in a field's typed value, in a shadow root, in a frame) is read from outside, and those
// boxes are painted over on the stored picture; the page itself is never written. Masking works by
// value, not by where it was typed: a value submitted in one field and shown elsewhere later is
// covered there too. No OCR: text drawn on a canvas cannot be found.
import type { Page } from '@playwright/test';
import { boxesShowing, type PictureBox } from '../driver-browser/index.ts';
import { screenMasks } from '../template/index.ts';

/**
 * Where the page shows a masked value now, in the CSS pixels of its window; nothing when the
 * setting is off or no value is masked.
 */
export async function maskedBoxes(page: Page, on: boolean): Promise<PictureBox[]> {
  const masks = on ? screenMasks().filter((m) => m.value) : [];
  if (!masks.length) return [];
  const exact = masks.filter((m) => !m.anyCase).map((m) => m.value);
  const anyCase = masks.filter((m) => m.anyCase).map((m) => m.value.toLowerCase());
  return boxesShowing(page, (text) => {
    if (!text) return false;
    if (exact.some((v) => text.includes(v))) return true;
    if (!anyCase.length) return false;
    const lower = text.toLowerCase();
    return anyCase.some((v) => lower.includes(v));
  });
}
