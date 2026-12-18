// Playwright browser driver. Human-tier actions use real mouse and keyboard input.
import { inflateSync } from 'node:zlib';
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
import { publishRefs, refOf } from './refs.ts';
import {
  captureDomSnapshot,
  type DomSnapResult,
  averagePng,
  hoverRulesOf,
  imageColourOf,
  prereads,
  serializeDomSnapshot,
  topAndFocus,
  useParser,
} from './domsnap.ts';
import {
  type NestedFrame,
  type Recipe,
  RECIPES,
  type RevealAction,
  type SnapshotFile,
  parseMarkup,
} from '../snapshot/index.ts';

useParser(parseMarkup);

/** The snapshot's base: which reader built the tree, and why. */
export interface BaseChoice {
  base: 'domsnapshot' | 'walker';
  why: string;
  /** DOM nodes on the page, as DevTools counts them (when it was asked). */
  nodes?: number;
}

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

/**
 * Whether the run is locked to the most passive level: then the in-page reader is refused (a huge
 * page, a browser without DevTools, print emulation), never used quietly. Set by the steps layer
 * from its settings (intrusiveness.never).
 */
export const passiveLock = { on: (): boolean => false };

export class BrowserDriver implements Driver {
  readonly kind = 'browser' as const;
  readonly page: Page;
  #frames = new Map<string, Frame>();
  /** Ref to DevTools' backend node id, when the last capture was built from DOMSnapshot. */
  #backend?: Map<string, number>;
  /** How the last snapshot was built. */
  lastBase?: BaseChoice;
  timeout: number;

  constructor(page: Page, opts: { timeout?: number } = {}) {
    this.page = page;
    this.timeout = opts.timeout ?? 10_000;
  }

  async snapshot(recipe: Recipe = RECIPES.step): Promise<SnapshotFile> {
    const choice = await this.pickBase(recipe);
    this.lastBase = choice;
    if (choice.base === 'domsnapshot') {
      try {
        return await this.#fromDomSnapshot(recipe, choice);
      } catch (e) {
        // DOMSnapshot is experimental in the protocol: a failed call falls back to the walker, and says so.
        this.lastBase = {
          base: 'walker',
          why: `DOMSnapshot failed (${(e as Error).message.split('\n')[0]})`,
        };
      }
    }
    // A run locked to the most passive level never reads the page from inside it, not quietly.
    if (passiveLock.on())
      throw new PbError(
        'E_UNSUPPORTED',
        `this page cannot be read passively: ${this.lastBase?.why ?? choice.why}`,
        {
          possibleCause:
            'the run may be locked to the most passive level (intrusiveness: { never: true }), and reading this page needs the reader inside it',
        },
      );
    return this.#fromWalker(recipe);
  }

  /**
   * DevTools' DOMSnapshot on ordinary pages, the viewport walker on huge ones (Dan, 2026-12-06
   * 12:24, locked). The recipe's `base` can pin either; `huge` is the cut (DOM nodes, as DevTools'
   * own counter says, read from outside). Browsers without DevTools (Firefox, WebKit) use the walker.
   */
  async pickBase(recipe: Recipe): Promise<BaseChoice> {
    const want = recipe.base ?? 'auto';
    if (want === 'walker') return { base: 'walker', why: 'the recipe asks for the walker' };
    let cdp: import('@playwright/test').CDPSession;
    try {
      cdp = await this.page.context().newCDPSession(this.page);
    } catch {
      return { base: 'walker', why: 'no DevTools in this browser' };
    }
    try {
      if (want === 'domsnapshot') return { base: 'domsnapshot', why: 'the recipe asks for DOMSnapshot' };
      await cdp.send('Performance.enable');
      const { metrics } = (await cdp.send('Performance.getMetrics')) as {
        metrics: { name: string; value: number }[];
      };
      await cdp.send('Performance.disable').catch(() => {});
      const nodes = metrics.find((m) => m.name === 'Nodes')?.value ?? 0;
      const huge = recipe.huge ?? HUGE_NODES;
      return nodes > huge
        ? { base: 'walker', why: `huge page (${nodes} DOM nodes, over ${huge})`, nodes }
        : { base: 'domsnapshot', why: `ordinary page (${nodes} DOM nodes)`, nodes };
    } catch {
      return { base: 'walker', why: 'DevTools could not count the page' };
    } finally {
      await cdp.detach().catch(() => {});
    }
  }

