// The complete offline copy: a copy of a live page built only from outside,
// through DevTools, so the page cannot see it being made. It holds every frame (cross-origin ones
// through their own DevTools session), every shadow root (closed ones too, written as open
// declarative shadow DOM), the test's state (typed values, ticks, choices, scroll positions as
// marks) and canvases as pictures; scripts are left out. A time budget and a cut for huge
// containers keep it bounded; what was cut is marked in the copy and counted in the result.
// Chromium only; elsewhere the result says why there is no copy.
import type { Browser, CDPSession, Page } from '@playwright/test';
import { isSecretField, isSecretFieldBy, type SecretFieldDef } from '../driver/index.ts';
import { shot } from './shot.ts';

interface CopyOptions {
  /** Stop expanding the tree after this many ms; the rest is marked as cut (default 3000). */
  budgetMs?: number;
  /** A container with more children than this is copied as plain markup, not walked (default 500). */
  cut?: number;
  /**
   * Which fields' values are hidden as secret-looking: definitions, or false for
   * none. Unset: PlayBlocks' built-in rule (agents and the Workbench). A test's failure files pass
   * the definitions of the profiles in force when the setting hideSecrets is on.
   */
  secretFields?: SecretFieldDef[] | false;
}

interface CopyResult {
  html?: string;
  ms: number;
  frames: number;
  shadows: number;
  canvases: number;
  /** Containers copied as plain markup or left out by the budget. */
  cuts: number;
  /** Why there is no copy, or what is incomplete. */
  note?: string;
  /** The browser that drew the page. */
  browser?: { engine: string; version: string; viewport?: { width: number; height: number } };
}

/** What a copy says about the browser that drew it (its html element), if anything. */
export function copyBrowser(html: string): {
  engine?: string;
  version?: string;
  viewport?: { width: number; height: number };
} {
  const tag = /<html[^>]*>/i.exec(html)?.[0] ?? '';
  const at = (n: string) => new RegExp(`${n}="([^"]*)"`).exec(tag)?.[1];
  const vp = /^(\d+)x(\d+)$/.exec(at('data-pb-viewport') ?? '');
  return {
    engine: at('data-pb-engine'),
    version: at('data-pb-version'),
    ...(vp ? { viewport: { width: Number(vp[1]), height: Number(vp[2]) } } : {}),
  };
}

/**
 * Open a complete copy in a page of the same engine: the engine that drew it when it is
 * available, else the closest one, with the difference said. The copy has no scripts; its viewport
 * is the one it was drawn at unless another is asked for.
 */
export async function openCopy(
  html: string,
  opts: {
    viewport?: { width: number; height: number };
    launch?: (engine: string) => Promise<Browser>;
    /** A browser already open (of the engine that drew the copy): only a page is opened in it. */
    browser?: Browser;
  } = {},
): Promise<{ page: Page; browser: Browser; engine: string; note?: string; close: () => Promise<void> }> {
  const was = copyBrowser(html);
  if (opts.browser) {
    const b = opts.browser;
    const ctx = await b.newContext({
      viewport: opts.viewport ?? was.viewport ?? { width: 1280, height: 720 },
    });
    const page = await ctx.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    return { page, browser: b, engine: b.browserType().name(), close: () => ctx.close() };
  }
  const want = was.engine ?? 'chromium';
  const pw = await import('@playwright/test');
  const types: Record<string, typeof pw.chromium> = {
    chromium: pw.chromium,
    firefox: pw.firefox,
    webkit: pw.webkit,
  };
  let browser: Browser | undefined;
  let engine = want;
  let note: string | undefined;
  const launch = opts.launch ?? ((e: string) => types[e].launch());
  try {
    browser = await launch(want);
  } catch (e) {
    for (const other of ['chromium', 'firefox', 'webkit'].filter((x) => x !== want))
      try {
        browser = await launch(other);
        engine = other;
        note = `drawn in ${want}${was.version ? ` ${was.version}` : ''}; opened in ${other} (${want} is not available here: ${(e as Error).message.split('\n')[0]})`;
        break;
      } catch {}
  }
  if (!browser) throw new Error(`no browser to open the copy in (it was drawn in ${want})`);
  const version = browser.version();
  if (!note && was.version && version !== was.version)
    note = `drawn in ${want} ${was.version}; opened in ${want} ${version}`;
  const page = await browser.newPage({
    viewport: opts.viewport ?? was.viewport ?? { width: 1280, height: 720 },
  });
  await page.setContent(html, { waitUntil: 'load' });
  return { page, browser, engine, note, close: () => browser!.close() };
}

interface DNode {
  nodeType: number;
  nodeName: string;
  localName: string;
  nodeValue: string;
  backendNodeId: number;
  childNodeCount?: number;
  children?: DNode[];
  attributes?: string[];
  shadowRoots?: DNode[];
  shadowRootType?: string;
  contentDocument?: DNode;
  templateContent?: DNode;
  frameId?: string;
}

