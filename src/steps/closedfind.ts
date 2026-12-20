// Human mode on top of the DevTools snapshot. Playwright's locators cannot enter a closed shadow
// root; the composite snapshot can (see driver-browser/closed.ts). When a step's element is not
// found the ordinary way, and the page has closed roots, the description is looked up in the
// snapshot, among the elements only DevTools showed, and the step acts on those through element
// handles: real mouse and keys at the element, as a person would.
//
// What comes back stands in for a Locator for what steps do with one (act, read, check, wait for
// it to show); anything else says plainly that it is not available inside a closed root.
import type { ElementHandle, Locator, Page } from '@playwright/test';
import { type Description, formatDescription } from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import { canvasTextOn } from './canvastext.ts';

const hasClosed = new WeakMap<Page, { at: number; n: number }>();

/**
 * Elements matching a description that only DevTools or the canvas notes show (inside closed
 * shadow roots, or text drawn on a canvas), as a stand-in locator.
 */
export async function findInClosed(
  page: Page,
  t: Description,
  mode: 'human' | 'full',
): Promise<Locator | undefined> {
  if (!page || typeof page.context !== 'function') return undefined;
  const { exposeClosedRoots } = await import('../driver-browser/index.ts');
  const seen = hasClosed.get(page);
  // Looking costs a DevTools walk of the document: a page without closed roots is not asked again
  // for two seconds.
  let n = seen && Date.now() - seen.at < 2000 && seen.n === 0 ? 0 : -1;
  if (n < 0) {
    n = await exposeClosedRoots(page).catch(() => 0);
    hasClosed.set(page, { at: Date.now(), n });
  }
  // The notes of canvas text are asked for only where canvas text is on.
  const canvas = canvasTextOn()
    ? await page
        .evaluate(() => {
          const notes = (window as any)[Symbol.for('playblocks.canvas')] as
            | WeakMap<Element, unknown[]>
            | undefined;
          return !!notes && [...document.querySelectorAll('canvas')].some((c) => !!notes.get(c)?.length);
        })
        .catch(() => false)
    : false;
  if (!n && !canvas) return undefined;
  const { pageCapture } = await import('./capture.ts');
  const { Snapshot, query } = await import('../snapshot/index.ts');
  // The page's composite capture for this moment, shared with picture queries and page data.
  const { file, driver } = await pageCapture(page);
  const snap = new Snapshot(file);
  const closedRefs = new Set(
    [...file.html.matchAll(/data-pb-id="([^"]+)" data-pb-closed="1"/g)].map((m) => m[1]!),
  );
  const painted = new Map(
    [
      ...file.html.matchAll(/data-pb-id="([^"]+)" data-pb-canvas="([^"]+)" data-pb-box="([^"]+)">([^<]*)</g),
    ].map((m) => [m[1]!, { canvas: m[2]!, box: m[3]!.split(',').map(Number), text: m[4]! }] as const),
  );
  const q = formatDescription({ ...t, ordinal: undefined, every: false });
  const refs = query(snap, q, { mode }).map((m) => m.ref);
  const onCanvas = refs.filter((r) => painted.has(r));
  if (onCanvas.length) {
    const spots: CanvasSpot[] = [];
    for (const r of onCanvas) {
      const p = painted.get(r)!;
      const cbox = new RegExp(`data-pb-id="${p.canvas}"[^>]*data-pb-box="([^"]+)"`)
        .exec(file.html)?.[1]
        ?.split(',')
        .map(Number);
      if (!cbox) continue;
      spots.push({
        canvas: await driver.handle(p.canvas),
        dx: p.box[0]! - cbox[0]!,
        dy: p.box[1]! - cbox[1]!,
        w: p.box[2]!,
        h: p.box[3]!,
        text: p.text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'),
      });
    }
    if (spots.length) return canvasLocator(page, spots);
  }
  const inClosed = refs.filter((r) => closedRefs.has(r));
  if (!inClosed.length) return undefined;
  const handles: ElementHandle<Element>[] = [];
  for (const r of inClosed) handles.push(await driver.handle(r));
  return handleLocator(page, handles);
}

