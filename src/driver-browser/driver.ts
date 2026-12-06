// Playwright browser driver. Human-tier actions use real mouse and keyboard input.
import type { ElementHandle, Frame, Page } from '@playwright/test';
import {
  type Action,
  type CaptureOptions,
  type CaptureResult,
  capturePage,
  imageBackdrops,
  type Driver,
  type WaitCondition,
} from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import { exposeClosedRoots } from './closed.ts';
import {
  type NestedFrame,
  type Recipe,
  RECIPES,
  type RevealAction,
  type SnapshotFile,
} from '../snapshot/index.ts';

const REFS = 'playblocks.refs';

/** Turn a captured frame document into markup that can sit inside its <iframe> element. */
export function frameMarkup(html: string): string {
  return html
    .replace(/^<html\b/, '<pb-frame')
    .replace(/<\/html>$/, '</pb-frame>')
    .replace(/<head\b/, '<pb-head')
    .replace(/<\/head>/, '</pb-head>')
    .replace(/<body\b/, '<pb-body')
    .replace(/<\/body>(?![\s\S]*<\/body>)/, '</pb-body>');
}

export class BrowserDriver implements Driver {
  readonly kind = 'browser' as const;
  readonly page: Page;
  #frames = new Map<string, Frame>();
  timeout: number;

  constructor(page: Page, opts: { timeout?: number } = {}) {
    this.page = page;
    this.timeout = opts.timeout ?? 10_000;
  }

  async snapshot(recipe: Recipe = RECIPES.step): Promise<SnapshotFile> {
    const page = this.page;
    const main = page.mainFrame();
    this.#frames = new Map([['', main]]);
    const opts: CaptureOptions = { prefix: '', offsetX: 0, offsetY: 0, maxHits: recipe.hits };
    // Closed shadow roots and what sits in them, through DevTools (Chromium).
    if (recipe.closedRoots) await exposeClosedRoots(page).catch(() => 0);
    const t0 = performance.now();
    // Background images behind text: their colours, for the text's ink (read only, short budget).
    await main.evaluate(imageBackdrops, 300).catch(() => 0);
    const top = (await main.evaluate(capturePage, opts)) as CaptureResult;
    let nodes = top.count;
    let skipped = top.skippedHits;
    let html = top.html;
    // Controls the markup gives no name (icon buttons): Chromium's accessibility tree names them,
    // one candidate at a time (C8), marked as named by that source.
    const axAt = performance.now();
    const named: Record<string, string> =
      recipe.axNames && top.noName?.length ? await axNames(page, top.noName).catch(() => ({})) : {};
    for (const [ref, name] of Object.entries(named))
      html = html.replace(
        new RegExp(`(<[a-z][\\w-]*\\s+data-pb-id="${ref}")`),
        `$1 aria-label="${escAttr(name)}" data-pb-from="name=ax-browser" data-pb-claims="${escAttr(
          JSON.stringify({
            name: [
              { s: 'dom', v: '' },
              { s: 'ax-browser', v: name },
            ],
          }),
        )}"`,
      );
    const axMs = Math.round(performance.now() - axAt);
    const frames: NestedFrame[] = [];
    let k = 1;
    for (const frame of page.frames()) {
      if (frame === main || frame.isDetached()) continue;
      try {
        const fe = await frame.frameElement();
        const box = await fe.boundingBox();
        const parentRef = await fe.evaluate(
          (el, key) => (window as any)[Symbol.for(key)]?.byEl.get(el) as string | undefined,
          REFS,
        );
        if (!box || !parentRef) continue;
        const prefix = `f${k++}`;
        const sub = (await frame.evaluate(capturePage, {
          prefix,
          offsetX: box.x,
          offsetY: box.y,
          maxHits: 500,
        })) as CaptureResult;
        this.#frames.set(prefix, frame);
        nodes += sub.count;
        skipped += sub.skippedHits;
        frames.push({ prefix, ref: parentRef, offset: { x: box.x, y: box.y }, scale: 1 });
        const marker = new RegExp(`(<iframe\\b[^>]*data-pb-frame="${parentRef}"[^>]*>)`);
        html = html.replace(marker, (m) => `${m}${frameMarkup(sub.html)}`);
      } catch {
        // A frame that navigated or closed during capture is skipped.
      }
    }
    // The picture, when the recipe asks for it: "is it drawn" can then be answered (K5).
    let screenshot: string | undefined;
    let picMs = 0;
    if (recipe.picture) {
      const t = performance.now();
      screenshot = await page
        .screenshot({ scale: 'css', type: 'jpeg', quality: 70, timeout: 3000, caret: 'initial' })
        .then((b) => `data:image/jpeg;base64,${b.toString('base64')}`)
        .catch(() => undefined);
      picMs = Math.round(performance.now() - t);
    }
    return {
      v: 1,
      kind: 'browser',
      viewport: top.viewport,
      html,
      ...(screenshot ? { screenshot } : {}),
      meta: { url: top.url, title: top.title, capturedAt: new Date().toISOString() },
      frame: { scroll: top.scroll, scale: top.dpr, treeAt: top.at },
      sources: [
        {
          name: 'dom',
          ms: Math.round(performance.now() - t0),
          nodes,
          ...(skipped
            ? {
                cut: 'maxNodes' as const,
                limit: opts.maxHits,
                note: `${skipped} elements in view without a hit test`,
              }
            : {}),
        },
        ...(screenshot ? [{ name: 'pixels', ms: picMs, nodes: 0, note: `recipe ${recipe.name}` }] : []),
        ...(recipe.axNames && top.noName?.length
          ? [
              {
                name: 'ax-browser',
                ms: axMs,
                nodes: Object.keys(named).length,
                note: `${top.noName.length} unnamed controls asked`,
              },
            ]
          : []),
      ],
      ...(frames.length ? { frames } : {}),
    };
  }

