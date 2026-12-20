// A frame's drawing, read from outside: what a drawing of the page needs beside its tree. The tree
// is the capture itself (`BrowserDriver.snapshot`), which also reads the style sheets' text through
// DevTools; this adds the pictures and fonts the page shows, read from the browser's own cache
// through DevTools (`Page.getResourceContent` answers from what the page has loaded and asks no
// server), and a picture of each canvas, video and frame in the window, cut from one picture of the
// window. Nothing here runs in the page, writes into it, scrolls it or asks its server.
import type { CDPSession, Page } from '@playwright/test';
import { crop, decodePng, encodePng, type Image } from '../select/index.ts';
import { assetName, type Drawing, type SnapshotFile } from '../snapshot/index.ts';
import { outside } from './session.ts';
import { shot } from './shot.ts';

/** The attributes that may name an address a drawing shows (a picture, a font, a poster, a sheet). */
export const ADDRESS_ATTRIBUTE = /^(?:src|poster|srcset|href|xlink:href|style)$/;
/** Elements a drawing cannot draw from the tree: their picture is taken from the window. */
export const UNDRAWABLE = /^(?:canvas|video|iframe|frame|embed|object)$/;

/** An element a drawing cannot draw, by its ref and its box in the window. */
export interface DrawnPart {
  ref: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * What a drawing needs of a capture beside its sheets: the page's address and window, the
 * attributes that may name an address (as the markup writes them) and the elements it cannot draw
 * with their boxes. A capture read from outside gives them from its tree before its markup is
 * written (`PageRead.drawn`); `drawnPartsOf` reads them from a snapshot's markup.
 */
export interface DrawnParts {
  url: string;
  viewport: { width: number; height: number };
  addresses: Iterable<[string, string]>;
  undrawable: DrawnPart[];
}

/** What a frame's drawing holds, and the bytes of each asset it names. */
interface FrameDrawing {
  drawing: Drawing;
  assets: Map<string, Buffer>;
}

/** Assets read from a page's cache, by address, while the page lives: a page that shows them again costs nothing. */
const read = new WeakMap<Page, Map<string, { name: string; bytes: Buffer } | null>>();

const unescapeAttr = (v: string) =>
  v
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;

/** Every address the tree's attributes and the sheets name, made whole against the page's address. */
function addressesIn(attrs: Iterable<[string, string]>, sheets: string[], base: string): Set<string> {
  const out = new Set<string>();
  const add = (u: string) => {
    const t = u.trim();
    if (!t || t.startsWith('data:') || t.startsWith('#') || /^javascript:/i.test(t)) return;
    try {
      out.add(new URL(t, base).href);
    } catch {}
  };
  for (const [k, v] of attrs) {
    if (k === 'style') for (const c of v.matchAll(CSS_URL)) add(c[2]);
    else if (k === 'srcset') for (const c of v.split(',')) add(c.trim().split(/\s+/)[0] ?? '');
    else add(v);
  }
  for (const s of sheets) for (const c of s.matchAll(CSS_URL)) add(c[2]);
  return out;
}

const pageAgentOn = new WeakSet<CDPSession>();

/** The resources the top document has loaded, by address, with its frame's id. */
async function loaded(cdp: CDPSession): Promise<{ frameId: string; urls: Map<string, string> }> {
  // The resource agent answers once it is on (it asks no server for anything by being on).
  if (!pageAgentOn.has(cdp)) {
    await cdp.send('Page.enable');
    pageAgentOn.add(cdp);
  }
  const { frameTree } = (await cdp.send('Page.getResourceTree')) as {
    frameTree: { frame: { id: string }; resources: { url: string; mimeType: string }[] };
  };
  return { frameId: frameTree.frame.id, urls: new Map(frameTree.resources.map((r) => [r.url, r.mimeType])) };
}

/** What a drawing needs of a snapshot, read from its markup. */
export function drawnPartsOf(file: SnapshotFile, page?: Page): DrawnParts {
  const addresses: [string, string][] = [];
  const undrawable: DrawnPart[] = [];
  for (const m of file.html.matchAll(/<([a-z][\w-]*) data-pb-id="([^"]+)"([^>]*)>/g)) {
    for (const a of m[3].matchAll(/\s([\w:-]+)="([^"]*)"/g))
      if (ADDRESS_ATTRIBUTE.test(a[1])) addresses.push([a[1], unescapeAttr(a[2])]);
    const box = UNDRAWABLE.test(m[1]) ? /\sdata-pb-box="([^"]+)"/.exec(m[3]) : null;
    if (box) {
      const [x, y, w, h] = box[1].split(',').map(Number);
      undrawable.push({ ref: m[2], x, y, w, h });
    }
  }
  return { url: file.meta?.url ?? page?.url() ?? '', viewport: file.viewport, addresses, undrawable };
}

/** The parts a drawing cannot draw that show in the window. */
const inWindow = (parts: DrawnParts): DrawnPart[] =>
  parts.undrawable.filter(
    ({ x, y, w, h }) =>
      w >= 1 && h >= 1 && x + w > 0 && y + h > 0 && x < parts.viewport.width && y < parts.viewport.height,
  );

/**
 * The drawing of a capture: its sheets (`sheets`, from the capture's own read), the pictures and
 * fonts it shows from the page's cache, and pictures of what a copy cannot draw. What is not in the
 * cache, or not readable, is left out and draws as nothing.
 */
export async function frameDrawing(page: Page, parts: DrawnParts, sheets: string[]): Promise<FrameDrawing> {
  const assets = new Map<string, Buffer>();
  const keep = (bytes: Buffer, type: string) => {
    const name = assetName(bytes, type);
    assets.set(name, bytes);
    return name;
  };
  const drawing: Drawing = {
    sheets: sheets.map((s) => keep(Buffer.from(s, 'utf8'), 'text/css')),
    assets: {},
    pictures: {},
  };
  const base = parts.url || page.url();
  const want = addressesIn(parts.addresses, sheets, base);
  let cache = read.get(page);
  if (!cache) read.set(page, (cache = new Map()));
  const missing = [...want].filter((u) => !cache.has(u));
  const cdp = missing.length ? await outside(page) : undefined;
  if (cdp)
    try {
      const { frameId, urls } = await loaded(cdp);
      for (const url of missing) {
        const type = urls.get(url);
        if (type === undefined || /^text\/(html|javascript)|javascript/.test(type)) {
          // Not loaded by the page (or a script): it is never asked for.
          if (type !== undefined) cache.set(url, null);
          continue;
        }
        try {
          const r = (await cdp.send('Page.getResourceContent', { frameId, url })) as {
            content: string;
            base64Encoded: boolean;
          };
          const bytes = Buffer.from(r.content, r.base64Encoded ? 'base64' : 'utf8');
          cache.set(url, { name: assetName(bytes, type), bytes });
        } catch {
          cache.set(url, null);
        }
      }
    } catch {
      // No resource tree here: the drawing goes without the page's pictures and fonts.
    }
  for (const url of want) {
    const a = cache.get(url);
    if (!a) continue;
    assets.set(a.name, a.bytes);
    drawing.assets[url] = a.name;
  }
  const shown = inWindow(parts);
  if (shown.length) {
    let win: Image | undefined;
    try {
      win = decodePng(await shot(page, { scale: 'css', timeout: 3000 }));
    } catch {}
    if (win)
      for (const p of shown) {
        const img = crop(win, p.x, p.y, p.w, p.h);
        if (img.width && img.height) drawing.pictures[p.ref] = keep(encodePng(img), 'image/png');
      }
  }
  return { drawing, assets };
}
