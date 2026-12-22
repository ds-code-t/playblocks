// Text drawn on a canvas: no element at all, so only the frame holds it (canvastext.ts). A step reads
// it, and acts where it is drawn, through a stand-in: the real mouse at the text, as a person would.
//
// A stand-in stands in for a Locator for what steps do with one (act, read, check, wait for it to
// show); anything else says plainly that it is not available for text on a canvas.
import type { ElementHandle, Locator, Page } from '@playwright/test';
import type { BrowserDriver } from '../driver-browser/index.ts';
import { PbError } from '../registry/index.ts';
import type { SNode } from '../snapshot/index.ts';

/** A stand-in for a node of the frame that is text on a canvas; undefined for any other node. */
export async function standInFor(page: Page, driver: BrowserDriver, n: SNode): Promise<Locator | undefined> {
  const canvas = n.el.getAttribute('data-pb-canvas');
  if (!canvas) return undefined;
  const box = (n.el.getAttribute('data-pb-box') ?? '').split(',').map(Number);
  const cbox = (
    n.el.ownerDocument.querySelector(`[data-pb-id="${canvas}"]`)?.getAttribute('data-pb-box') ?? ''
  )
    .split(',')
    .map(Number);
  if (box.length < 4 || cbox.length < 4) return undefined;
  return canvasLocator(page, [
    {
      canvas: await driver.handle(canvas),
      dx: box[0]! - cbox[0]!,
      dy: box[1]! - cbox[1]!,
      w: box[2]!,
      h: box[3]!,
      text: n.el.textContent ?? '',
    },
  ]);
}

interface CanvasSpot {
  canvas: ElementHandle<Element>;
  dx: number;
  dy: number;
  w: number;
  h: number;
  text: string;
}

/** What a press on an element is given, as Playwright's own locators take it. */
interface PressOptions {
  button?: 'left' | 'right' | 'middle';
  modifiers?: ('Alt' | 'Control' | 'Meta' | 'Shift')[];
}

/** A stand-in Locator for text drawn on a canvas: read it, and act where it is drawn. */
function canvasLocator(page: Page, spots: CanvasSpot[]): Locator {
  const one = () => {
    const s = spots[0];
    if (!s) throw new PbError('E_NOT_FOUND', 'the text on the canvas is gone');
    return s;
  };
  const at = async () => {
    const s = one();
    await s.canvas.scrollIntoViewIfNeeded().catch(() => {});
    const b = await s.canvas.boundingBox();
    if (!b) throw new PbError('E_STATE', 'the canvas is not on screen');
    return { x: b.x + s.dx + s.w / 2, y: b.y + s.dy + s.h / 2 };
  };
  // The keys a person holds while pressing (`shift-click`) are held here: Playwright's mouse takes none.
  const press = async (o: PressOptions = {}, clickCount = 1) => {
    const p = await at();
    const keys = o.modifiers ?? [];
    for (const k of keys) await page.keyboard.down(k);
    try {
      await page.mouse.click(p.x, p.y, { button: o.button, clickCount });
    } finally {
      for (const k of keys.toReversed()) await page.keyboard.up(k);
    }
  };
  const sub = (l: CanvasSpot[]) => canvasLocator(page, l);
  const api: Record<string, unknown> = {
    page: () => page,
    count: async () => spots.length,
    first: () => sub(spots.slice(0, 1)),
    last: () => sub(spots.slice(-1)),
    nth: (i: number) => sub(i < 0 ? spots.slice(i).slice(0, 1) : spots.slice(i, i + 1)),
    all: async () => spots.map((s) => sub([s])),
    filter: () => sub(spots),
    and: () => sub(spots),
    or: () => sub(spots),
    click: (o?: PressOptions) => press(o),
    dblclick: (o?: PressOptions) => press(o, 2),
    hover: async () => {
      const p = await at();
      await page.mouse.move(p.x, p.y);
    },
    scrollIntoViewIfNeeded: () => one().canvas.scrollIntoViewIfNeeded(),
    boundingBox: async () => {
      const s = one();
      const b = await s.canvas.boundingBox();
      return b ? { x: b.x + s.dx, y: b.y + s.dy, width: s.w, height: s.h } : null;
    },
    textContent: async () => one().text,
    innerText: async () => one().text,
    allTextContents: async () => spots.map((s) => s.text),
    allInnerTexts: async () => spots.map((s) => s.text),
    getAttribute: async () => null,
    isVisible: async () => (spots[0] ? spots[0].canvas.isVisible() : false),
    isHidden: async () => (spots[0] ? spots[0].canvas.isHidden() : true),
    isEnabled: async () => true,
    isDisabled: async () => false,
    waitFor: async (o?: { state?: string; timeout?: number }) => {
      if ((o?.state ?? 'visible') === 'visible')
        await one().canvas.waitForElementState('visible', { timeout: o?.timeout });
    },
    __pbStandIn: true,
    toString: () => `text on a canvas (${spots.map((s) => s.text).join(', ')})`,
  };
  return new Proxy(api, {
    get(target, k) {
      if (k in target) return target[k as string];
      if (typeof k === 'symbol' || k === 'then') return undefined;
      return () => {
        throw new PbError('E_UNSUPPORTED', `"${String(k)}" is not available for text drawn on a canvas`, {
          possibleCause:
            'this may be because text drawn on a canvas can only be read, checked, clicked, double-clicked or hovered',
        });
      };
    },
  }) as unknown as Locator;
}

/** Whether a locator is one of these stand-ins (Playwright's expect cannot take them). */
export const isStandIn = (l: unknown): boolean => !!(l as { __pbStandIn?: boolean } | undefined)?.__pbStandIn;
