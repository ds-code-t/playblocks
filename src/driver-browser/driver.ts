// Playwright browser driver. Actions with human input use real mouse and keyboard input.
import type { CDPSession, ElementHandle, Frame, Locator, Page } from '@playwright/test';
import {
  type CaptureOptions,
  type CaptureResult,
  capturePage,
  DROPPED_ATTRIBUTE,
  WHOLE_ATTRIBUTE,
  imageBackdrops,
  type Driver,
  type Gesture,
  type WaitCondition,
} from '../driver/index.ts';
import { mayRun, PbError, type Reach } from '../registry/index.ts';
import { exposeClosedRoots } from './closed.ts';
import {
  backendOf,
  documentOf,
  framePrefix,
  iframeOf,
  ownerOf,
  processOf,
  publishRefs,
  refOf,
} from './refs.ts';
import { engineIn, withEngines, type WorldEngine } from './engines.ts';
import { handOver } from './held.ts';
import { type Image, decodePng } from '../select/index.ts';
import { type DrawnParts, drawnPartsOf } from './frame.ts';
import { outside, screenScale } from './session.ts';
import { shot } from './shot.ts';
import { giveGesture } from './gesture.ts';
import {
  averageColour,
  captureDomSnapshot,
  type DomTree,
  domRoot,
  fieldsTold,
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
  type HeldRead,
  holdRead,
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
  /** Whether anything stands in an open shadow root, and in a closed one; not told by the reader in the page. */
  shadow?: DomTree['shadow'];
  /** The snapshot; its markup is written the first time it is asked for. */
  file(): SnapshotFile;
}

/** The snapshot's base: which reader built the tree, and why. */
interface BaseChoice {
  base: 'domsnapshot' | 'walker';
  why: string;
}

const REFS = 'playblocks.refs';
/** The read of each page on its kept session under way: the next waits. */
const busy = new WeakMap<Page, Promise<void>>();
/** A read that never ends (a page holding a dialog open answers nothing) holds the next this long at most. */
const WAIT_MS = 10_000;

/**
 * Read a page on its kept session alone: a read switches the DOM agent on and off, so a second read
 * at the same time (the bell's while a step reads) would lose its nodes.
 */
async function alone<T>(page: Page, fn: () => Promise<T>): Promise<T> {
  const before = busy.get(page) ?? Promise.resolve();
  let done = () => {};
  const mine = new Promise<void>((r) => {
    done = r;
  });
  busy.set(
    page,
    before.then(() => mine),
  );
  let wait: NodeJS.Timeout | undefined;
  await Promise.race([before, new Promise((r) => (wait = setTimeout(r, WAIT_MS)))]);
  clearTimeout(wait);
  try {
    return await fn();
  } finally {
    done();
  }
}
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

