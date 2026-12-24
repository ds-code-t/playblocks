// Playwright browser driver. Actions with human input use real mouse and keyboard input.
import type { CDPSession, ElementHandle, Frame, Locator, Page } from '@playwright/test';
import type { DragTo, Driver, Gesture, MayWait, WaitCondition } from '../driver/index.ts';
import { keptShort, mayRun, PbError, type Reach } from '../registry/index.ts';
import { exposeClosedRoots } from './closed.ts';
import { backendOf, documentOf, framePrefix, iframeOf, ownerOf, processOf, publishRefs } from './refs.ts';
import { engineIn, withEngines, type WorldEngine } from './engines.ts';
import { dragIt } from './dragged.ts';
import { handOver } from './held.ts';
import { type Image, decodePng } from '../select/index.ts';
import type { DrawnParts } from './frame.ts';
import { kept, outside, screenScale } from './session.ts';
import { type PictureBox, shot } from './shot.ts';
import { boxesRead, type ReadReply } from './showing.ts';
import { giveGesture, orCalledOff } from './gesture.ts';
import { turnWheel } from './wheel.ts';
import type { OutsideNode } from './dateparts.ts';
import {
  averageColour,
  type CanvasNotes,
  asPages,
  captureDomSnapshot,
  type DomTree,
  type DsReply,
  domRoot,
  fieldRoots,
  fieldsTold,
  framesTold,
  givenTold,
  componentsTold,
  focusedNode,
  documentSheets,
  frameMarkup,
  hoverRulesOfSheets,
  styleSheetsOf,
  imageColourOf,
  imagesBehindText,
  type Met,
  lettersApart,
  promptSeen,
  readDomTree,
  type SheetText,
  type Sought,
  STYLES,
  topLayerOf,
  unpromptedFields,
} from './domsnap.ts';
import { type InPageReply, metInPage, readInPage } from './inpage.ts';
import {
  type HeldRead,
  holdRead,
  type NestedFrame,
  type Recipe,
  RECIPES,
  type RevealAction,
  type SnapshotFile,
  sourceLevel,
  withApart,
} from '../snapshot/index.ts';

/** A page read now, its snapshot written when wanted (`BrowserDriver.read`). */
interface PageRead {
  /** What a frame's drawing needs of the page, read with it. */
  drawn: DrawnParts;
  /** The style sheets the page applies, as text, in order. */
  sheets: string[];
  /** How many elements it holds (what holding it unwritten costs). */
  elements: number;
  /** Whether anything stands in an open shadow root, and a node in each closed one, by DevTools' number for it in its process. */
  shadow: { open: boolean; closed: { backend: number; frame?: Frame }[] };
  /** The snapshot; its markup is written the first time it is asked for. */
  file(): SnapshotFile;
  /** Where the page showed what is sought as it was read, in its window (`boxesRead`). */
  shows(sought: Sought): PictureBox[];
}

/** The snapshot's base: which reader built the tree, and why. */
interface BaseChoice {
  base: 'domsnapshot' | 'walker';
  why: string;
}

/**
 * What a page tells beside its tree, asked of the process that draws it, all at once: its style sheets, and what
 * its reader wants to know that the reply does not say. The tab's page and a frame of another site are asked alike.
 */
