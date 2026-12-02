// Playwright browser driver. Human-tier actions use real mouse and keyboard input.
import type { ElementHandle, Frame, Page } from '@playwright/test';
import {
  type Action,
  type CaptureOptions,
  type CaptureResult,
  capturePage,
  type Driver,
  type WaitCondition,
} from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import type { RevealAction, SnapshotFile } from '../snapshot/index.ts';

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

  async snapshot(): Promise<SnapshotFile> {
    const page = this.page;
    const main = page.mainFrame();
    this.#frames = new Map([['', main]]);
    const opts: CaptureOptions = { prefix: '', offsetX: 0, offsetY: 0, maxHits: 2000 };
    const top = (await main.evaluate(capturePage, opts)) as CaptureResult;
    let html = top.html;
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
        const marker = new RegExp(`(<iframe\\b[^>]*data-pb-frame="${parentRef}"[^>]*>)`);
        html = html.replace(marker, (m) => `${m}${frameMarkup(sub.html)}`);
      } catch {
        // A frame that navigated or closed during capture is skipped.
      }
    }
    return {
      v: 1,
      kind: 'browser',
      viewport: top.viewport,
      html,
      meta: { url: top.url, title: top.title, capturedAt: new Date().toISOString() },
    };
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
    const press = (key: string) =>
      page.keyboard.press(key).catch((e: Error) => {
        if (/Unknown key/i.test(e.message))
          throw new PbError('E_INPUT', `unknown key "${key}"`, {
            fix: 'use a key name such as Enter, Tab, Escape, Backspace, Delete, ArrowDown, PageDown, F5, Control+A, or one character',
          });
        throw e;
      });
    if (a.name === 'press' && ref === 'page') {
      await press(a.key ?? 'Enter');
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
      case 'type':
        await el.click({ timeout });
        await page.keyboard.type(a.text ?? '');
        return;
      case 'clear':
        await el.click({ timeout });
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
        await page.keyboard.press('Backspace');
        return;
      case 'fill':
        return el.fill(a.text ?? '', { timeout });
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
      } else if (s.action === 'expand' || s.action === 'open') {
        await (await this.handle(s.target)).click({ timeout: this.timeout });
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
    await this.page
      .getByText(c.text)
      .first()
      .waitFor({ state: c.gone ? 'hidden' : 'visible', timeout: timeoutMs });
  }

  screenshot(opts: { fullPage?: boolean } = {}): Promise<Buffer> {
    return this.page.screenshot({ fullPage: opts.fullPage });
  }

  async close(): Promise<void> {
    await this.page.close();
  }
}