/** How a snapshot's picture is taken: every pixel where the run keeps it as one of its pictures, else small. */
const pictureAs = (recipe: Recipe) =>
  recipe.picture === 'png' ? ({ type: 'png' } as const) : ({ type: 'jpeg', quality: 70 } as const);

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
        // One read of a page at a time: two on its kept session at once (a step's and the bell's)
        // undo each other's DOM agent, and the one that loses would fall back to the walker.
        try {
          return await alone(this.page, () => this.#fromDomSnapshot(recipe, choice, cdp, !!opts.canvasText));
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
    // Every question of the read sent together and answered in order (a browser on another
    // machine is asked in a few round trips): the document first, so a navigation during the
    // capture forgets its refs; the tree; the window in CSS pixels and the screen's pixels for one
    // of them; DevTools' DOM and the style sheets for the questions after it.
    const shownAsked = documentOf(cdp);
    const replied = captureDomSnapshot(cdp);
    const asked = Promise.all([shownAsked, replied, screenScale(cdp), styleSheetsOf(cdp).catch(() => [])]);
    const dom = domRoot(cdp);
    const elsewhere = Promise.all([
      topLayerOf(cdp, dom),
      focusedNode(cdp, replied, recipe.closedRoots, dom),
      fieldsTold(cdp, replied, recipe.closedRoots, dom),
    ]);
    const [shown, reply, px, sheetTexts] = await asked;
    try {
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
      const [topLayer, focused, fields] = await elsewhere;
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
          win ??= decodePng(await shot(page, { timeout: 3000, measured: true }));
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
        fields,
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
      void cdp.send('DOM.disable').catch(() => {});
    }
    // Out-of-process frames: their own DevTools session, the same reader, each laid in at its
    // <iframe>. All are asked at once.
    const others: { tree: DomTree; owner: string }[] = [];
    const frames: NestedFrame[] = [...top.frames];
    const addresses = [top.addresses];
    const undrawable = [...top.undrawable];
    const shadow = { ...top.shadow };
    let nodes = top.count;
    this.#frames = new Map([['', main]]);
    const read = async (frame: Frame) => {
      const fcdp = await outside(frame);
      if (!fcdp) return undefined; // Same process: already in the reply.
      try {
        const at = await ownerOf(frame);
        const owner =
          at.cdp === cdp ? top.outOfProcess.find((o) => backendOf(o.ref) === at.backend) : undefined;
        if (!owner) return undefined;
        const replied = captureDomSnapshot(fcdp);
        const froot = domRoot(fcdp);
        const [reply, focused, fields] = await Promise.all([
          replied,
          focusedNode(fcdp, replied, recipe.closedRoots, froot),
          fieldsTold(fcdp, replied, recipe.closedRoots, froot),
        ]);
        return { frame, owner, reply, focused, fields };
      } catch {
        // A frame that navigated or closed during capture is skipped.
        return undefined;
      } finally {
        void fcdp.send('DOM.disable').catch(() => {});
      }
    };
    const nested = page.frames().filter((f) => f !== main && !f.isDetached());
    for (const got of await Promise.all(nested.map(read))) {
      if (!got) continue;
      const { frame, owner, reply, focused, fields } = got;
      try {
        // Its prefix is made from its <iframe> element, in the top page's process.
        const prefix = framePrefix('', backendOf(owner.ref)!);
        const sub = readDomTree(reply, {
          maxHits: 500,
          closedRoots: recipe.closedRoots,
          viewport: { width: owner.inner.w, height: owner.inner.h },
          px: scale,
          focused,
          fields,
          prefix,
          offset: { x: owner.inner.x, y: owner.inner.y },
        });
        for (const ref of sub.refs) refs.add(ref);
        this.#frames.set(prefix, frame);
        nodes += sub.count;
        others.push({ tree: sub, owner: owner.ref });
        addresses.push(sub.addresses);
        undrawable.push(...sub.undrawable);
        shadow.open ||= sub.shadow.open;
        shadow.closed ||= sub.shadow.closed;
        frames.push(
          { prefix, ref: owner.ref, offset: { x: owner.inner.x, y: owner.inner.y }, scale: 1 },
          ...sub.frames,
        );
      } catch {
        // A reply that cannot be read leaves its frame out.
      }
    }
    this.#refs = refs;
    this.#document = shown;
    if (recipe.picture) {
      const t = performance.now();
      screenshot = await shot(page, { scale: 'css', ...pictureAs(recipe), timeout: 3000 })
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
      // What only the step's read holds, of every document read here.
      const held: HeldRead = { values: new Map(own.held.values), drawn: new Map(own.held.drawn) };
      let html = withNames(
        own.html.replace(/\u0002([^\u0002]+)\u0002/g, (_m, ref: string) => canvasMarks.get(ref) ?? ''),
        named,
      );
      for (const { tree, owner } of others) {
        const marker = new RegExp(`(<iframe\\b[^>]*data-pb-frame="${owner}"[^>]*>)`);
        html = html.replace(marker, (m) => {
          const sub = tree.write();
          for (const [ref, v] of sub.held.values) held.values.set(ref, v);
          for (const [ref, t] of sub.held.drawn) held.drawn.set(ref, t);
          return `${m}${frameMarkup(sub.html.replace(/\u0002[^\u0002]+\u0002/g, ''))}`;
        });
      }
      const ms = Math.round(readMs + performance.now() - w0);
      return holdRead(
        {
          v: 1,
          kind: 'browser',
          viewport: top.viewport,
          html,
          ...(screenshot ? { screenshot } : {}),
          meta: { url, title: top.title, capturedAt, ...(shown ? { document: shown } : {}) },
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
        },
        held,
      );
    };
    return {
      drawn: { url, viewport: top.viewport, addresses: addresses.flat(), undrawable },
      sheets,
      elements: nodes,
      shadow,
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
      screenshot = await shot(page, { scale: 'css', ...pictureAs(recipe), timeout: 3000 })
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
   * A picture of the page to measure beside a snapshot, never kept: in CSS pixels, so boxes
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
      const png = await shot(this.page, {
        fullPage: !!opts.fullPage,
        scale: 'css',
        reach: opts.reach,
        measured: true,
      });
      const after = await scrollNow();
      if ((before.x === after.x && before.y === after.y) || attempt > 0) return { png, scroll: after, at };
    }
  }

  async find(locator: string): Promise<number> {
    return this.page.locator(locator).count();
  }

  /** The live element for a ref from the latest snapshot. */
  async handle(ref: string): Promise<ElementHandle<Element>> {
    if (this.#refs) {
      const { frame, selector } = await this.#handed(ref);
      const el = await frame.$(selector);
      if (!el) throw gone(ref);
      return el as ElementHandle<Element>;
    }
    const m = /^(f\d+)?n\d+$/.exec(ref);
    const frame = this.#frames.get(m?.[1] ?? '');
    if (!m || !frame) throw unknownRef(ref);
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
    if (!el) throw gone(ref);
    return el as ElementHandle<Element>;
  }

  /**
   * Ask one of PlayBlocks' engines about the live element of a ref: how many elements it gives, and
   * the frame the element is in. In one question to the page after a DOMSnapshot capture.
   */
  async ask(ref: string, engine: WorldEngine, body: string): Promise<{ frame: Frame; count: number }> {
    if (this.#refs) {
      const { frame, selector, there } = await this.#given(ref);
      const asked = () =>
        withEngines(frame, [engine], () =>
          frame.locator(`${selector} >> ${engineIn(engine, frame)}=${body}`).count(),
        ).catch((e: Error) => {
          throw gone(ref, e.message.split('\n')[0]);
        });
      // The question goes out behind the element, not after the answer that it arrived: asked again
      // only where it came first.
      const [first, arrived] = await Promise.all([asked(), there]);
      if (!arrived) throw gone(ref);
      return { frame, count: first || (await asked()) };
    }
    const h = await this.handle(ref);
    try {
      const frame = await h.ownerFrame();
      if (!frame) return { frame: this.page.mainFrame(), count: 0 };
      const found = await withEngines(frame, [engine], () => h.$$(`${engineIn(engine, frame)}=${body}`));
      return { frame, count: found.length };
    } finally {
      await h.dispose().catch(() => {});
    }
  }

  /**
   * The live element of a ref of a DOMSnapshot capture, handed to Playwright from outside the page
   * (`held.ts`) by the backend id the ref is made from, in the session of its process. Only when an
   * action needs it.
   */
  async #handed(ref: string): Promise<{ frame: Frame; selector: string }> {
    const { there, ...at } = await this.#given(ref);
    if (!(await there)) throw gone(ref);
    return at;
  }

  /** The same, with the element perhaps still on its way (`handOver`). */
  async #given(ref: string): Promise<{ frame: Frame; selector: string; there: Promise<boolean> }> {
    const id = backendOf(ref);
    const own = processOf(ref, this.#frames, this.page.mainFrame());
    let why: string | undefined;
    // Asked for beside whether the page still shows the capture's document, which decides.
    const given =
      id !== undefined && this.#refs?.has(ref)
        ? handOver(this.page, own, id, iframeOf(ref, this.#frames)).then(
            (at) => {
              if (!at) return undefined;
              const there = at.there.catch((e: Error) => {
                throw gone(ref, e.message.split('\n')[0]);
              });
              // Who asked may have been refused meanwhile.
              there.catch(() => {});
              return { ...at, there };
            },
            (e: Error) => {
              why = e.message.split('\n')[0];
              return undefined;
            },
          )
        : undefined;
    const refs = await this.#liveRefs();
    if (!refs.size && this.#refs?.has(ref))
      throw new PbError('E_STALE_REF', `ref "${ref}" is from another document than the one the page shows`, {
        possibleCause:
          'the page may have gone to another page since the snapshot (a new snapshot gives current refs)',
      });
    if (id === undefined || !refs.has(ref)) throw unknownRef(ref);
    const at = await given;
    if (!at) throw gone(ref, why);
    return at;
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

  /**
   * The live element of a ref as input is given to it: a locator that holds it in Playwright's
   * isolated world (nothing of the gesture runs in the page's own), or its handle after a walker
   * capture, which only the page's world has.
   */
  async #at(ref: string): Promise<Locator | ElementHandle<Element>> {
    if (!this.#refs) return this.handle(ref);
    const { frame, selector } = await this.#handed(ref);
    return frame.locator(selector);
  }

  async act(ref: string, g: Gesture): Promise<void> {
    return giveGesture(this.page, ref === 'page' ? undefined : await this.#at(ref), g, this.timeout);
  }

  /** Drag an element onto another one, or by an offset in pixels, with the real mouse. */
  async drag(ref: string, to: { ref?: string; dx?: number; dy?: number }): Promise<void> {
    const centre = async (r: string) => {
      const el = await this.#at(r);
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
          const box = await (await this.#at(s.target)).boundingBox();
          if (!box) throw new PbError('E_STATE', `cannot scroll ${s.target}: not on screen`);
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        }
        await page.mouse.wheel(s.dx ?? 0, s.dy ?? 0);
        await page.waitForTimeout(60);
      } else if (s.action === 'expand' || s.action === 'open' || s.action === 'select') {
        await (await this.#at(s.target)).click({ timeout: this.timeout });
      } else if (s.action === 'hover') {
        await (await this.#at(s.target)).hover({ timeout: this.timeout });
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

  screenshot(opts: { fullPage?: boolean; measured?: boolean } = {}): Promise<Buffer> {
    // CSS pixels, so a picture lines up with snapshot boxes on any device pixel ratio.
    return shot(this.page, { ...opts, scale: 'css' });
  }

  async close(): Promise<void> {
    await this.page.close();
  }
}

const unknownRef = (ref: string) =>
  new PbError('E_STALE_REF', `unknown ref "${ref}"`, {
    possibleCause: 'the ref may be from an earlier snapshot (a new snapshot gives current refs)',
  });

/** A ref whose element is not in the page any more, with the reason given where there is one. */
const gone = (ref: string, why?: string) =>
  new PbError('E_STALE_REF', `element ${ref} is gone`, {
    possibleCause: `the page may have changed since the snapshot (a new snapshot gives current refs)${why ? `; the browser said: ${why}` : ''}`,
  });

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