  /**
   * A picture of the page to go with a snapshot (composite rebuild C2): in CSS pixels, so boxes
   * and pixels share units on every device pixel ratio, with the page's scroll while it was taken
   * (read before and after; a picture taken while the page scrolled is retaken once).
   */
  async picture(
    opts: { fullPage?: boolean } = {},
  ): Promise<{ png: Buffer; scroll: { x: number; y: number }; at: number }> {
    const scrollNow = () => this.page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
    for (let attempt = 0; ; attempt++) {
      const before = await scrollNow();
      const at = Date.now();
      const png = await this.page.screenshot({ fullPage: !!opts.fullPage, scale: 'css' });
      const after = await scrollNow();
      if ((before.x === after.x && before.y === after.y) || attempt > 0) return { png, scroll: after, at };
    }
  }

  async find(locator: string): Promise<number> {
    return this.page.locator(locator).count();
  }

  /** The live element for a ref from the latest snapshot. */
  async handle(ref: string): Promise<ElementHandle<Element>> {
    const m = /^(f\d+)?n\d+$/.exec(ref);
    const frame = this.#frames.get(m?.[1] ?? '');
    if (!m || !frame)
      throw new PbError('E_STALE_REF', `unknown ref "${ref}"`, { fix: 'take a new snapshot' });
    const h = await frame
      .evaluateHandle(
        ([r, key]) => {
          const el = (window as any)[Symbol.for(key)]?.byRef.get(r) as Element | undefined;
          return el?.isConnected ? el : null;
        },
        [ref, REFS] as const,
      )
      .catch(() => null);
    const el = h?.asElement();
    if (!el) throw new PbError('E_STALE_REF', `element ${ref} is gone`, { fix: 'take a new snapshot' });
    return el as ElementHandle<Element>;
  }

