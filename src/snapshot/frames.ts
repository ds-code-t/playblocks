// Frames: the one way a page is stored. A frame is the canonical tree of a page at a moment (the
// snapshot's markup, which queries, levels and identity read) with what a drawing of it needs that
// the tree does not hold (`Drawing`: the style sheets' text, the pictures and fonts it shows, a
// picture of each canvas, video and frame in the window), all read from outside at that moment.
//
// A store is a folder: `frames/<id>.json.gz`, each frame once by its content, and `assets/<name>`,
// each asset once by its content. A run's launch folder is one (the reporter stores what the steps
// attach), and so is each page a person saves on purpose (a Frozen Page check, a clip). Every frame
// is checked as it is packed, stored and read: the canonical tree and asset names, nothing else, so
// a store has no place for a second form of a page.
//
// The Drawable copy (`drawFrame`) is a view: a page without scripts, written from a frame when
// something asks to see or open it, and never stored.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { PbError } from '../registry/index.ts';
import type { Drawing, SnapshotFile } from './model.ts';
import { parseMarkup } from './snapshot.ts';

/** An asset's name: 24 hex characters of its content's hash and a short extension. */
const ASSET_NAME = /^[0-9a-f]{24}\.[a-z0-9]{1,5}$/;

const EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'font/woff2': 'woff2',
  'font/woff': 'woff',
  'font/ttf': 'ttf',
  'font/otf': 'otf',
  'text/css': 'css',
};
const TYPE_OF = Object.fromEntries(Object.entries(EXT).map(([t, e]) => [e, t]));

/** The name an asset is stored under: its content's hash and its type's extension. */
export function assetName(bytes: Uint8Array, type: string): string {
  const sha = createHash('sha256').update(bytes).digest('hex').slice(0, 24);
  return `${sha}.${EXT[type.split(';')[0].trim().toLowerCase()] ?? 'bin'}`;
}

/** What a stored frame may hold: the tree's facts and the drawing's names, nothing else. */
const FRAME_KEYS = new Set([
  'v',
  'kind',
  'viewport',
  'html',
  'meta',
  'frame',
  'frames',
  'thresholds',
  'layer',
  'drawing',
]);

/** Refuse anything that is not a frame of the canonical tree. */
function assertFrame(f: unknown): asserts f is SnapshotFile {
  const no = (why: string): never => {
    throw new PbError('E_INPUT', `not a frame of the canonical tree: ${why}`, {
      possibleCause:
        'this may be because it holds another form of a page: a page is stored only as a frame (`frameOf` and `packFrame`)',
    });
  };
  if (!f || typeof f !== 'object') no('not an object');
  const x = f as Record<string, unknown>;
  for (const k of Object.keys(x)) if (!FRAME_KEYS.has(k)) no(`it holds "${k}"`);
  if (x.v !== 1 || (x.kind !== 'browser' && x.kind !== 'desktop')) no('no version or kind');
  if (typeof x.html !== 'string' || !/ data-pb-id="/.test(x.html))
    no('its markup is not the canonical tree (no refs)');
  if (/<script\b|<template\b[^>]*shadowrootmode/i.test(x.html as string))
    no('its markup holds scripts or shadow roots, which the canonical tree never does');
  const d = x.drawing as Drawing | undefined;
  if (d !== undefined) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.sheets) || Object.keys(d).length !== 3)
      no('a drawing of another shape');
    const names = [...d.sheets, ...Object.values(d.assets ?? {}), ...Object.values(d.pictures ?? {})];
    if (names.some((n) => typeof n !== 'string' || !ASSET_NAME.test(n)))
      no('a drawing holds something other than asset names');
  }
}

/** The frame of a capture: its tree and the drawing, without the capture's own notes and times. */
export function frameOf(file: SnapshotFile, drawing?: Drawing): SnapshotFile {
  const out: SnapshotFile = { v: 1, kind: file.kind, viewport: file.viewport, html: file.html };
  const url = file.meta?.url;
  const title = file.meta?.title;
  if (url !== undefined || title !== undefined)
    out.meta = { ...(url ? { url } : {}), ...(title ? { title } : {}) };
  if (file.frame)
    out.frame = {
      scroll: file.frame.scroll,
      treeAt: 0,
      ...(file.frame.scale ? { scale: file.frame.scale } : {}),
    };
  if (file.frames?.length) out.frames = file.frames;
  if (file.thresholds) out.thresholds = file.thresholds;
  if (file.layer?.overrides?.length) out.layer = file.layer;
  if (drawing) out.drawing = drawing;
  assertFrame(out);
  return out;
}