function besideTree(cdp: CDPSession, reply: Promise<DsReply>, closedRoots: boolean) {
  const sheets = styleSheetsOf(cdp).catch((): SheetText[] => []);
  const root = domRoot(cdp);
  const scopes = fieldRoots(cdp, reply, closedRoots, root);
  const told = Promise.all([
    focusedNode(cdp, reply, closedRoots, root),
    fieldsTold(cdp, reply, closedRoots, root, scopes),
    reply.then((r) => framesTold(cdp, r)),
    reply.then((r) => givenTold(cdp, r)),
    reply.then((r) => componentsTold(cdp, r, root)),
    sheets,
  ]).then(async ([focused, fields, framed, given, components, texts]) => {
    const [letters, lines, unprompted] = await Promise.all([
      lettersApart(cdp, root, scopes, texts, 'placeholder').catch(() => undefined),
      lettersApart(cdp, root, scopes, texts, 'first-line').catch(() => undefined),
      unpromptedFields(cdp, root, scopes, texts).catch(() => undefined),
    ]);
    const hoverRules = hoverRulesOfSheets(texts);
    const all = { ...fields, ...components, letters, lines, unprompted };
    return { focused, fields: all, framed, given, hoverRules };
  });
  // Whoever waits for the reply hears that the page closed, and waits for nothing else then.
  scopes.catch(() => undefined);
  told.catch(() => undefined);
  return { root, sheets, told };
}

/** A document of a page, read: its tree, the <iframe> it is laid in, and what the page said its hit tests meet. */
interface Laid extends ReadReply {
  tree: DomTree;
  /** Of a frame in another process: that frame, and the ref of its element. */
  frame?: Frame;
  owner?: string;
  met?: Met[];
}

/** What a read gathered, whichever reader gave it: all the one writer needs. */
interface Gathered {
  top: Laid;
  /** The documents that are not in the top one's reply, each after the one that holds it. */
  others: Laid[];
  frames: NestedFrame[];
  /** The style sheets the top document applies, as text, in order. */
  sheets: string[];
  /** The names Chrome gives controls the markup names nothing, by ref, and the time that took. */
  named: Record<string, string>;
  axMs: number;
  /** What was drawn on each canvas, as markup, by its ref. */
  canvasMarks: Map<string, string>;
  scale: number;
  /** The document read, where DevTools names it. */
  document?: string;
  source: 'domsnapshot' | 'dom';
  note: string;
  /** When the read began. */
  since: number;
}

const windowBox = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }): PictureBox => ({
  x,
  y,
  width: w,
  height: h,
});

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
/** A picture as a data URL, by what its bytes are (a picture that was resized is a PNG). */
const pictureUrl = (b: Buffer): string =>
  `data:image/${b[0] === 0x89 ? 'png' : 'jpeg'};base64,${b.toString('base64')}`;

/** How a snapshot's picture is taken: every pixel where the run keeps it as one of its pictures, else small. */
const pictureAs = (recipe: Recipe) =>
  recipe.picture === 'png' ? ({ type: 'png' } as const) : ({ type: 'jpeg', quality: 70 } as const);

const closedTab = () =>
  new PbError('E_STATE', 'the tab is closed', {
    possibleCause:
      'this may be because the page closed itself, or the test closed it, before this step was done with it',
  });

export class BrowserDriver implements Driver {
  readonly kind = 'browser' as const;
  readonly page: Page;
  /**
   * The frame of each prefix: after a read in the page, every frame it read; after a DOMSnapshot
   * one, the top page ('') and each out-of-process frame (`refs.ts`, `processOf`).
   */
  #frames = new Map<string, Frame>();
  /** The refs of the last capture, when it was built from DOMSnapshot (each names its live element). */
  #refs?: Set<string>;
  /** The locators that elements are given their input through, by their refs. */
  readonly #through = new Map<string, { at: Locator; timeout: number }>();
  /**
   * The main frame's document the last DOMSnapshot capture read. Once the page shows another, the
   * capture's refs are forgotten: the renderer may number its elements again from the start.
   */
  #document?: string;
  /** How the last snapshot was built. */
  lastBase?: BaseChoice;
  /** The shadow roots of the page the last snapshot is of. */
  lastShadow?: PageRead['shadow'];
  /** The style sheets the last capture's page applies, as text, in order (for a frame's drawing). */
  lastSheets: string[] = [];
  timeout: number;

  constructor(page: Page, opts: { timeout?: number } = {}) {
    this.page = page;
    this.timeout = opts.timeout ?? 10_000;
  }