  async act(ref: string, a: Action): Promise<void> {
    const page = this.page;
    const timeout = this.timeout;
    // An unknown key name is the caller's mistake (E_INPUT), as on the desktop, not an internal error.
    const press = async (raw: string) => {
      const key = browserKey(raw);
      const fn = /^F(1[3-9]|2[0-4])$/.exec(key.split('+').at(-1) ?? '');
      if (fn) return this.#extraFunctionKey(key);
      return page.keyboard.press(key).catch((e: Error) => {
        if (/Unknown key/i.test(e.message))
          throw new PbError('E_INPUT', `unknown key "${key}"`, {
            fix: 'use a key name such as Enter, Tab, Escape, Backspace, Delete, ArrowDown, PageDown, F5, Control+A, or one character',
          });
        throw e;
      });
    };
    if (a.name === 'press' && ref === 'page') {
      await press(a.key ?? 'Enter');
      return;
    }
    // The page itself scrolls with the wheel, as a person scrolls it (round 8, R8-18; HCR-02).
    if (a.name === 'scroll' && ref === 'page') {
      const vp = this.page.viewportSize() ?? { width: 1280, height: 720 };
      await this.page.mouse.move(vp.width / 2, vp.height / 2);
      await this.page.mouse.wheel(a.dx ?? 0, a.dy ?? 400);
      return;
    }
    if (a.name === 'type' && ref === 'page') {
      await this.page.keyboard.type(a.text ?? '');
      return;
    }
    const el = await this.handle(ref);
    switch (a.name) {
      case 'click':
        return el.click({ timeout });
      case 'dblclick':
        return el.dblclick({ timeout });
      case 'rightclick':
        return el.click({ button: 'right', timeout });
      case 'hover':
        return el.hover({ timeout });
      case 'focus':
        return el.focus();
      case 'type': {
        await el.click({ timeout });
        // Long text goes in pieces, so a caller that has gone away stops it between them.
        const chars = Array.from(a.text ?? '');
        for (let i = 0; i < chars.length; i += 256) {
          if (a.signal?.aborted)
            throw new PbError('E_STATE', 'the call was cancelled (the client went away)');
          await page.keyboard.type(chars.slice(i, i + 256).join(''));
        }
        return;
      }
      case 'clear':
        await el.click({ timeout });
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
        await page.keyboard.press('Backspace');
        return;
      case 'fill':
        return el.fill(a.text ?? '', { timeout });
      case 'paste':
        // A person's paste: the text arrives at once, as one input event, where the caret is.
        await el.click({ timeout });
        await page.keyboard.insertText(a.text ?? '');
        return;
      case 'press':
        await el.focus();
        await press(a.key ?? 'Enter');
        return;
      case 'select':
        await el.selectOption(
          (a.values ?? [a.text ?? '']).map((label) => ({ label })),
          { timeout },
        );
        return;
      case 'check':
        return el.check({ timeout });
      case 'uncheck':
        return el.uncheck({ timeout });
      case 'scroll': {
        await el.hover({ timeout });
        await page.mouse.wheel(a.dx ?? 0, a.dy ?? 300);
        return;
      }
      case 'upload':
        return el.setInputFiles(a.files ?? [], { timeout });
      default:
        throw new PbError('E_INPUT', `unknown action "${(a as Action).name}"`);
    }
  }