/** A frame as stored bytes, and its id (the same tree twice has the same id). */
export function packFrame(frame: SnapshotFile): { id: string; bytes: Buffer } {
  assertFrame(frame);
  const json = JSON.stringify(frame);
  return { id: createHash('sha256').update(json).digest('hex').slice(0, 12), bytes: gzipSync(json) };
}

const unpack = (bytes: Buffer): SnapshotFile => {
  const f = JSON.parse(gunzipSync(bytes).toString('utf8')) as unknown;
  assertFrame(f);
  return f;
};

/** Where a stored frame lives in a store. */
export function frameFile(store: string, id: string): string {
  if (!/^[0-9a-f]{12}$/.test(id)) throw new PbError('E_INPUT', `no frame "${id}"`);
  return join(store, 'frames', `${id}.json.gz`);
}

/** Store a frame's bytes once in a store (checked first); gives its id. */
export function storeFrame(store: string, bytes: Buffer): string {
  const { id, bytes: packed } = packFrame(unpack(bytes));
  const file = frameFile(store, id);
  if (!existsSync(file)) {
    mkdirSync(join(store, 'frames'), { recursive: true });
    writeFileSync(file, packed);
  }
  return id;
}

/** Store an asset once in a store, under its name. */
export function storeAsset(store: string, name: string, bytes: Uint8Array): void {
  if (!ASSET_NAME.test(name)) throw new PbError('E_INPUT', `not an asset's name: "${name}"`);
  const file = join(store, 'assets', name);
  if (existsSync(file)) return;
  mkdirSync(join(store, 'assets'), { recursive: true });
  writeFileSync(file, bytes);
}

/** A stored frame. */
export function readFrame(file: string): SnapshotFile {
  return unpack(readFileSync(file));
}

/** The asset names a frame's drawing uses. */
export function assetsOf(frame: SnapshotFile): string[] {
  const d = frame.drawing;
  return d ? [...new Set([...d.sheets, ...Object.values(d.assets), ...Object.values(d.pictures)])] : [];
}

/** An asset's bytes from a store, if it holds it. */
export function assetIn(store: string, name: string): Buffer | undefined {
  if (!ASSET_NAME.test(name)) return undefined;
  const file = join(store, 'assets', name);
  return existsSync(file) ? readFileSync(file) : undefined;
}

/**
 * Save one frame as a store of its own (a page a person keeps on purpose: a Frozen Page check, a
 * clip's last page), with the assets it uses, in place of the one it held.
 */
export function saveFrame(
  store: string,
  frame: SnapshotFile,
  asset: (name: string) => Uint8Array | undefined,
): string {
  const { bytes } = packFrame(frame);
  rmSync(join(store, 'frames'), { recursive: true, force: true });
  rmSync(join(store, 'assets'), { recursive: true, force: true });
  const id = storeFrame(store, bytes);
  for (const name of assetsOf(frame)) {
    const b = asset(name);
    if (b) storeAsset(store, name, b);
  }
  return id;
}

/** The one frame a saved store holds, if any. */
export function savedFrame(store: string): SnapshotFile | undefined {
  const dir = join(store, 'frames');
  const f = existsSync(dir) ? readdirSync(dir).find((n) => n.endsWith('.json.gz')) : undefined;
  return f ? readFrame(join(dir, f)) : undefined;
}

const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;

/**
 * The Drawable copy: a page without scripts drawn from a frame, its style sheets in its head and
 * every picture and font it shows inlined from the assets, so it opens offline and asks no server
 * for anything. What was typed, ticked and chosen is written as the fields' values; a canvas, a video
 * or a frame shows as its picture when the frame has one. A view: written when asked, never stored.
 */
