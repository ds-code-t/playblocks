// Canvas text (last of the obscured-content order). Text drawn on a
// canvas is pixels: no DOM path sees it. With the setting canvasText on, PlayBlocks keeps a note of
// each piece of text as the page draws it (fillText and strokeText, with the transform in force),
// per canvas, cleared with the canvas; the capture turns the notes into pb-canvas-text children
// with their boxes, so a step can find the text, read it, and click where it is. The drawing itself
// is untouched (the page's own call still runs), but the wrap is in the page's own world, so it
// needs the level page (the source canvas-text). Off, the default, nothing of it enters the page.
// Text drawn before it was on is not known.
import type { Page } from '@playwright/test';
import { mayRun, type Reach } from '../registry/index.ts';
import { currentSettings, reachOf } from '../settings/index.ts';
import { sourceLevel } from '../snapshot/index.ts';

/** Runs in the page (serialized): no references outside its body. */
export function canvasTextRecorder(): void {
  const w = window as any;
  const key = Symbol.for('playblocks.canvas');
  if (w[key]) return;
  const notes = new WeakMap<
    HTMLCanvasElement,
    { text: string; x: number; y: number; w: number; h: number }[]
  >();
  Object.defineProperty(w, key, { value: notes });
  const C = w.CanvasRenderingContext2D?.prototype;
  if (!C) return;
  const keep = (ctx: CanvasRenderingContext2D, text: unknown, x: number, y: number) => {
    try {
      const s = String(text);
      if (!s.trim()) return;
      const m = ctx.measureText(s);
      const asc = m.actualBoundingBoxAscent || Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? 10) * 0.8;
      const desc = m.actualBoundingBoxDescent || 0;
      const left = x - (m.actualBoundingBoxLeft || 0);
      const t = ctx.getTransform();
      const p = (px: number, py: number) => ({ x: t.a * px + t.c * py + t.e, y: t.b * px + t.d * py + t.f });
      const a = p(left, y - asc);
      const b = p(left + m.width, y + desc);
      const list = notes.get(ctx.canvas) ?? [];
      // Drawing the same text at the same place again replaces the note.
      const box = {
        text: s,
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        w: Math.abs(b.x - a.x),
        h: Math.abs(b.y - a.y),
      };
      const same = list.findIndex((n) => Math.abs(n.x - box.x) < 1 && Math.abs(n.y - box.y) < 1);
      if (same >= 0) list.splice(same, 1);
      list.push(box);
      if (list.length > 500) list.splice(0, list.length - 500);
      notes.set(ctx.canvas, list);
    } catch {}
  };
  for (const name of ['fillText', 'strokeText'] as const) {
    const orig = C[name];
    C[name] = function (
      this: CanvasRenderingContext2D,
      text: string,
      x: number,
      y: number,
      ...rest: unknown[]
    ) {
      keep(this, text, x, y);
      return orig.call(this, text, x, y, ...rest);
    };
  }
  // Cleared pixels lose their notes.
  const clear = C.clearRect;
  C.clearRect = function (this: CanvasRenderingContext2D, x: number, y: number, cw: number, ch: number) {
    const list = notes.get(this.canvas);
    if (list) {
      const t = this.getTransform();
      const x0 = t.a * x + t.e;
      const y0 = t.d * y + t.f;
      const x1 = x0 + t.a * cw;
      const y1 = y0 + t.d * ch;
      notes.set(
        this.canvas,
        list.filter(
          (n) =>
            n.x + n.w <= Math.min(x0, x1) ||
            n.x >= Math.max(x0, x1) ||
            n.y + n.h <= Math.min(y0, y1) ||
            n.y >= Math.max(y0, y1),
        ),
      );
    }
    return clear.call(this, x, y, cw, ch);
  };
}

const installed = new WeakSet<Page>();

/**
 * Keep notes of canvas text on a page, from its next document on (and on the one it shows now), at
 * the level in force `reach`: below page it is refused by the one rule.
 */
export async function recordCanvasText(page: Page | undefined, reach: Reach): Promise<void> {
  if (!page || typeof page.addInitScript !== 'function') return;
  mayRun('canvas text (the setting canvasText)', sourceLevel('canvas-text'), reach);
  if (installed.has(page)) return;
  installed.add(page);
  await page.addInitScript(canvasTextRecorder).catch(() => undefined);
  await page.evaluate(canvasTextRecorder).catch(() => undefined);
}

/** Whether canvas text is on for the block in force (the setting canvasText). */
export function canvasTextOn(): boolean {
  try {
    return currentSettings().canvasText;
  } catch {
    return false;
  }
}

/** Canvas text on a test's page where the block in force switches it on; nothing otherwise. */
export async function canvasTextHere(page: Page | undefined): Promise<void> {
  if (page && canvasTextOn()) await recordCanvasText(page, reachOf('steps'));
}