interface Facts {
  value?: string;
  checked?: boolean;
  selected?: boolean;
  scroll?: [number, number];
}

const VOID = new Set([
  'input',
  'br',
  'img',
  'meta',
  'link',
  'hr',
  'area',
  'base',
  'col',
  'embed',
  'source',
  'track',
  'wbr',
]);
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** Values, ticks, choices and scroll offsets per backend node, from DevTools' DOMSnapshot. */
async function factsOf(cdp: CDPSession): Promise<Map<number, Facts>> {
  const out = new Map<number, Facts>();
  const s = (await cdp.send('DOMSnapshot.captureSnapshot', {
    computedStyles: [],
    includeDOMRects: true,
  })) as {
    strings: string[];
    documents: {
      nodes: {
        backendNodeId: number[];
        inputValue?: { index: number[]; value: number[] };
        inputChecked?: { index: number[] };
        optionSelected?: { index: number[] };
      };
      layout: { nodeIndex: number[]; scrollRects?: number[][] };
    }[];
  };
  for (const d of s.documents) {
    const value = new Map(
      (d.nodes.inputValue?.index ?? []).map((ni, k) => [ni, s.strings[d.nodes.inputValue!.value[k]]]),
    );
    const checked = new Set(d.nodes.inputChecked?.index ?? []);
    const selected = new Set(d.nodes.optionSelected?.index ?? []);
    const layoutAt = new Map(d.layout.nodeIndex.map((ni, k) => [ni, k]));
    d.nodes.backendNodeId.forEach((b, ni) => {
      const k = layoutAt.get(ni);
      const sr = k === undefined ? undefined : d.layout.scrollRects?.[k];
      const f: Facts = {};
      if (value.has(ni)) f.value = value.get(ni);
      if (checked.has(ni)) f.checked = true;
      if (selected.has(ni)) f.selected = true;
      if (sr && (sr[0] || sr[1])) f.scroll = [sr[0], sr[1]];
      if (Object.keys(f).length) out.set(b, f);
    });
  }
  return out;
}