  /** The snapshot built from DevTools' DOMSnapshot, read from outside the page. */
  async #fromDomSnapshot(recipe: Recipe, choice: BaseChoice): Promise<SnapshotFile> {
    const page = this.page;
    const main = page.mainFrame();
    const t0 = performance.now();
    const cdp = await page.context().newCDPSession(page);
    let r: DomSnapResult;
    const backend = new Map<string, number>();
    const frames: NestedFrame[] = [];
    let screenshot: string | undefined;
    let picMs = 0;
    let named: Record<string, string> = {};
    let axMs = 0;
    let oopCount = 0;
    try {
      const vp = page.viewportSize() ??
        ((await main.evaluate(() => ({ width: innerWidth, height: innerHeight })).catch(() => undefined)) as
          | { width: number; height: number }
          | undefined) ?? { width: 1280, height: 720 };
      const reply = await captureDomSnapshot(cdp);
      const { top, focused } = await topAndFocus(cdp);
      const hoverRules = await hoverRulesOf(cdp).catch(() => []);
      const pre = prereads(reply);
      // Textareas' live values (DOMSnapshot leaves them out), read through DevTools.
      const values = new Map<number, string>();
      for (const id of pre.textareas.slice(0, 200)) {
        try {
          const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: id });
          const got = (await cdp.send('Runtime.callFunctionOn', {
            objectId: object.objectId!,
            returnByValue: true,
            functionDeclaration: 'function () { return String(this.value).slice(0, 500); }',
          })) as { result: { value?: string } };
          if (typeof got.result.value === 'string') values.set(id, got.result.value);
        } catch {
          // Gone: the markup's text stands.
        }
      }
      // Background images behind text: the average colour of what DevTools paints there,
      // pictured from outside at 8 by 8, within a short budget. Off screen: not known.
      const imageBg = new Map<number, string>();
      const imgAt = performance.now();
      for (const im of pre.images) {
        if (performance.now() - imgAt > 300) break;
        const b = im.box;
        if (b.w < 1 || b.h < 1 || b.x + b.w <= 0 || b.y + b.h <= 0 || b.x >= vp.width || b.y >= vp.height) {
          const known = imageColourOf(im.css, inflateSync);
          if (known) imageBg.set(im.backend, known);
          continue;
        }
        try {
          const shot = (await cdp.send('Page.captureScreenshot', {
            format: 'png',
            clip: {
              x: Math.max(0, b.x),
              y: Math.max(0, b.y),
              width: b.w,
              height: b.h,
              scale: 8 / Math.max(b.w, b.h),
            },
            captureBeyondViewport: false,
          })) as { data: string };
          const avg = averagePng(Buffer.from(shot.data, 'base64'), inflateSync);
          if (avg) imageBg.set(im.backend, avg);
        } catch {
          // Not readable: the colour under the image stands.
        }
      }
      r = serializeDomSnapshot(reply, {
        maxHits: recipe.hits,
        closedRoots: recipe.closedRoots,
        viewport: vp,
        topLayer: top,
        focused,
        hoverRules,
        values,
        imageBg,
      });
      for (const [k, v] of r.backend) backend.set(k, v);
      frames.push(...r.frames);
      // Canvas text the page drew (steps/canvastext.ts keeps notes in the page; read per canvas).
      const canvasMarks = new Map<string, string>();
      for (const c of r.canvases.slice(0, 20)) {
        try {
          const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: c.backend });
          const got = (await cdp.send('Runtime.callFunctionOn', {
            objectId: object.objectId!,
            returnByValue: true,
            functionDeclaration: `function () {
              const m = this.ownerDocument.defaultView[Symbol.for('playblocks.canvas')];
              return { notes: (m && m.get(this)) || [], w: this.width, h: this.height };
            }`,
          })) as {
            result: {
              value?: {
                notes: { text: string; x: number; y: number; w: number; h: number }[];
                w: number;
                h: number;
              };
            };
          };
          const v = got.result.value;
          if (!v?.notes.length) continue;
          const sx = v.w ? c.box.w / v.w : 1;
          const sy = v.h ? c.box.h / v.h : 1;
          canvasMarks.set(
            c.ref,
            v.notes
              .map(
                (t, i) =>
                  `<pb-canvas-text data-pb-id="${c.ref}c${i}" data-pb-canvas="${c.ref}" data-pb-box="${r1(c.box.x + t.x * sx)},${r1(c.box.y + t.y * sy)},${r1(t.w * sx)},${r1(t.h * sy)}">${escText(t.text)}</pb-canvas-text>`,
              )
              .join(''),
          );
        } catch {
          // A canvas that went away.
        }
      }
      r.html = r.html.replace(/\u0002([^\u0002]+)\u0002/g, (_m, ref: string) => canvasMarks.get(ref) ?? '');
      // Controls the markup gives no name: Chromium's accessibility tree, per candidate.
      const axAt = performance.now();
      if (recipe.axNames && r.noName.length) {
        named = await axNamesBy(cdp, r.noName, async (ref) => {
          const id = r.backend.get(ref);
          if (id === undefined) return undefined;
          const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: id });
          return object.objectId;
        }).catch(() => ({}));
      }
      axMs = Math.round(performance.now() - axAt);
    } finally {
      await cdp.detach().catch(() => {});
    }
    let html = withNames(r.html, named);
    let nodes = r.count;
    // Out-of-process frames: their own DevTools session, the same reader, laid in by their box.
    this.#frames = new Map([['', main]]);
    let k = frames.length + 1;
    for (const frame of page.frames()) {
      if (frame === main || frame.isDetached()) continue;
      let fcdp: import('@playwright/test').CDPSession;
      try {
        fcdp = await page.context().newCDPSession(frame);
      } catch {
        continue; // Same process: already in the reply.
      }
      try {
        const box = await (await frame.frameElement()).boundingBox();
        if (!box) continue;
        const owner = r.outOfProcess.find(
          (o) =>
            Math.abs(o.box.x - box.x) < 2 &&
            Math.abs(o.box.y - box.y) < 2 &&
            Math.abs(o.box.w - box.width) < 2,
        );
        if (!owner) continue;
        const prefix = `f${k++}`;
        const reply = await captureDomSnapshot(fcdp);
        const sub = serializeDomSnapshot(reply, {
          maxHits: 500,
          closedRoots: recipe.closedRoots,
          viewport: { width: box.width, height: box.height },
          prefix,
          offset: { x: box.x, y: box.y },
        });
        for (const [ref, v] of sub.backend) backend.set(ref, v);
        this.#frames.set(prefix, frame);
        nodes += sub.count;
        oopCount++;
        frames.push({ prefix, ref: owner.ref, offset: { x: box.x, y: box.y }, scale: 1 }, ...sub.frames);
        const marker = new RegExp(`(<iframe\\b[^>]*data-pb-frame="${owner.ref}"[^>]*>)`);
        html = html.replace(
          marker,
          (m) => `${m}${frameMarkup(sub.html.replace(/\u0002[^\u0002]+\u0002/g, ''))}`,
        );
      } catch {
        // A frame that navigated or closed during capture is skipped.
      } finally {
        await fcdp.detach().catch(() => {});
      }
    }
    this.#backend = backend;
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
      viewport: r.viewport,
      html,
      ...(screenshot ? { screenshot } : {}),
      meta: { url: r.url || page.url(), title: r.title, capturedAt: new Date().toISOString() },
      frame: { scroll: r.scroll, scale: await this.#dpr(), treeAt: Date.now() },
      sources: [
        {
          name: 'domsnapshot',
          ms: Math.round(performance.now() - t0),
          nodes,
          note: `base: ${choice.why}${oopCount ? `; ${oopCount} out-of-process frame(s) read in their own session` : ''}`,
          ...(r.skippedHits ? { cut: 'maxNodes' as const, limit: recipe.hits } : {}),
        },
        ...(screenshot ? [{ name: 'pixels', ms: picMs, nodes: 0, note: `recipe ${recipe.name}` }] : []),
        ...(recipe.axNames && r.noName.length
          ? [
              {
                name: 'ax-browser',
                ms: axMs,
                nodes: Object.keys(named).length,
                note: `${r.noName.length} unnamed controls asked`,
              },
            ]
          : []),
      ],
      ...(frames.length ? { frames } : {}),
    };
  }

  async #dpr(): Promise<number> {
    return (await this.page.evaluate(() => window.devicePixelRatio).catch(() => 1)) || 1;
  }

  /** The in-page walker (src/driver/capture.ts): huge pages, and browsers without DevTools. */
  async #fromWalker(recipe: Recipe): Promise<SnapshotFile> {
    this.#backend = undefined;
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
    // one candidate at a time, marked as named by that source.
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
    // The picture, when the recipe asks for it: "is it drawn" can then be answered.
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
          ...(this.lastBase ? { note: `base: walker, ${this.lastBase.why}` } : {}),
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
   * A picture of the page to go with a snapshot: in CSS pixels, so boxes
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
    if (this.#backend) return this.#handleByBackend(ref);
    const m = /^(f\d+)?n\d+$/.exec(ref);
    const frame = this.#frames.get(m?.[1] ?? '');
    if (!m || !frame)
      throw new PbError('E_STALE_REF', `unknown ref "${ref}"`, {
        possibleCause: 'the ref may be from an earlier snapshot (a new snapshot gives current refs)',
      });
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
    if (!el)
      throw new PbError('E_STALE_REF', `element ${ref} is gone`, {
        possibleCause: 'the page may have changed since the snapshot (a new snapshot gives current refs)',
      });
    return el as ElementHandle<Element>;
  }

  /**
   * The live element for a ref of a DOMSnapshot capture: DevTools resolves its backend id, the
   * element is held in its own window's ref map (as the walker holds them), and read back from
   * whichever frame has it. Only when an action needs it.
   */
  async #handleByBackend(ref: string): Promise<ElementHandle<Element>> {
    const id = this.#backend?.get(ref);
    if (id === undefined)
      throw new PbError('E_STALE_REF', `unknown ref "${ref}"`, {
        possibleCause: 'the ref may be from an earlier snapshot (a new snapshot gives current refs)',
      });
    const m = /^(f\d+)?n\d+$/.exec(ref);
    const own = m?.[1] ? this.#frames.get(m[1]) : undefined;
    const cdp = await this.page
      .context()
      .newCDPSession(own && own !== this.page.mainFrame() ? own : this.page);
    try {
      const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: id });
      if (!object.objectId) throw new Error('gone');
      await cdp.send('Runtime.callFunctionOn', {
        objectId: object.objectId,
        functionDeclaration: `function (ref, key) {
          const w = this.ownerDocument.defaultView;
          const k = Symbol.for(key);
          if (!w[k]) Object.defineProperty(w, k, { value: { byRef: new Map(), byEl: new WeakMap() }, configurable: true });
          w[k].byRef.set(ref, this);
          w[k].byEl.set(this, ref);
        }`,
        arguments: [{ value: ref }, { value: REFS }],
      });
    } catch {
      throw new PbError('E_STALE_REF', `element ${ref} is gone`, {
        possibleCause: 'the page may have changed since the snapshot (a new snapshot gives current refs)',
      });
    } finally {
      await cdp.detach().catch(() => {});
    }
    for (const frame of own ? [own] : this.page.frames()) {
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
      if (el) return el as ElementHandle<Element>;
    }
    throw new PbError('E_STALE_REF', `element ${ref} is gone`, {
      possibleCause: 'the page may have changed since the snapshot (a new snapshot gives current refs)',
    });
  }

  /**
   * The ref the last snapshot gave the element a handle points at: from the page's ref map after a
   * walker capture, or by its path through DevTools after a DOMSnapshot one (nothing written).
   */
  async refOf(handle: ElementHandle): Promise<string | undefined> {
    if (this.#backend) return refOf(this.page, handle, this.#backend, this.#frames).catch(() => undefined);
    return handle
      .evaluate((e, key) => (window as any)[Symbol.for(key)]?.byEl.get(e) as string | undefined, REFS)
      .catch(() => undefined);
  }

  /** The live element behind each ref of the last DOMSnapshot capture: its backend node id. */
  liveOf(): ((ref: string) => string | undefined) | undefined {
    const map = this.#backend;
    if (!map) return undefined;
    return (ref) => {
      const id = map.get(ref);
      return id === undefined ? undefined : String(id);
    };
  }

  /**
   * Hand the last DOMSnapshot capture's refs to the page, for the Workbench's in-page tools (the
   * overlay, pointing, recording), as a walker capture leaves them. Workbench and agents only.
   */
  async publishRefs(): Promise<number> {
    return this.#backend ? publishRefs(this.page, this.#backend, this.#frames) : 0;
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
            possibleCause:
              'the key name may be misspelt (Enter, Tab, Escape, Backspace, Delete, ArrowDown, PageDown, F5, Control+A, or one character)',
          });
        throw e;
      });
    };
    if (a.name === 'press' && ref === 'page') {
      await press(a.key ?? 'Enter');
      return;
    }
    // The page itself scrolls with the wheel, as a person scrolls it.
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
    // A point on the page, as a person's pointer goes there: what is drawn rather than listed (a
    // canvas, a block of the Workbench's editor) is reached this way.
    if (ref === 'page' && a.at && ['click', 'dblclick', 'rightclick', 'hover'].includes(a.name)) {
      const [x, y] = a.at;
      await this.page.mouse.move(x, y, { steps: 4 });
      if (a.name === 'click') await this.page.mouse.click(x, y);
      else if (a.name === 'dblclick') await this.page.mouse.dblclick(x, y);
      else if (a.name === 'rightclick') await this.page.mouse.click(x, y, { button: 'right' });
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

  /** Drag an element onto another one, or by an offset in pixels, with the real mouse. */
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
    // CSS pixels, so a picture lines up with snapshot boxes on any device pixel ratio.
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

/** DOM nodes over which a page counts as huge: the walker reads it (viewport first) instead. */
export const HUGE_NODES = 30_000;

const r1 = (x: number) => Math.round(x * 10) / 10;
const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Lay names from the accessibility tree onto the markup, marked with their source. */
function withNames(html: string, named: Record<string, string>): string {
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
  return html;
}

/** Accessibility names for refs, each resolved to a DevTools object by the caller. */
async function axNamesBy(
  cdp: import('@playwright/test').CDPSession,
  refs: string[],
  resolve: (ref: string) => Promise<string | undefined>,
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const ref of refs) {
    const id = await resolve(ref).catch(() => undefined);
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
  return out;
}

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
