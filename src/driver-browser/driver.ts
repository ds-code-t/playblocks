// Playwright browser driver. Actions with human input use real mouse and keyboard input.
import type { CDPSession, ElementHandle, Frame, Page } from '@playwright/test';
import {
  type Action,
  type CaptureOptions,
  type CaptureResult,
  capturePage,
  DROPPED_ATTRIBUTE,
  WHOLE_ATTRIBUTE,
  imageBackdrops,
  type Driver,
  type WaitCondition,
} from '../driver/index.ts';
import { mayRun, PbError, type Reach } from '../registry/index.ts';
import { exposeClosedRoots } from './closed.ts';
import { backendOf, documentOf, framePrefix, processOf, publishRefs, refOf } from './refs.ts';
import { type Image, decodePng } from '../select/index.ts';
import { type DrawnParts, drawnPartsOf } from './frame.ts';
import { kept, outside, screenScale } from './session.ts';
import { shot } from './shot.ts';
import {
  averageColour,
  captureDomSnapshot,
  type DomTree,
  focusedNode,
  documentSheets,
  hoverRulesOfSheets,
  styleSheetsOf,
  imageColourOf,
  imagesBehindText,
  readDomTree,
  topLayerOf,
  useParser,
} from './domsnap.ts';
import {
  type NestedFrame,
  type Recipe,
  RECIPES,
  type RevealAction,
  type SnapshotFile,
  parseMarkup,
  sourceLevel,
} from '../snapshot/index.ts';

useParser(parseMarkup);

/** A page read now, its snapshot written when wanted (`BrowserDriver.read`). */
interface PageRead {
  /** What a frame's drawing needs of the page, read with it. */
  drawn: DrawnParts;
  /** The style sheets the page applies, as text, in order. */
  sheets: string[];
  /** How many elements it holds (what holding it unwritten costs). */
  elements: number;
  /** The snapshot; its markup is written the first time it is asked for. */
  file(): SnapshotFile;
}

/** The snapshot's base: which reader built the tree, and why. */
interface BaseChoice {
  base: 'domsnapshot' | 'walker';
  why: string;
}

const REFS = 'playblocks.refs';
/** The attributes the markup keeps, handed to the reader in the page by their source. */
const ATTRIBUTES = { dropped: DROPPED_ATTRIBUTE, whole: WHOLE_ATTRIBUTE };

/** A picture as a data URL, by what its bytes are (a picture that was resized is a PNG). */
const pictureUrl = (b: Buffer): string =>
  `data:image/${b[0] === 0x89 ? 'png' : 'jpeg'};base64,${b.toString('base64')}`;