  /** F13 to F24: Playwright's keyboard has no such keys, so Chromium gets them through CDP. */
  async #extraFunctionKey(chord: string): Promise<void> {
    const parts = chord.split('+');
    const key = parts.pop()!;
    const n = Number(key.slice(1));
    const mods =
      (parts.includes('Alt') ? 1 : 0) |
      (parts.includes('Control') ? 2 : 0) |
      (parts.includes('Meta') ? 4 : 0) |
      (parts.includes('Shift') ? 8 : 0);
    let cdp: import('@playwright/test').CDPSession;
    try {
      cdp = await this.page.context().newCDPSession(this.page);
    } catch {
      throw new PbError('E_UNSUPPORTED', `${key} needs a Chromium browser`);
    }
    const base = { key, code: key, windowsVirtualKeyCode: 0x7c + n - 13, modifiers: mods };
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    await cdp.detach().catch(() => {});
  }

  /** Drag an element onto another one, or by an offset in pixels, with the real mouse (Phase 61). */
  async drag(ref: string, to: { ref?: string; dx?: number; dy?: number }): Promise<void> {
    const centre = async (r: string) => {
      const el = await this.handle(r);
      await el.scrollIntoViewIfNeeded().catch(() => {});
      const b = await el.boundingBox();
      if (!b) throw new PbError('E_STATE', `element ${r} is not on screen`);
      return [b.x + b.width / 2, b.y + b.height / 2] as const;
    };
    const [x1, y1] = await centre(ref);
    const [x2, y2] = to.ref ? await centre(to.ref) : [x1 + (to.dx ?? 0), y1 + (to.dy ?? 0)];
    const m = this.page.mouse;
    await m.move(x1, y1);
    await m.down();
    await m.move(x2, y2, { steps: 12 });
    await m.up();
  }

  async reveal(steps: RevealAction[]): Promise<void> {
    const page = this.page;
    for (const s of steps) {
      if (s.action === 'scroll') {
        if (s.target === 'page') {
          // Wheel over the page edge so a scroll container under the cursor does not take it.
          await page.mouse.move(2, 2);
        } else {
          const box = await (await this.handle(s.target)).boundingBox();
          if (!box) throw new PbError('E_STATE', `cannot scroll ${s.target}: not on screen`);
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        }
        await page.mouse.wheel(s.dx ?? 0, s.dy ?? 0);
        await page.waitForTimeout(60);
      } else if (s.action === 'expand' || s.action === 'open' || s.action === 'select') {
        await (await this.handle(s.target)).click({ timeout: this.timeout });
      } else if (s.action === 'hover') {
        await (await this.handle(s.target)).hover({ timeout: this.timeout });
      } else if (s.action === 'resize') {
        await page.setViewportSize({ width: s.width ?? 1280, height: s.height ?? 720 });
      } else if (s.action === 'dismiss') {
        await page.keyboard.press('Escape');
      }
    }
  }

  async wait(c: WaitCondition, timeoutMs = this.timeout): Promise<void> {
    if ('ms' in c) return this.page.waitForTimeout(c.ms);
    if ('load' in c) return this.page.waitForLoadState(c.load, { timeout: timeoutMs });
    // The page's own text: PlayBlocks' panel, labels and chat never satisfy a wait (round 8, R8-5;
    // the same rule steps use).
    await this.page
      .getByText(c.text)
      .and(this.page.locator(':not([data-pb-overlay], [data-pb-overlay] *)'))
      .first()
      .waitFor({ state: c.gone ? 'hidden' : 'visible', timeout: timeoutMs });
  }

  screenshot(opts: { fullPage?: boolean } = {}): Promise<Buffer> {
    // CSS pixels, so a picture lines up with snapshot boxes on any device pixel ratio (C2).
    return this.page.screenshot({ fullPage: opts.fullPage, scale: 'css' });
  }

  async close(): Promise<void> {
    await this.page.close();
  }
}

const CANONICAL_KEYS = [
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Enter',
  'Escape',
  'Tab',
  'Backspace',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Control',
  'Shift',
  'Alt',
  'Meta',
  'Space',
];

/** Key names in any letter case ("capslock", "f13") become the names the browser knows. */
export function browserKey(chord: string): string {
  return chord
    .split('+')
    .map((k) => {
      if (/^f\d{1,2}$/i.test(k)) return k.toUpperCase();
      return CANONICAL_KEYS.find((c) => c.toLowerCase() === k.toLowerCase()) ?? k;
    })
    .join('+');
}

const escAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Names Chromium's accessibility tree computes for these refs (Chromium only; others: none). */
async function axNames(
  page: import('@playwright/test').Page,
  refs: string[],
): Promise<Record<string, string>> {
  const cdp = await page.context().newCDPSession(page);
  const out: Record<string, string> = {};
  try {
    for (const ref of refs) {
      const r = (await cdp.send('Runtime.evaluate', {
        expression: `window[Symbol.for('playblocks.refs')]?.byRef.get(${JSON.stringify(ref)})`,
      })) as { result: { objectId?: string } };
      const id = r.result.objectId;
      if (!id) continue;
      const ax = (await cdp.send('Accessibility.getPartialAXTree', {
        objectId: id,
        fetchRelatives: false,
      })) as {
        nodes?: { ignored?: boolean; name?: { value?: unknown } }[];
      };
      const name = ax.nodes?.find((n) => !n.ignored)?.name?.value;
      if (typeof name === 'string' && name.trim()) out[ref] = name.trim().slice(0, 200);
      await cdp.send('Runtime.releaseObject', { objectId: id }).catch(() => {});
    }
  } finally {
    await cdp.detach().catch(() => {});
  }
  return out;
}