export async function completeCopy(page: Page, opts: CopyOptions = {}): Promise<CopyResult> {
  const t0 = performance.now();
  const budget = opts.budgetMs ?? 3000;
  const cutAt = opts.cut ?? 500;
  const res: CopyResult = { ms: 0, frames: 0, shadows: 0, canvases: 0, cuts: 0 };
  const ctx = page.context();
  let main: CDPSession;
  try {
    main = await ctx.newCDPSession(page);
  } catch {
    return { ...res, note: 'the complete copy needs a Chromium browser' };
  }
  const sessions = new Map<string, CDPSession>();
  const facts = new Map<CDPSession, Map<number, Facts>>();
  try {
    // Frames in other processes (cross-origin) have their own session.
    for (const f of page.frames()) {
      if (f === page.mainFrame()) continue;
      try {
        const s = await ctx.newCDPSession(f);
        const { frameTree } = (await s.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } };
        sessions.set(frameTree.frame.id, s);
      } catch {
        // In the same process: its document comes with the main tree.
      }
    }
    const over = () => performance.now() - t0 > budget;
    const factsFor = async (cdp: CDPSession) => {
      if (!facts.has(cdp)) facts.set(cdp, await factsOf(cdp).catch(() => new Map()));
      return facts.get(cdp)!;
    };
    const canvases: { mark: number; cdp: CDPSession; id: number }[] = [];
    const serialize = async (n: DNode, cdp: CDPSession): Promise<string> => {
      if (n.nodeType === 3) return esc(n.nodeValue);
      if (n.nodeType === 9 || n.nodeType === 11) {
        let s = n.nodeType === 9 ? '<!doctype html>' : '';
        for (const c of n.children ?? []) s += await serialize(c, cdp);
        return s;
      }
      if (n.nodeType !== 1) return '';
      const tag = n.localName;
      if (tag === 'script') return '';
      if (over()) {
        res.cuts++;
        return `<!-- pb: cut by the time budget (${tag}) -->`;
      }
      if ((n.childNodeCount ?? 0) > cutAt && !n.children?.length) {
        res.cuts++;
        const { outerHTML } = (await cdp.send('DOM.getOuterHTML', { backendNodeId: n.backendNodeId })) as {
          outerHTML: string;
        };
        return outerHTML
          .replace(/<script[\s\S]*?<\/script>/gi, '')
          .replace(/^<([\w-]+)/, '<$1 data-pb-copied="plain"');
      }
      const f = (await factsFor(cdp)).get(n.backendNodeId) ?? {};
      const a: Record<string, string> = {};
      for (let i = 0; i < (n.attributes ?? []).length; i += 2) {
        const k = n.attributes![i];
        if (/^on/i.test(k)) continue; // handlers are scripts too
        a[k] = n.attributes![i + 1];
      }
      // Secret fields (passwords, card numbers, one-time codes) never leave with their values.
      const field = { nodeType: 1, id: a.id, getAttribute: (k: string) => a[k] ?? null };
      const secret =
        (tag === 'input' || tag === 'textarea') &&
        (opts.secretFields === undefined
          ? isSecretField(field)
          : opts.secretFields !== false && isSecretFieldBy(field, opts.secretFields));
      if (secret && f.value) f.value = '******';
      if (secret && a.value) a.value = '******';
      if ((tag === 'input' || tag === 'textarea') && f.value !== undefined) a.value = f.value;
      if (tag === 'input' && f.checked) a.checked = '';
      if (tag === 'option' && f.selected) a.selected = '';
      if (f.scroll) a['data-pb-scroll-at'] = f.scroll.join(',');
      if (tag === 'iframe') {
        let doc = n.contentDocument;
        let c2 = cdp;
        if (!doc && n.frameId && sessions.has(n.frameId)) {
          c2 = sessions.get(n.frameId)!;
          doc = ((await c2.send('DOM.getDocument', { depth: -1, pierce: true })) as { root: DNode }).root;
        }
        if (doc) {
          res.frames++;
          a.srcdoc = await serialize(doc, c2);
        }
        delete a.src;
      }
      if (tag === 'canvas') {
        const mark = canvases.length + 1;
        a['data-pb-canvas'] = String(mark);
        canvases.push({ mark, cdp, id: n.backendNodeId });
      }
      let inner = '';
      for (const sr of n.shadowRoots ?? []) {
        // The browser's own shadow roots (inside inputs, media controls) are not the page's.
        if (sr.shadowRootType === 'user-agent') continue;
        res.shadows++;
        inner += `<template shadowrootmode="open" data-pb-was="${sr.shadowRootType ?? 'open'}">${await serialize(sr, cdp)}</template>`;
      }
      if (tag === 'template' && n.templateContent) inner += await serialize(n.templateContent, cdp);
      if (tag === 'textarea') inner += esc(f.value ?? '');
      else for (const c of n.children ?? []) inner += await serialize(c, cdp);
      const open = `<${tag}${Object.entries(a)
        .map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${attr(v)}"`))
        .join('')}>`;
      return VOID.has(tag) ? open : `${open}${inner}</${tag}>`;
    };
    const { root } = (await main.send('DOM.getDocument', { depth: -1, pierce: true })) as { root: DNode };
    let html = await serialize(root, main);
    // Canvases as pictures, cut from the picture of the window (a canvas in a frame, or outside the
    // window, is left as an empty canvas).
    for (const c of canvases) {
      if (over()) break;
      try {
        const { model } = (await c.cdp.send('DOM.getBoxModel', { backendNodeId: c.id })) as {
          model: { content: number[]; width: number; height: number };
        };
        const [x, y] = model.content;
        const png = await shot(page, { clip: { x, y, width: model.width, height: model.height } });
        html = html.replace(
          new RegExp(`<canvas([^>]*)data-pb-canvas="${c.mark}"([^>]*)></canvas>`),
          `<img$1$2 data-pb-was="canvas" src="data:image/png;base64,${png.toString('base64')}">`,
        );
        res.canvases++;
      } catch {
        // Off screen or in another frame: left as an empty canvas.
      }
    }
    const m = (await main.send('Page.getLayoutMetrics')) as {
      cssVisualViewport: { pageX: number; pageY: number; clientWidth?: number; clientHeight?: number };
    };
    // The browser and version that drew the page, and its viewport: the copy reopens in
    // the same engine, and elsewhere in the closest match with the difference flagged.
    const browser = ctx.browser();
    const engine = browser?.browserType().name() ?? 'chromium';
    const version = browser?.version() ?? '';
    const vp = page.viewportSize();
    res.browser = { engine, version, ...(vp ? { viewport: vp } : {}) };
    const escA = (x: string) => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    html = html.replace(
      /<html([\s>])/i,
      `<html data-pb-copy="complete" data-pb-page-scroll-at="${m.cssVisualViewport.pageX},${m.cssVisualViewport.pageY}" data-pb-engine="${escA(engine)}" data-pb-version="${escA(version)}"${vp ? ` data-pb-viewport="${vp.width}x${vp.height}"` : ''}$1`,
    );
    res.html = html;
    if (res.cuts) res.note = `${res.cuts} part(s) cut by the budget or copied as plain markup`;
  } catch (e) {
    res.note = `the copy stopped: ${(e as Error).message.split('\n')[0]}`;
  } finally {
    for (const s of [main, ...sessions.values()]) await s.detach().catch(() => undefined);
    res.ms = Math.round(performance.now() - t0);
  }
  return res;
}