interface CanvasSpot {
  canvas: ElementHandle<Element>;
  dx: number;
  dy: number;
  w: number;
  h: number;
  text: string;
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
    click: async (o?: { button?: 'left' | 'right' | 'middle' }) => {
      const p = await at();
      await page.mouse.click(p.x, p.y, { button: o?.button });
    },
    dblclick: async () => {
      const p = await at();
      await page.mouse.dblclick(p.x, p.y);
    },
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

/** A stand-in Locator over element handles (closed roots). */
function handleLocator(page: Page, handles: ElementHandle<Element>[]): Locator {
  const one = () => {
    const h = handles[0];
    if (!h) throw new PbError('E_NOT_FOUND', 'the element inside the closed shadow root is gone');
    return h;
  };
  const sub = (hs: ElementHandle<Element>[]) => handleLocator(page, hs);
  const api: Record<string, unknown> = {
    page: () => page,
    count: async () => handles.length,
    first: () => sub(handles.slice(0, 1)),
    last: () => sub(handles.slice(-1)),
    nth: (i: number) => sub(i < 0 ? handles.slice(i).slice(0, 1) : handles.slice(i, i + 1)),
    all: async () => handles.map((h) => sub([h])),
    filter: () => sub(handles),
    and: () => sub(handles),
    or: () => sub(handles),
    elementHandle: async () => one(),
    elementHandles: async () => handles,
    click: (o?: object) => one().click(o),
    dblclick: (o?: object) => one().dblclick(o),
    hover: (o?: object) => one().hover(o),
    tap: (o?: object) => one().tap(o),
    focus: () => one().focus(),
    fill: (v: string, o?: object) => one().fill(v, o),
    clear: (o?: object) => one().fill('', o),
    press: (k: string, o?: object) => one().press(k, o),
    pressSequentially: (v: string, o?: object) => one().type(v, o),
    type: (v: string, o?: object) => one().type(v, o),
    check: (o?: object) => one().check(o),
    uncheck: (o?: object) => one().uncheck(o),
    setChecked: (c: boolean, o?: object) => (c ? one().check(o) : one().uncheck(o)),
    selectOption: (v: unknown, o?: object) => one().selectOption(v as never, o),
    setInputFiles: (f: unknown, o?: object) => one().setInputFiles(f as never, o),
    scrollIntoViewIfNeeded: (o?: object) => one().scrollIntoViewIfNeeded(o),
    boundingBox: () => one().boundingBox(),
    textContent: () => one().textContent(),
    innerText: () => one().innerText(),
    innerHTML: () => one().innerHTML(),
    inputValue: () => one().inputValue(),
    getAttribute: (n: string) => one().getAttribute(n),
    isVisible: async () => (handles[0] ? handles[0].isVisible() : false),
    isHidden: async () => (handles[0] ? handles[0].isHidden() : true),
    isEnabled: () => one().isEnabled(),
    isDisabled: () => one().isDisabled(),
    isEditable: () => one().isEditable(),
    isChecked: () => one().isChecked(),
    allTextContents: () => Promise.all(handles.map((h) => h.textContent().then((t) => t ?? ''))),
    allInnerTexts: () => Promise.all(handles.map((h) => h.innerText())),
    evaluate: (fn: never, arg?: unknown) => one().evaluate(fn, arg as never),
    evaluateAll: (fn: { toString(): string }, arg?: unknown) =>
      page.evaluate(
        new Function('args', `return (${fn.toString()})(args[0], args[1]);`) as never,
        [handles, arg] as never,
      ),
    dispatchEvent: (type: string, init?: object) => one().dispatchEvent(type, init),
    waitFor: async (o?: { state?: string; timeout?: number }) => {
      const state = o?.state ?? 'visible';
      if (state === 'attached') return;
      if (state === 'detached') {
        const end = Date.now() + (o?.timeout ?? 30_000);
        while (Date.now() < end) {
          if (
            !(await one()
              .evaluate((e) => e.isConnected)
              .catch(() => false))
          )
            return;
          await new Promise((r) => setTimeout(r, 100));
        }
        throw new PbError('E_TIMEOUT', 'still there');
      }
      await one().waitForElementState(state as 'visible' | 'hidden', { timeout: o?.timeout });
    },
    __pbStandIn: true,
    toString: () => `closed-root element (${handles.length})`,
  };
  return new Proxy(api, {
    get(target, k) {
      if (k in target) return target[k as string];
      if (typeof k === 'symbol' || k === 'then') return undefined;
      return () => {
        throw new PbError(
          'E_UNSUPPORTED',
          `"${String(k)}" is not available for an element inside a closed shadow root`,
        );
      };
    },
  }) as unknown as Locator;
}

/** Whether a locator is one of these stand-ins (Playwright's expect cannot take them). */
export const isStandIn = (l: unknown): boolean => !!(l as { __pbStandIn?: boolean } | undefined)?.__pbStandIn;

/** A check on a stand-in: visible, hidden, exists, text, contains, value; polled like expect. */
export async function checkStandIn(
  loc: Locator,
  expect: string,
  not: boolean,
  want: string | undefined,
  timeout = 5000,
): Promise<void> {
  const norm = (x: string) => x.replace(/\s+/g, ' ').trim();
  const test = async (): Promise<boolean> => {
    switch (expect) {
      case 'visible':
        return loc.isVisible();
      case 'hidden':
        return loc.isHidden();
      case 'exists':
        return (await loc.count()) > 0;
      case 'text':
        return norm((await loc.textContent()) ?? '') === norm(want ?? '');
      case 'contains':
        return norm((await loc.textContent()) ?? '').includes(norm(want ?? ''));
      case 'value':
        return (await loc.inputValue()) === want;
      default:
        throw new PbError(
          'E_UNSUPPORTED',
          `"${expect}" cannot be checked inside a closed root or on a canvas`,
        );
    }
  };
  const end = Date.now() + timeout;
  for (;;) {
    const ok = (await test().catch(() => false)) !== not;
    if (ok) return;
    if (Date.now() > end)
      throw new PbError(
        'E_ASSERT',
        `${String(loc)} is ${not ? '' : 'not '}${expect}${want !== undefined ? ` "${want}"` : ''}`,
      );
    await new Promise((r) => setTimeout(r, 100));
  }
}
