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

/** Every address the tree and the sheets name, made whole against the page's address. */
function addressesIn(html: string, sheets: string[], base: string): Set<string> {
  const out = new Set<string>();
  const add = (u: string) => {
    const t = u.trim();
    if (!t || t.startsWith('data:') || t.startsWith('#') || /^javascript:/i.test(t)) return;
    try {
      out.add(new URL(t, base).href);
    } catch {}
  };
  for (const m of html.matchAll(/\s(src|poster|srcset|href|xlink:href|style)="([^"]*)"/g)) {
    const v = unescapeAttr(m[2]);
    if (m[1] === 'style') for (const c of v.matchAll(CSS_URL)) add(c[2]);
    else if (m[1] === 'srcset') for (const c of v.split(',')) add(c.trim().split(/\s+/)[0] ?? '');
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

/** Elements a copy cannot draw, on show in the window: their refs and boxes, from the tree. */
function undrawable(file: SnapshotFile): { ref: string; x: number; y: number; w: number; h: number }[] {
  const out: { ref: string; x: number; y: number; w: number; h: number }[] = [];
  const { width, height } = file.viewport;
  for (const m of file.html.matchAll(
    /<(?:canvas|video|iframe|frame|embed|object) data-pb-id="([^"]+)"[^>]*?data-pb-box="([^"]+)"/g,
  )) {
    const [x, y, w, h] = m[2].split(',').map(Number);
    if (!(w >= 1 && h >= 1) || x + w <= 0 || y + h <= 0 || x >= width || y >= height) continue;
    out.push({ ref: m[1], x, y, w, h });
  }
  return out;
}

/**
 * The drawing of a capture: its sheets (`sheets`, from the capture's own read), the pictures and
 * fonts it shows from the page's cache, and pictures of what a copy cannot draw. What is not in the
 * cache, or not readable, is left out and draws as nothing.
 */
export async function frameDrawing(page: Page, file: SnapshotFile, sheets: string[]): Promise<FrameDrawing> {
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
  const base = file.meta?.url ?? page.url();
  const want = addressesIn(file.html, sheets, base);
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
  const parts = undrawable(file);
  if (parts.length) {
    let win: Image | undefined;
    try {
      win = decodePng(await shot(page, { scale: 'css', timeout: 3000 }));
    } catch {}
    if (win)
      for (const p of parts) {
        const img = crop(win, p.x, p.y, p.w, p.h);
        if (img.width && img.height) drawing.pictures[p.ref] = keep(encodePng(img), 'image/png');
      }
  }
  return { drawing, assets };
}