/** Turn a captured frame document into markup that can sit inside its <iframe> element. */
function frameMarkup(html: string): string {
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
  /**
   * The frame of each prefix: after a walker capture, every frame it read; after a DOMSnapshot one,
   * the top page ('') and each out-of-process frame (`refs.ts`, `processOf`).
   */
  #frames = new Map<string, Frame>();
  /** The refs of the last capture, when it was built from DOMSnapshot (each names its live element). */
  #refs?: Set<string>;
  /**
   * The main frame's document the last DOMSnapshot capture read. Once the page shows another, the
   * capture's refs are forgotten: the renderer may number its elements again from the start.
   */
  #document?: string;
  /** How the last snapshot was built. */
  lastBase?: BaseChoice;
  /** The style sheets the last capture's page applies, as text, in order (for a frame's drawing). */
  lastSheets: string[] = [];
  timeout: number;

  constructor(page: Page, opts: { timeout?: number } = {}) {
    this.page = page;
    this.timeout = opts.timeout ?? 10_000;
  }

  /**
   * The page's composite. DevTools' DOMSnapshot builds it from outside the page, whatever the page's
   * size. The reader in the page (src/driver/capture.ts) builds it where the recipe pins it (print
   * emulation), in a browser without DevTools (Firefox, WebKit) and when DOMSnapshot fails; `lastBase`
   * says which and why. The reader in the page needs the level page: with `reach`, the level in
   * force where the capture is asked for, a capture below it is refused by the one rule, never
   * taken in the page quietly. `canvasText` reads the notes of text drawn on each canvas (the
   * setting canvasText); without it nothing is asked of the page about canvases.
   */
  async snapshot(
    recipe: Recipe = RECIPES.step,
    opts: { reach?: Reach; canvasText?: boolean } = {},
  ): Promise<SnapshotFile> {
    return (await this.read(recipe, opts)).file();
  }

  /**
   * The page now, read as `snapshot` reads it, with its markup left to be written when the snapshot
   * is wanted (`file()`, once): read from outside, the step reads DevTools' reply and what only the
   * live page can say (the names Chrome gives unnamed controls, the text on canvases, the frames of
   * other processes, the window's picture) and what a frame's drawing needs; writing the markup, its
   * hit tests, colours and hover marks waits. The walker's read is whole at once.
   */
  async read(
    recipe: Recipe = RECIPES.step,
    opts: { reach?: Reach; canvasText?: boolean } = {},
  ): Promise<PageRead> {
    let why = 'the recipe asks for the walker';
    if (recipe.base !== 'walker') {
      const cdp = await outside(this.page);
      why = 'no DevTools in this browser';
      if (cdp) {
        const choice: BaseChoice = { base: 'domsnapshot', why: 'read from outside, through DevTools' };
        this.lastBase = choice;
        try {
          return await this.#fromDomSnapshot(recipe, choice, cdp, !!opts.canvasText);
        } catch (e) {
          // DOMSnapshot is experimental in the protocol: a failed call falls back to the walker, and says so.
          why = `DOMSnapshot failed (${(e as Error).message.split('\n')[0]})`;
        }
      }
    }
    this.lastBase = { base: 'walker', why };
    if (opts.reach) mayRun(`reading this page in the page (${why})`, sourceLevel('dom'), opts.reach);
    const file = await this.#fromWalker(recipe);
    return {
      drawn: drawnPartsOf(file, this.page),
      sheets: this.lastSheets,
      elements: file.html.split(' data-pb-id="').length - 1,
      file: () => file,
    };
  }

  /**
   * The page read from DevTools' DOMSnapshot, from outside the page on its own session, which keeps
   * nothing switched on after it; the markup is written when the snapshot is first wanted.
   */
  async #fromDomSnapshot(
    recipe: Recipe,
    choice: BaseChoice,
    cdp: CDPSession,
    canvasText: boolean,
  ): Promise<PageRead> {
    const page = this.page;
    const main = page.mainFrame();
    const t0 = performance.now();
    let top: DomTree;
    const refs = new Set<string>();
    let screenshot: string | undefined;
    let picMs = 0;
    let named: Record<string, string> = {};
    let axMs = 0;
    let scale = 1;
    let sheets: string[] = [];
    const canvasMarks = new Map<string, string>();
    // Read before the tree, so a navigation during the capture forgets its refs.
    const shown = await documentOf(cdp);
    try {
      const reply = await captureDomSnapshot(cdp);
      // The window in CSS pixels, and the screen's pixels for one of them: both from outside.
      const px = await screenScale(cdp);
      const root = reply.documents[0]?.layout;
      const rootBox = root?.bounds[root.nodeIndex.indexOf(0)];
      const vp = page.viewportSize() ??
        (rootBox
          ? { width: Math.round(rootBox[2] / px), height: Math.round(rootBox[3] / px) }
          : undefined) ?? {
          width: 1280,
          height: 720,
        };
      scale = px;
      const topLayer = await topLayerOf(cdp);
      const focused = await focusedNode(cdp, reply, recipe.closedRoots);
      const sheetTexts = await styleSheetsOf(cdp).catch(() => []);
      const hoverRules = hoverRulesOfSheets(sheetTexts);
      sheets = documentSheets(reply, sheetTexts);
      this.lastSheets = sheets;
      // Background images behind text: the average colour of what DevTools paints there, from one
      // picture of the window taken from outside, within a short budget. Off screen: not known.
      const imageBg = new Map<number, string>();
      const imgAt = performance.now();
      let win: Image | undefined;
      for (const im of imagesBehindText(reply)) {
        if (performance.now() - imgAt > 300) break;
        const b = im.box;
        try {
          win ??= decodePng(await shot(page, { timeout: 3000 }));
          if (
            b.w < 1 ||
            b.h < 1 ||
            b.x + b.w <= 0 ||
            b.y + b.h <= 0 ||
            b.x >= win.width ||
            b.y >= win.height
          ) {
            const known = imageColourOf(im.css);
            if (known) imageBg.set(im.backend, known);
            continue;
          }
          // The picture and the reply's boxes are both in the screen's pixels.
          const avg = averageColour(win, b);
          if (avg) imageBg.set(im.backend, avg);
        } catch {
          // Not readable: the colour under the image stands.
        }
      }
      top = readDomTree(reply, {
        maxHits: recipe.hits,
        closedRoots: recipe.closedRoots,
        viewport: vp,
        px,
        topLayer,
        focused,
        hoverRules,
        imageBg,
      });
      for (const ref of top.refs) refs.add(ref);
      // Canvas text the page drew (steps/canvastext.ts keeps notes in the page; read per canvas),
      // only with canvas text on: off, nothing is asked of the page.
      for (const c of canvasText ? top.canvases.slice(0, 20) : []) {
        try {
          const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: backendOf(c.ref) });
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
      // Controls the markup gives no name: Chromium's accessibility tree, per candidate.
      const axAt = performance.now();
      if (recipe.axNames && top.noName.length) {
        named = await axNamesBy(cdp, top.noName).catch(() => ({}));
      }
      axMs = Math.round(performance.now() - axAt);
    } finally {
      await cdp.send('DOM.disable').catch(() => {});
    }
    // Out-of-process frames: their own DevTools session, the same reader, laid in by their box.
    const others: { tree: DomTree; owner: string }[] = [];
    const frames: NestedFrame[] = [...top.frames];
    const addresses = [top.addresses];
    const undrawable = [...top.undrawable];
    let nodes = top.count;
    this.#frames = new Map([['', main]]);
    for (const frame of page.frames()) {
      if (frame === main || frame.isDetached()) continue;
      const fcdp = await outside(frame);
      if (!fcdp) continue; // Same process: already in the reply.
      try {
        const box = await (await frame.frameElement()).boundingBox();
        if (!box) continue;
        const owner = top.outOfProcess.find(
          (o) =>
            Math.abs(o.box.x - box.x) < 2 &&
            Math.abs(o.box.y - box.y) < 2 &&
            Math.abs(o.box.w - box.width) < 2,
        );
        if (!owner) continue;
        // Its prefix is made from its <iframe> element, in the top page's process.
        const prefix = framePrefix('', backendOf(owner.ref)!);
        const reply = await captureDomSnapshot(fcdp);
        const sub = readDomTree(reply, {
          maxHits: 500,
          closedRoots: recipe.closedRoots,
          viewport: { width: owner.inner.w, height: owner.inner.h },
          px: scale,
          focused: await focusedNode(fcdp, reply, recipe.closedRoots),
          prefix,
          offset: { x: owner.inner.x, y: owner.inner.y },
        });
        for (const ref of sub.refs) refs.add(ref);
        this.#frames.set(prefix, frame);
        nodes += sub.count;
        others.push({ tree: sub, owner: owner.ref });
        addresses.push(sub.addresses);
        undrawable.push(...sub.undrawable);
        frames.push(
          { prefix, ref: owner.ref, offset: { x: owner.inner.x, y: owner.inner.y }, scale: 1 },
          ...sub.frames,
        );
      } catch {
        // A frame that navigated or closed during capture is skipped.
      } finally {
        await fcdp.send('DOM.disable').catch(() => {});
      }
    }
    this.#refs = refs;
    this.#document = shown;
    if (recipe.picture) {
      const t = performance.now();
      screenshot = await shot(page, { scale: 'css', type: 'jpeg', quality: 70, timeout: 3000 })
        .then(pictureUrl)
        .catch(() => undefined);
      picMs = Math.round(performance.now() - t);
    }
    const readMs = performance.now() - t0;
    const capturedAt = new Date().toISOString();
    const treeAt = Date.now();
    const url = top.url || page.url();
    let file: SnapshotFile | undefined;
    /** The markup, written once: the top page's, its canvases' text and names, each frame of another process laid in. */
    const write = (): SnapshotFile => {
      const w0 = performance.now();
      const own = top.write();
      let html = withNames(
        own.html.replace(/\u0002([^\u0002]+)\u0002/g, (_m, ref: string) => canvasMarks.get(ref) ?? ''),
        named,
      );
      for (const { tree, owner } of others) {
        const marker = new RegExp(`(<iframe\\b[^>]*data-pb-frame="${owner}"[^>]*>)`);
        html = html.replace(
          marker,
          (m) => `${m}${frameMarkup(tree.write().html.replace(/\u0002[^\u0002]+\u0002/g, ''))}`,
        );
      }
      const ms = Math.round(readMs + performance.now() - w0);
      return {
        v: 1,
        kind: 'browser',
        viewport: top.viewport,
        html,
        ...(screenshot ? { screenshot } : {}),
        meta: { url, title: top.title, capturedAt },
        frame: { scroll: top.scroll, scale, treeAt },
        sources: [
          {
            name: 'domsnapshot',
            ms,
            nodes,
            note: `base: ${choice.why}${others.length ? `; ${others.length} out-of-process frame(s) read in their own session` : ''}`,
            ...(own.skippedHits ? { cut: 'maxNodes' as const, limit: recipe.hits } : {}),
          },
          ...(screenshot ? [{ name: 'pixels', ms: picMs, nodes: 0, note: `recipe ${recipe.name}` }] : []),
          ...(recipe.axNames && top.noName.length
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
    };
    return {
      drawn: { url, viewport: top.viewport, addresses: addresses.flat(), undrawable },
      sheets,
      elements: nodes,
      file: () => (file ??= write()),
    };
  }

  /** The in-page walker (src/driver/capture.ts): print emulation, and browsers without DevTools. */
  async #fromWalker(recipe: Recipe): Promise<SnapshotFile> {
    this.#refs = undefined;
    this.#document = undefined;
    const page = this.page;
    const main = page.mainFrame();
    this.#frames = new Map([['', main]]);
    const opts: CaptureOptions = {
      prefix: '',
      offsetX: 0,
      offsetY: 0,
      maxHits: recipe.hits,
      attributes: ATTRIBUTES,
    };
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
        // The frame's ref in its parent, and its border: its document starts inside the border.
        const [parentRef, left, top] = await fe.evaluate(
          (el, key) =>
            [
              (window as any)[Symbol.for(key)]?.byEl.get(el) as string | undefined,
              (el as Element).clientLeft,
              (el as Element).clientTop,
            ] as const,
          REFS,
        );
        if (!box || !parentRef) continue;
        const prefix = `f${k++}`;
        const sub = (await frame.evaluate(capturePage, {
          prefix,
          offsetX: box.x + left,
          offsetY: box.y + top,
          maxHits: 500,
          attributes: ATTRIBUTES,
        })) as CaptureResult;
        this.#frames.set(prefix, frame);
        nodes += sub.count;
        skipped += sub.skippedHits;
        frames.push({ prefix, ref: parentRef, offset: { x: box.x + left, y: box.y + top }, scale: 1 });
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
      screenshot = await shot(page, { scale: 'css', type: 'jpeg', quality: 70, timeout: 3000 })
        .then(pictureUrl)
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
   * (read before and after, from outside; a picture taken while the page scrolled is retaken once).
   */
  async picture(
    opts: { fullPage?: boolean; reach?: Reach } = {},
  ): Promise<{ png: Buffer; scroll: { x: number; y: number }; at: number }> {
    const cdp = await outside(this.page);
    const scrollNow = async () => {
      if (!cdp) return this.page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
      const m = (await cdp.send('Page.getLayoutMetrics')) as {
        cssVisualViewport: { pageX: number; pageY: number };
      };
      return { x: m.cssVisualViewport.pageX, y: m.cssVisualViewport.pageY };
    };
    for (let attempt = 0; ; attempt++) {
      const before = await scrollNow();
      const at = Date.now();
      const png = await shot(this.page, { fullPage: !!opts.fullPage, scale: 'css', reach: opts.reach });
      const after = await scrollNow();
      if ((before.x === after.x && before.y === after.y) || attempt > 0) return { png, scroll: after, at };
    }
  }

  async find(locator: string): Promise<number> {
    return this.page.locator(locator).count();
  }

  /** The live element for a ref from the latest snapshot. */
  async handle(ref: string): Promise<ElementHandle<Element>> {
    if (this.#refs) return this.#handleByBackend(ref, await this.#liveRefs());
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
   * The live element for a ref of a DOMSnapshot capture: DevTools resolves the backend id the ref is
   * made from, in the session of its process; the element is held in its own window's ref map (as
   * the walker holds them), and read back from whichever frame of that process has it. Only when an
   * action needs it.
   */
  async #handleByBackend(ref: string, refs: Set<string>): Promise<ElementHandle<Element>> {
    const id = backendOf(ref);
    if (!refs.size && this.#refs?.has(ref))
      throw new PbError('E_STALE_REF', `ref "${ref}" is from another document than the one the page shows`, {
        possibleCause:
          'the page may have gone to another page since the snapshot (a new snapshot gives current refs)',
      });
    if (id === undefined || !refs.has(ref))
      throw new PbError('E_STALE_REF', `unknown ref "${ref}"`, {
        possibleCause: 'the ref may be from an earlier snapshot (a new snapshot gives current refs)',
      });
    const main = this.page.mainFrame();
    const own = processOf(ref, this.#frames, main);
    const cdp = await kept(own === main ? this.page : own, 'acting by ref');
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
    }
    // The frames of its process: its own frame and the frames inside it.
    const inside = (f: Frame | null): boolean => !!f && (f === own || inside(f.parentFrame()));
    for (const frame of this.page.frames().filter(inside)) {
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
   * walker capture, or by its backend id through DevTools after a DOMSnapshot one (nothing written).
   */
  async refOf(handle: ElementHandle): Promise<string | undefined> {
    if (this.#refs)
      return refOf(this.page, handle, await this.#liveRefs(), this.#frames).catch(() => undefined);
    return handle
      .evaluate((e, key) => (window as any)[Symbol.for(key)]?.byEl.get(e) as string | undefined, REFS)
      .catch(() => undefined);
  }

  /**
   * The last DOMSnapshot capture's refs while the page still shows the document it read; none once
   * it shows another (read from outside, one call), so an old ref never names an element of the new
   * page.
   */
  async #liveRefs(): Promise<Set<string>> {
    const refs = this.#refs ?? new Set<string>();
    if (!refs.size || this.#document === undefined) return refs;
    const cdp = await outside(this.page);
    const now = cdp ? await documentOf(cdp) : undefined;
    return now === undefined || now === this.#document ? refs : new Set();
  }

  /**
   * The live element behind each ref of the last DOMSnapshot capture: the ref, which is made from it
   * (its backend node id, with the prefix that names its process), in the document the capture read
   * (`n35@<document>`), so an element of an earlier document is never taken for one of a later
   * document that reuses its number.
   */
  liveOf(): ((ref: string) => string | undefined) | undefined {
    const refs = this.#refs;
    const doc = this.#document;
    return refs ? (ref) => (refs.has(ref) ? (doc ? `${ref}@${doc}` : ref) : undefined) : undefined;
  }

  /**
   * Hand the last DOMSnapshot capture's refs to the page, for the Workbench's in-page tools (the
   * overlay, pointing, recording), as a walker capture leaves them. Only while one is open there.
   */
  async publishRefs(): Promise<number> {
    return this.#refs ? publishRefs(this.page, await this.#liveRefs(), this.#frames) : 0;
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
    const cdp = await kept(this.page, key);
    const base = { key, code: key, windowsVirtualKeyCode: 0x7c + n - 13, modifiers: mods };
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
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
    // The page's own text: PlayBlocks' panel, labels and chat never satisfy a wait (the same rule
    // steps use).
    await this.page
      .getByText(c.text)
      .and(this.page.locator(':not([data-pb-overlay], [data-pb-overlay] *)'))
      .first()
      .waitFor({ state: c.gone ? 'hidden' : 'visible', timeout: timeoutMs });
  }

  screenshot(opts: { fullPage?: boolean } = {}): Promise<Buffer> {
    // CSS pixels, so a picture lines up with snapshot boxes on any device pixel ratio.
    return shot(this.page, { fullPage: opts.fullPage, scale: 'css' });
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

/** Accessibility names for refs of a DOMSnapshot capture, asked by the backend id each is made from. */
async function axNamesBy(cdp: CDPSession, refs: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const ref of refs) {
    const ax = (await cdp
      .send('Accessibility.getPartialAXTree', { backendNodeId: backendOf(ref), fetchRelatives: false })
      .catch(() => ({}))) as {
      nodes?: { ignored?: boolean; name?: { value?: unknown } }[];
    };
    const name = ax.nodes?.find((n) => !n.ignored)?.name?.value;
    if (typeof name === 'string' && name.trim()) out[ref] = name.trim().slice(0, 200);
  }
  await cdp.send('Accessibility.disable').catch(() => {});
  return out;
}

/** Names Chromium's accessibility tree computes for these refs (Chromium only; others: none). */
async function axNames(
  page: import('@playwright/test').Page,
  refs: string[],
): Promise<Record<string, string>> {
  const cdp = await outside(page);
  const out: Record<string, string> = {};
  if (!cdp) return out;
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
  await cdp.send('Accessibility.disable').catch(() => {});
  return out;
}