export function drawFrame(frame: SnapshotFile, asset: (name: string) => Uint8Array | undefined): string {
  const d: Drawing = frame.drawing ?? { sheets: [], assets: {}, pictures: {} };
  const inlined = new Map<string, string>();
  const dataUrl = (name: string): string => {
    if (!inlined.has(name)) {
      const b = asset(name);
      const type = TYPE_OF[name.split('.').pop() ?? ''] ?? 'application/octet-stream';
      inlined.set(name, b ? `data:${type};base64,${Buffer.from(b).toString('base64')}` : '');
    }
    return inlined.get(name)!;
  };
  const base = frame.meta?.url;
  // An address the page showed, as its asset; anything else draws as nothing (no server is asked).
  const urlOf = (u: string): string => {
    const t = u.trim();
    if (!t || t.startsWith('#') || t.startsWith('data:')) return t;
    let abs = t;
    try {
      abs = new URL(t, base).href;
    } catch {}
    const name = d.assets[abs];
    return name ? dataUrl(name) : '';
  };
  const cssUrls = (css: string) => css.replace(CSS_URL, (_m, _q, u: string) => `url("${urlOf(u)}")`);
  const html = /<html[\s>]/i.test(frame.html) ? frame.html : `<html><body>${frame.html}</body></html>`;
  const doc = parseMarkup(html);
  for (const el of [...doc.querySelectorAll('pb-frame, pb-canvas-text')]) el.remove();
  for (const el of [...doc.querySelectorAll('*')]) {
    const tag = el.tagName.toLowerCase();
    const ref = el.getAttribute('data-pb-id');
    const value = el.getAttribute('data-pb-value');
    if (tag === 'input') {
      const type = (el.getAttribute('type') ?? '').toLowerCase();
      if (type === 'checkbox' || type === 'radio') {
        if (el.getAttribute('data-pb-checked') === 'true') el.setAttribute('checked', '');
        else el.removeAttribute('checked');
      } else if (value !== null && type !== 'file') el.setAttribute('value', value);
    } else if (tag === 'textarea' && value !== null) el.textContent = value;
    else if (tag === 'select' && value !== null) {
      let chosen = false;
      for (const o of [...el.querySelectorAll('option')]) {
        const on: boolean = !chosen && (o.textContent ?? '').replace(/\s+/g, ' ').trim() === value;
        chosen ||= on;
        if (on) o.setAttribute('selected', '');
        else o.removeAttribute('selected');
      }
    }
    const picture = ref ? d.pictures[ref] : undefined;
    if (picture) {
      const img = doc.createElement('img');
      const box = (el.getAttribute('data-pb-box') ?? '').split(',').map(Number);
      img.setAttribute('data-pb-id', ref!);
      img.setAttribute('data-pb-was', tag);
      for (const a of ['id', 'class', 'style', 'title', 'aria-label'])
        if (el.getAttribute(a) !== null) img.setAttribute(a, el.getAttribute(a)!);
      if (box.length === 4 && box.every(Number.isFinite)) {
        img.setAttribute('width', String(Math.round(box[2])));
        img.setAttribute('height', String(Math.round(box[3])));
      }
      img.setAttribute('src', dataUrl(picture));
      el.replaceWith(img);
      continue;
    }
    if (/^(iframe|frame|embed|object|video|audio|source)$/.test(tag))
      for (const a of ['src', 'srcdoc', 'data']) el.removeAttribute(a);
    for (const a of ['src', 'poster'])
      if (el.getAttribute(a) !== null) el.setAttribute(a, urlOf(el.getAttribute(a)!));
    for (const a of ['href', 'xlink:href']) {
      const v = el.getAttribute(a);
      if (v === null) continue;
      if (/^\s*javascript:/i.test(v)) el.removeAttribute(a);
      else if (tag !== 'a' && tag !== 'area') el.setAttribute(a, urlOf(v));
    }
    const srcset = el.getAttribute('srcset');
    if (srcset !== null)
      el.setAttribute(
        'srcset',
        srcset
          .split(',')
          .map((c) => c.trim().split(/\s+/))
          .map(([u, ...w]) => [urlOf(u ?? ''), ...w].join(' '))
          .filter((c) => !c.startsWith(' ') && c)
          .join(', '),
      );
    const style = el.getAttribute('style');
    if (style !== null) el.setAttribute('style', cssUrls(style));
    for (const a of [...el.getAttributeNames()])
      if (
        a.startsWith('data-pb-') &&
        a !== 'data-pb-id' &&
        a !== 'data-pb-was' &&
        a !== 'data-pb-page-scroll'
      )
        el.removeAttribute(a);
  }
  let head = doc.querySelector('head');
  if (!head) {
    head = doc.createElement('head');
    doc.documentElement.prepend(head);
  }
  const meta = doc.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  head.prepend(meta);
  for (const s of d.sheets) {
    const b = asset(s);
    if (!b) continue;
    const st = doc.createElement('style');
    st.textContent = cssUrls(Buffer.from(b).toString('utf8'));
    head.append(st);
  }
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}
