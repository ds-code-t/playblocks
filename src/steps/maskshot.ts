// Masking in screenshots (Dan, voice, 2026-12-04 11:06 to 11:58, decided; built 2026-12-04):
// just before each screenshot the page's text and field values are searched for masked values,
// blanked for that instant, and put back after the shot. Masking works by value, not by where it
// was typed: a value submitted in one field and shown elsewhere later is blanked there too. Every
// frame is searched, and open shadow roots. No OCR: text drawn on a canvas cannot be found.
import type { Page } from '@playwright/test';
import { screenMasks } from '../template/index.ts';

const BLANK = '●●●●●●';

/** In each frame: blank the masked values, keeping what is needed to put them back. */
function blank(args: { masks: { value: string; anyCase: boolean }[]; blank: string }): number {
  const w = window as unknown as { __pbMaskUndo?: (() => void)[] };
  const undo: (() => void)[] = (w.__pbMaskUndo = []);
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const res = args.masks
    .sort((a, b) => b.value.length - a.value.length)
    .map((m) => new RegExp(esc(m.value), m.anyCase ? 'gi' : 'g'));
  const swap = (t: string) => res.reduce((acc, re) => acc.replace(re, args.blank), t);
  const visit = (root: Node) => {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n: Node | null = tw.currentNode; n; n = tw.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE) {
        const before = n.nodeValue ?? '';
        const after = swap(before);
        if (after !== before) {
          n.nodeValue = after;
          const t = n;
          undo.push(() => {
            t.nodeValue = before;
          });
        }
      } else {
        const el = n as HTMLElement & { value?: string; shadowRoot?: ShadowRoot | null };
        if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && typeof el.value === 'string') {
          const before = el.value;
          const after = swap(before);
          if (after !== before) {
            el.value = after;
            undo.push(() => {
              el.value = before;
            });
          }
        }
        if (el.shadowRoot) visit(el.shadowRoot);
      }
    }
  };
  if (document.body) visit(document.body);
  return undo.length;
}

function restore(): void {
  const w = window as unknown as { __pbMaskUndo?: (() => void)[] };
  for (const u of (w.__pbMaskUndo ?? []).reverse()) u();
  w.__pbMaskUndo = [];
}

/** Take a screenshot with the masked values blanked for that instant (when the setting is on). */
let blanked = 0;
/** How many values the last shot blanked (a picture taken masked says so: batch 3, G95). */
export const blankedInLastShot = (): number => blanked;

export async function withMaskedPage<T>(page: Page, on: boolean, shoot: () => Promise<T>): Promise<T> {
  blanked = 0;
  const masks = on ? screenMasks() : [];
  if (!masks.length) return shoot();
  const frames = page.frames();
  const n = await Promise.all(frames.map((f) => f.evaluate(blank, { masks, blank: BLANK }).catch(() => 0)));
  blanked = n.reduce((a: number, b) => a + (Number(b) || 0), 0);
  try {
    return await shoot();
  } finally {
    await Promise.all(frames.map((f) => f.evaluate(restore).catch(() => undefined)));
  }
}