  /**
   * The page's composite. DevTools' DOMSnapshot builds it from outside the page, whatever the page's
   * size. The reader in the page (inpage.ts) gives the same reply in a browser without DevTools
   * (Firefox, WebKit), when DOMSnapshot fails, and where the recipe pins it; `lastBase` says which
   * and why. The reader in the page needs the level page: with `reach`, the level in
   * force where the capture is asked for, a capture below it is refused by the one rule, never
   * taken in the page quietly. `canvasText` reads the notes of text drawn on each canvas (the
   * setting canvasText); without it nothing is asked of the page about canvases.
   */
  async snapshot(
    recipe: Recipe = RECIPES.step,
    opts: { reach?: Reach; canvasText?: boolean } = {},
  ): Promise<SnapshotFile> {
    const read = await this.read(recipe, opts);
    this.lastShadow = read.shadow;
    return read.file();
  }

  /**
   * The page now, read as `snapshot` reads it, with its markup left to be written when the snapshot
   * is wanted (`file()`, once): read from outside, the step reads DevTools' reply and what only the
   * live page can say (the names Chrome gives unnamed controls, the text on canvases, the frames of
   * other processes, the window's picture) and what a frame's drawing needs; writing the markup, its
   * hit tests, colours and hover marks waits.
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
          if (/has been closed|Target closed/.test(why)) throw closedTab();
        }
      }
    }
    if (this.page.isClosed()) throw closedTab();
    this.lastBase = { base: 'walker', why };
    if (opts.reach) mayRun(`reading this page in the page (${why})`, sourceLevel('dom'), opts.reach);
    return this.#fromPage(recipe, why, !!opts.canvasText);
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
    const since = performance.now();
    let top: DomTree;
    const refs = new Set<string>();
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
    const scaled = screenScale(cdp);
    const beside = besideTree(cdp, replied, recipe.closedRoots);
    const onTop = topLayerOf(cdp, beside.root);
    // A page that closes meanwhile fails the read here, once: nobody waits for the rest then.
    onTop.catch(() => undefined);
    const [shown, reply, px, sheetTexts] = await Promise.all([shownAsked, replied, scaled, beside.sheets]);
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
      const [topLayer, told] = await Promise.all([onTop, beside.told]);
      sheets = documentSheets(reply, sheetTexts);
      this.lastSheets = sheets;
      const imageBg = await this.#behindText(reply);
      top = readDomTree(reply, {
        maxHits: recipe.hits,
        closedRoots: recipe.closedRoots,
        viewport: vp,
        px,
        topLayer,
        ...told,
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
          })) as { result: { value?: CanvasNotes } };
          const v = got.result.value;
          if (v?.notes.length) canvasMarks.set(c.ref, canvasMark(c, v));
        } catch {
          // A canvas that went away.
        }
      }
      // Controls the markup gives no name: Chromium's accessibility tree, per candidate.
      const axAt = performance.now();
      if (recipe.axNames && top.noName.length) {
        named = await axNames(cdp, top.noName, async (ref) => ({ backendNodeId: backendOf(ref) })).catch(
          () => ({}),
        );
      }
      axMs = Math.round(performance.now() - axAt);
    } finally {
      void cdp.send('DOM.disable').catch(() => {});
    }
    // Out-of-process frames: their own DevTools session, the same reader, each laid in at its
    // <iframe>, which stands in the tree of the process around it: read from the outside in, those
    // of one process at once.
    const others: Laid[] = [];
    const frames: NestedFrame[] = [...top.frames];
    this.#frames = new Map([['', main]]);
    const apart = await Promise.all(
      page
        .frames()
        .filter((f) => f !== main && !f.isDetached())
        .map(async (frame) => {
          const own = await outside(frame);
          // Same process: already in the reply of the process around it.
          const at = own && (await ownerOf(frame).catch(() => undefined));
          return own && at ? { frame, own, at } : undefined;
        }),
    );
    /** A frame read with every frame in it. */
    interface Read {
      frame: Frame;
      prefix: string;
      owner: DomTree['outOfProcess'][number];
      tree: DomTree;
      reply: DsReply;
      inner: Read[];
    }
    const readIn = async (around: CDPSession, process: string, tree: DomTree): Promise<Read[]> => {
      const read = await Promise.all(
        apart.map(async (f) => {
          const owner =
            f?.at.cdp === around
              ? tree.outOfProcess.find((o) => backendOf(o.ref) === f.at.backend)
              : undefined;
          if (!f || !owner) return undefined;
          const { frame, own } = f;
          const prefix = framePrefix(process, f.at.backend);
          try {
            const replied = captureDomSnapshot(own);
            const { told: beside } = besideTree(own, replied, recipe.closedRoots);
            const [reply, told] = await Promise.all([replied, beside]);
            const sub = readDomTree(reply, {
              maxHits: 500,
              closedRoots: recipe.closedRoots,
              viewport: { width: owner.inner.w, height: owner.inner.h },
              px: scale,
              ...told,
              prefix,
              offset: { x: owner.inner.x, y: owner.inner.y },
            });
            return { frame, prefix, owner, tree: sub, reply, inner: await readIn(own, prefix, sub) };
          } catch {
            // A frame that navigated or closed during capture is skipped, and so is one whose reply cannot be read.
            return undefined;
          } finally {
            void own.send('DOM.disable').catch(() => {});
          }
        }),
      );
      return read.filter((r) => r !== undefined);
    };
    const layIn = (read: Read[]): void => {
      for (const { frame, prefix, owner, tree, reply, inner } of read) {
        for (const ref of tree.refs) refs.add(ref);
        this.#frames.set(prefix, frame);
        others.push({ tree, frame, owner: owner.ref, reply, px: scale, within: windowBox(owner.box) });
        frames.push(
          { prefix, ref: owner.ref, offset: { x: owner.inner.x, y: owner.inner.y }, scale: 1 },
          ...tree.frames,
        );
        layIn(inner);
      }
    };
    layIn(await readIn(cdp, '', top));
    this.#refs = refs;
    this.#through.clear();
    this.#document = shown;
    return this.#gathered(recipe, {
      top: { tree: top, reply, px: scale },
      others,
      frames,
      sheets,
      named,
      axMs,
      canvasMarks,
      scale,
      ...(shown ? { document: shown } : {}),
      source: 'domsnapshot',
      note: `base: ${choice.why}${others.length ? `; ${others.length} out-of-process frame(s) read in their own session` : ''}`,
      since,
    });
  }

  /**
   * The page read in the page (inpage.ts), frame by frame, in DevTools' own shape: a browser without
   * DevTools, and a DOMSnapshot that failed. Its hit tests are asked of the page once its tree says
   * at which points.
   */
  async #fromPage(recipe: Recipe, why: string, canvasText: boolean): Promise<PageRead> {
    this.#refs = undefined;
    this.#through.clear();
    this.#document = undefined;
    const page = this.page;
    const main = page.mainFrame();
    const since = performance.now();
    this.#frames = new Map([['', main]]);
    const { closedRoots } = recipe;
    // Closed shadow roots and what sits in them, through DevTools where there are any.
    if (closedRoots) await exposeClosedRoots(page).catch(() => 0);
    const canvasMarks = new Map<string, string>();
    const read = async (frame: Frame, prefix: string, maxHits: number, offset?: { x: number; y: number }) => {
      const got: InPageReply = JSON.parse(
        await frame.evaluate(readInPage, { prefix, styles: [...STYLES], canvasText, closedRoots }),
      );
      const tree = readDomTree(asPages(got.reply), {
        maxHits,
        closedRoots,
        viewport: got.viewport,
        px: 1,
        topLayer: new Set(got.topLayer),
        focused: got.focused,
        fields: {
          invalid: new Set(got.invalid),
          partly: new Set(got.partly),
          waiting: new Set(got.waiting),
          formed: new Set(got.formed),
          words: new Map(),
          unprompted: new Set(got.prompts.flatMap(([i, says]) => (promptSeen(says) ? [] : [i]))),
          letters: new Map(got.letters),
          lines: new Map(got.lines),
        },
        framed: new Map(got.framed),
        given: new Map(got.given),
        hoverRules: hoverRulesOfSheets(got.sheets),
        ...(frame === main ? { imageBg: await this.#behindText(got.reply, 'css') } : {}),
        prefix,
        ...(offset ? { offset } : {}),
      });
      const points = tree.points();
      const met = points.length ? await frame.evaluate(metInPage, { points, closedRoots }) : [];
      const notes = new Map(got.canvases);
      for (const c of tree.canvases) {
        const n = notes.get(c.ref);
        if (n?.notes.length) canvasMarks.set(c.ref, canvasMark(c, n));
      }
      return { got, tree, met };
    };
    const { got, ...top } = await read(main, '', recipe.hits);
    this.lastSheets = documentSheets(got.reply, got.sheets);
    // Controls the markup gives no name (icon buttons): Chromium's accessibility tree names them.
    const axAt = performance.now();
    const cdp = recipe.axNames && top.tree.noName.length ? await outside(page) : undefined;
    const held = async (ref: string) => {
      const { result } = await cdp!.send('Runtime.evaluate', {
        expression: `window[Symbol.for(${JSON.stringify(REFS)})]?.byRef.get(${JSON.stringify(ref)})`,
      });
      return { objectId: result.objectId };
    };
    const named = cdp ? await axNames(cdp, top.tree.noName, held).catch(() => ({})) : {};
    const axMs = Math.round(performance.now() - axAt);
    const others: Laid[] = [];
    const frames: NestedFrame[] = [];
    /** The frames each document read so far holds, by the ref of the <iframe>. */
    const places = new Map(top.tree.outOfProcess.map((o) => [o.ref, o]));
    for (const frame of page.frames()) {
      if (frame === main || frame.isDetached()) continue;
      try {
        const ref = await (await frame.frameElement()).evaluate(
          (el, key) => (window as any)[Symbol.for(key)]?.byEl.get(el) as string | undefined,
          REFS,
        );
        const owner = ref === undefined ? undefined : places.get(ref);
        if (!owner) continue;
        const prefix = framePrefix(owner.ref.replace(/n\d+$/, ''), backendOf(owner.ref)!);
        const offset = { x: owner.inner.x, y: owner.inner.y };
        const { got, ...sub } = await read(frame, prefix, 500, offset);
        this.#frames.set(prefix, frame);
        others.push({ ...sub, owner: owner.ref, reply: got.reply, px: 1, within: windowBox(owner.box) });
        frames.push({ prefix, ref: owner.ref, offset, scale: 1 });
        for (const o of sub.tree.outOfProcess) places.set(o.ref, o);
      } catch {
        // A frame that navigated or closed during capture is skipped.
      }
    }
    return this.#gathered(recipe, {
      top: { ...top, reply: got.reply, px: 1 },
      others,
      frames,
      sheets: this.lastSheets,
      named,
      axMs,
      canvasMarks,
      scale: got.scale,
      source: 'dom',
      note: `base: walker, ${why}`,
      since,
    });
  }

  /**
   * Background images behind text, by the number of the element they are behind: the average colour
   * of what is painted there, from one picture of the window, within a short budget. Off screen: not
   * known. `css`: the reply's boxes are in CSS pixels, not in the screen's.
   */
  async #behindText(reply: DsReply, css?: 'css'): Promise<Map<number, string>> {
    const out = new Map<number, string>();
    const at = performance.now();
    let win: Image | undefined;
    for (const im of imagesBehindText(reply)) {
      if (performance.now() - at > 300) break;
      const b = im.box;
      try {
        // The picture and the reply's boxes are in the same pixels.
        win ??= decodePng(
          await shot(this.page, { timeout: 3000, measured: true, ...(css ? { scale: css } : {}) }),
        );
        if (b.w < 1 || b.h < 1 || b.x + b.w <= 0 || b.y + b.h <= 0 || b.x >= win.width || b.y >= win.height) {
          const known = imageColourOf(im.css);
          if (known) out.set(im.backend, known);
          continue;
        }
        const avg = averageColour(win, b);
        if (avg) out.set(im.backend, avg);
      } catch {
        // Not readable: the colour under the image stands.
      }
    }
    return out;
  }

  /** A read as its caller gets it: the picture taken now, where the recipe wants one, the markup written when wanted. */
  async #gathered(recipe: Recipe, g: Gathered): Promise<PageRead> {
    const top = g.top.tree;
    const trees = [top, ...g.others.map((o) => o.tree)];
    const nodes = trees.reduce((n, t) => n + t.count, 0);
    let screenshot: string | undefined;
    let picMs = 0;
    if (recipe.picture) {
      const t = performance.now();
      screenshot = await shot(this.page, { scale: 'css', ...pictureAs(recipe), timeout: 3000 })
        .then(pictureUrl)
        .catch(() => undefined);
      picMs = Math.round(performance.now() - t);
    }
    const readMs = performance.now() - g.since;
    const capturedAt = new Date().toISOString();
    const treeAt = Date.now();
    const url = top.url || this.page.url();
    let file: SnapshotFile | undefined;
    /** The markup, written once: the top page's, its canvases' text and names, each other document laid in. */
    const write = (): SnapshotFile => {
      const w0 = performance.now();
      // What only the step's read holds, of every document read here.
      const less: NonNullable<HeldRead['less']>[] = [];
      const held: HeldRead = {
        values: new Map(),
        drawn: new Map(),
        attributes: new Map(),
        less: (away, shown) => less.flatMap((of) => [...of(away, shown)]),
      };
      let skipped = 0;
      const markupOf = (l: Laid): string => {
        const own = l.tree.write(l.met);
        for (const [ref, v] of own.held.values) held.values.set(ref, v);
        for (const [ref, t] of own.held.drawn) held.drawn.set(ref, t);
        for (const [ref, a] of own.held.attributes ?? []) held.attributes!.set(ref, a);
        if (own.held.less) less.push(own.held.less);
        skipped += own.skippedHits;
        return withApart(own.html, (ref) => g.canvasMarks.get(ref) ?? '');
      };
      let html = withNames(markupOf(g.top), g.named);
      for (const o of g.others) {
        const marker = new RegExp(`(<(?:i?frame|object|embed)\\b[^>]*data-pb-frame="${o.owner}"[^>]*>)`);
        html = html.replace(marker, (m) => `${m}${frameMarkup(markupOf(o))}`);
      }
      const ms = Math.round(readMs + performance.now() - w0);
      return holdRead(
        {
          v: 1,
          kind: 'browser',
          viewport: top.viewport,
          html,
          ...(screenshot ? { screenshot } : {}),
          meta: { url, title: top.title, capturedAt, ...(g.document ? { document: g.document } : {}) },
          frame: { scroll: top.scroll, scale: g.scale, treeAt },
          sources: [
            {
              name: g.source,
              ms,
              nodes,
              note: `${g.note}${skipped ? `; ${skipped} elements in view without a hit test` : ''}`,
              ...(skipped ? { cut: 'maxNodes' as const, limit: recipe.hits } : {}),
            },
            ...(screenshot ? [{ name: 'pixels', ms: picMs, nodes: 0, note: `recipe ${recipe.name}` }] : []),
            ...(recipe.axNames && top.noName.length
              ? [
                  {
                    name: 'ax-browser',
                    ms: g.axMs,
                    nodes: Object.keys(g.named).length,
                    note: `${top.noName.length} unnamed controls asked`,
                  },
                ]
              : []),
          ],
          ...(g.frames.length ? { frames: g.frames } : {}),
        },
        held,
      );
    };
    return {
      drawn: {
        url,
        viewport: top.viewport,
        addresses: trees.flatMap((t) => t.addresses),
        undrawable: trees.flatMap((t) => t.undrawable),
      },
      sheets: g.sheets,
      elements: nodes,
      shadow: {
        open: trees.some((t) => t.shadow.open),
        closed: [g.top, ...g.others].flatMap(({ tree, frame }) =>
          tree.shadow.closed.map((backend) => ({ backend, ...(frame ? { frame } : {}) })),
        ),
      },
      file: () => (file ??= write()),
      shows: (sought) => boxesRead([g.top, ...g.others], sought),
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
    const m = /^((?:f\d+)*)n\d+$/.exec(ref);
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
   * overlay, pointing, recording), as a read in the page leaves them. Only while one is open there.
   */
  async publishRefs(): Promise<number> {
    return this.#refs ? publishRefs(this.page, await this.#liveRefs(), this.#frames) : 0;
  }

  /**
   * Until the next capture, a ref's element is given its input through this locator, which follows the
   * element when the page draws it again, and waits this long (ms) for it to be ready.
   */
  actThrough(ref: string, at: Locator, timeout?: number): void {
    // No time given is the driver's own, never none at all.
    this.#through.set(ref, { at, timeout: timeout || this.timeout });
  }

  /**
   * The live element of a ref as input is given to it: a locator that holds it in Playwright's
   * isolated world (nothing of the gesture runs in the page's own), or its handle after a read in the
   * page, which only the page's world has.
   */
  async #at(ref: string): Promise<Locator | ElementHandle<Element>> {
    const through = this.#through.get(ref);
    if (through) return through.at;
    if (!this.#refs) return this.handle(ref);
    const { frame, selector } = await this.#handed(ref);
    return frame.locator(selector);
  }

  async act(ref: string, g: Gesture, waits?: MayWait): Promise<void> {
    const at = ref === 'page' ? undefined : await this.#at(ref);
    const timeout = this.#through.get(ref)?.timeout ?? this.timeout;
    return giveGesture(this.page, at, g, timeout, () => this.outsideNode(ref), waits);
  }

  /**
   * DevTools' number of a ref's element in the page's own process, its frames of the same process included;
   * undefined for one in a frame of another, which has numbers of its own.
   */
  numberOnPage(ref: string): number | undefined {
    const main = this.page.mainFrame();
    return this.#refs && processOf(ref, this.#frames, main) === main ? backendOf(ref) : undefined;
  }

  /** The element of a ref as DevTools knows it; undefined after a read in the page, whose refs only the page has. */
  async outsideNode(ref: string): Promise<OutsideNode | undefined> {
    const backendNodeId = this.#refs ? backendOf(ref) : undefined;
    if (backendNodeId === undefined) return undefined;
    const frame = processOf(ref, this.#frames, this.page.mainFrame());
    const cdp = await kept(frame, 'reading the parts of a field', 'parts');
    return { frame, cdp, backendNodeId };
  }

  /**
   * Drag an element onto another one, or by an offset in pixels, with the real mouse. What is dragged has to take a
   * press where it stands; where it goes may lie under what is in the hand.
   */
  async drag(ref: string, to: DragTo, waits?: MayWait): Promise<void> {
    const timeout = this.#through.get(ref)?.timeout ?? this.timeout;
    /** The spot of an element, or its middle; `taken`: the mouse goes there, once a press gets to it. */
    const spotOf = async (r: string, spot: DragTo['on'], taken?: true) => {
      const el = (await this.#at(r)) as Locator;
      // One the page draws anew between the two is asked again.
      for (const end = Date.now() + timeout; ; await this.page.waitForTimeout(40)) {
        const was = await el.boundingBox({ timeout });
        const position = was ? (spot ?? { x: was.width / 2, y: was.height / 2 }) : undefined;
        // It is brought in where that very place is out of sight, and no further.
        if (taken) await orCalledOff(waits, (o) => el.hover({ timeout, position, ...o }));
        else await el.hover({ timeout, position, force: true, trial: true }).catch(() => {});
        const b = was && (await el.boundingBox({ timeout }));
        if (b) return [b.x + position!.x, b.y + position!.y] as const;
        if (Date.now() >= end) throw new PbError('E_STATE', `element ${r} is not on screen`);
      }
    };
    const m = this.page.mouse;
    /** Where it was taken hold of. */
    let [x, y] = [0, 0];
    await dragIt(
      this.page,
      await this.#at(ref),
      {
        // Where it goes is brought in sight first: nothing stands between the mouse on what is dragged and its press.
        reach: async () => {
          if (to.ref) await spotOf(to.ref, to.on);
          [x, y] = await spotOf(ref, to.from, true);
        },
        carry: async () => {
          const [endX, endY] = to.ref ? await spotOf(to.ref, to.on) : [x + (to.dx ?? 0), y + (to.dy ?? 0)];
          await m.move(endX, endY, { steps: 12 });
        },
        on: to.from,
      },
      timeout,
    );
  }

  async reveal(steps: RevealAction[]): Promise<void> {
    const page = this.page;
    for (const s of steps) {
      if (s.action === 'scroll') {
        const over = s.target === 'page' ? undefined : await this.#at(s.target);
        if (!over) {
          // Wheel over the page edge so a scroll container under the cursor does not take it.
          await page.mouse.move(2, 2);
        } else {
          const box = await over.boundingBox();
          if (!box) throw new PbError('E_STATE', `cannot scroll ${s.target}: not on screen`);
          // The middle of what shows of it: one larger than the window has its own out of it.
          const { width, height } = page.viewportSize() ?? { width: Infinity, height: Infinity };
          const middle = (from: number, size: number, end: number) =>
            (Math.max(0, from) + Math.min(end, from + size)) / 2;
          await page.mouse.move(middle(box.x, box.width, width), middle(box.y, box.height, height));
        }
        await turnWheel(page, s.dx ?? 0, s.dy ?? 0, s.own ? over : undefined);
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

/** The text drawn on a canvas, as markup: each piece an element of its own, where it is on the page. */
function canvasMark(c: DomTree['canvases'][number], v: CanvasNotes): string {
  const sx = v.w ? c.box.w / v.w : 1;
  const sy = v.h ? c.box.h / v.h : 1;
  return v.notes
    .map(
      (t, i) =>
        `<pb-canvas-text data-pb-id="${c.ref}c${i}" data-pb-canvas="${c.ref}" data-pb-box="${r1(c.box.x + t.x * sx)},${r1(c.box.y + t.y * sy)},${r1(t.w * sx)},${r1(t.h * sy)}">${escText(t.text)}</pb-canvas-text>`,
    )
    .join('');
}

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

/**
 * The names Chromium's accessibility tree gives these refs, one candidate at a time; `node` says which
 * element of the page each one is.
 */
async function axNames(
  cdp: CDPSession,
  refs: string[],
  node: (ref: string) => Promise<{ backendNodeId?: number; objectId?: string }>,
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const ref of refs) {
    const at = await node(ref);
    const ax = (await cdp
      .send('Accessibility.getPartialAXTree', { ...at, fetchRelatives: false })
      .catch(() => ({}))) as {
      nodes?: { ignored?: boolean; name?: { value?: unknown } }[];
    };
    const name = ax.nodes?.find((n) => !n.ignored)?.name?.value;
    if (typeof name === 'string' && name.trim()) out[ref] = keptShort(name.trim(), 200);
    if (at.objectId) void cdp.send('Runtime.releaseObject', { objectId: at.objectId }).catch(() => {});
  }
  await cdp.send('Accessibility.disable').catch(() => {});
  return out;
}
