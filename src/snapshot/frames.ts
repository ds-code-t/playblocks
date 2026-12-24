// Frames: the one way a page is stored. A frame is the canonical tree of a page at a moment (the
// snapshot's markup, which queries, levels and identity read) with what a drawing of it needs that
// the tree does not hold (`Drawing`: the style sheets' text, the pictures and fonts it shows, a
// picture of each canvas, video and frame in the window), all read from outside at that moment.
//
// A store is a folder: `frames/<id>.json.gz`, each frame once by its content, and `assets/<name>`,
// each asset once by its content. A frame is stored whole (a keyframe) or as its changes against the
// frame before it in the same store (`changes.ts`): whole when there is none, on navigation, every
// so many frames, and when the changes would be more than about a third of the whole; its id is the
// whole frame's either way, so the same page twice is one frame. A run's launch folder is one (the reporter stores what the steps
// attach), and so is each page a person saves on purpose (a Frozen Page check, a clip). Every frame
// is checked as it is packed, stored and read: the canonical tree and asset names, nothing else, so
// a store has no place for a second form of a page.
//
// The Drawable copy (`drawFrame`) is a view: a page without scripts, written from a frame when
// something asks to see or open it, and never stored.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { PbError } from '../registry/index.ts';
import { changesOf, type FrameChanges, withChanges } from './changes.ts';
import { ATTR, type Drawing, type SnapshotFile } from './model.ts';
import { parseMarkup } from './snapshot.ts';
import { bodyOf, Written } from './written.ts';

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
      // Where an app's window sits on its screen: what of it is past the screen's edge nobody sees.
      ...(file.kind === 'desktop' && file.frame.origin && file.frame.screen
        ? { origin: file.frame.origin, screen: file.frame.screen }
        : {}),
    };
  if (file.frames?.length) out.frames = file.frames;
  if (file.thresholds) out.thresholds = file.thresholds;
  if (file.layer?.overrides?.length) out.layer = file.layer;
  if (drawing) out.drawing = drawing;
  assertFrame(out);
  return out;
}

/** The frame a stored frame was kept against: its id, the frame, and how many changes lie under it. */
export interface FrameBase {
  id: string;
  frame: SnapshotFile;
  depth: number;
}

/** A new keyframe after this many frames kept as changes, so a reader never replays a long chain. */
const KEY_EVERY = 25;
/** Changes are kept only while they are smaller than this share of the whole frame. */
const CHANGES_SHARE = 1 / 3;

/** A frame kept as its changes against the frame before it. */
interface StoredChanges {
  v: 1;
  kind: 'changes';
  base: string;
  changes: FrameChanges;
}

const idOf = (json: string) => createHash('sha256').update(json).digest('hex').slice(0, 12);

/**
 * A frame as stored bytes, and its id (the same tree twice has the same id). With `base`, the frame
 * kept before it in the same store, it is stored as its changes where that is worth it.
 */
export function packFrame(
  frame: SnapshotFile,
  base?: FrameBase,
): { id: string; bytes: Buffer; depth: number; whole: boolean } {
  assertFrame(frame);
  const json = JSON.stringify(frame);
  const id = idOf(json);
  const whole = () => ({ id, bytes: gzipSync(json), depth: 0, whole: true });
  if (
    !base ||
    base.id === id ||
    base.depth + 1 >= KEY_EVERY ||
    base.frame.kind !== frame.kind ||
    base.frame.meta?.url !== frame.meta?.url
  )
    return whole();
  const changes = changesOf(base.frame, frame);
  if (!changes) return whole();
  const stored: StoredChanges = { v: 1, kind: 'changes', base: base.id, changes };
  const text = JSON.stringify(stored);
  if (text.length > json.length * CHANGES_SHARE) return whole();
  // Kept as changes only when they read back as the very frame.
  const back = withChanges(base.frame, changes);
  if (!back || JSON.stringify(back) !== json) return whole();
  return { id, bytes: gzipSync(text), depth: base.depth + 1, whole: false };
}

/** Refuse a frame kept as changes that is not one. */
function assertChanges(x: Record<string, unknown>): asserts x is StoredChanges & Record<string, unknown> {
  const no = (why: string): never => {
    throw new PbError('E_INPUT', `not a frame's changes: ${why}`, {
      possibleCause:
        'this may be because it holds another form of a page: changes are written by `packFrame` alone',
    });
  };
  const keys = Object.keys(x).sort().join(',');
  if (keys !== 'base,changes,kind,v' || x.v !== 1) no(`it holds ${keys}`);
  if (typeof x.base !== 'string' || !/^[0-9a-f]{12}$/.test(x.base)) no('no frame it is kept against');
  const c = x.changes as FrameChanges;
  if (!c || typeof c !== 'object' || !c.set || !Array.isArray(c.gone) || !c.top) no('no changes');
  for (const r of Object.values(c.set))
    if (typeof r?.o !== 'string' || !/ data-pb-id="/.test(r.o) || /<script\b|shadowrootmode/i.test(r.o))
      no('an element that is not one of the canonical tree');
}

/** The frames read back lately, by file: a chain of changes is read once. */
const recent = new Map<string, SnapshotFile>();
const remember = (file: string, f: SnapshotFile) => {
  recent.delete(file);
  recent.set(file, f);
  if (recent.size > 64) recent.delete(recent.keys().next().value as string);
};

/** A frame from its stored bytes; one kept as changes is read against its base, which `baseOf` gives by its id. */
export function unpackFrame(bytes: Buffer, baseOf: (id: string) => SnapshotFile): SnapshotFile {
  const x = JSON.parse(gunzipSync(bytes).toString('utf8')) as Record<string, unknown>;
  if (x.kind !== 'changes') {
    assertFrame(x);
    return x;
  }
  assertChanges(x);
  const f = withChanges(baseOf(x.base), x.changes);
  if (!f)
    throw new PbError('E_INPUT', `a frame's changes do not fit the frame ${x.base} they are kept against`);
  assertFrame(f);
  return f;
}

/** A frame from its stored bytes, its base in the same store. */
const unpackIn = (store: string, bytes: Buffer): SnapshotFile =>
  unpackFrame(bytes, (id) => {
    const at = frameFile(store, id);
    if (!existsSync(at))
      throw new PbError(
        'E_INPUT',
        `not a frame's changes here: the frame ${id} they are kept against is not in this store`,
      );
    return readFrame(at);
  });

/** Where an agent session keeps its snapshots: a store of frames, each kept as changes against the one before. */
export function sessionStore(cwd: string, session: string): string {
  return join(cwd, '.playblocks', 'snapshots', session);
}

/** One of a session's snapshots: its frame ('' for a capture that is no frame), and the document it was of. */
export interface SessionSnapshot {
  frame: string;
  document?: string;
}

/** Keep the list of a session's snapshots, in order (`s1-1` first). */
export function keepSessionIndex(store: string, snapshots: SessionSnapshot[]): void {
  mkdirSync(store, { recursive: true });
  writeFileSync(join(store, 'snapshots.json'), JSON.stringify(snapshots));
}

/**
 * Write what a session kept again, each frame and each focus view as `as` gives it: a value found since
 * to be a secret may stand in a page kept before. The list and the last frame as they are now; undefined
 * when nothing changed, and nothing is written then.
 */
export function keepSessionAgain(
  store: string,
  snapshots: SessionSnapshot[],
  as: (file: SnapshotFile) => SnapshotFile,
): { snapshots: SessionSnapshot[]; base?: FrameBase } | undefined {
  if (!existsSync(store)) return undefined;
  const said = (f: SnapshotFile) => JSON.stringify([f.html, f.meta]);
  const kept = [...new Set(snapshots.map((s) => s.frame).filter(Boolean))];
  const views = readdirSync(store).filter((f) => f.includes('.focus-'));
  const view = (name: string) => JSON.parse(readFileSync(join(store, name), 'utf8')) as SnapshotFile;
  const differs = (f: SnapshotFile) => said(as(f)) !== said(f);
  if (!kept.some((id) => differs(readFrame(frameFile(store, id)))) && !views.some((v) => differs(view(v))))
    return undefined;
  // Beside the old ones first: each is kept as changes against the one before, whose id is another now.
  const beside = join(store, 'again');
  const now = new Map<string, string>();
  let base: FrameBase | undefined;
  for (const id of kept) {
    const frame = as(readFrame(frameFile(store, id)));
    const packed = packFrame(frame, base);
    storeFrame(beside, packed.bytes);
    base = { id: packed.id, frame, depth: packed.depth };
    now.set(id, packed.id);
  }
  rmSync(join(store, 'frames'), { recursive: true, force: true });
  if (existsSync(join(beside, 'frames'))) renameSync(join(beside, 'frames'), join(store, 'frames'));
  rmSync(beside, { recursive: true, force: true });
  for (const name of views) {
    const f = as(view(name));
    const parent = f.focus?.parent?.replace(/[0-9a-f]{12}(?=\.json\.gz$)/, (id) => now.get(id) ?? id);
    if (f.focus && parent) f.focus = { ...f.focus, parent };
    writeFileSync(join(store, name), JSON.stringify(f));
  }
  const list = snapshots.map((s) => ({ ...s, frame: now.get(s.frame) ?? s.frame }));
  keepSessionIndex(store, list);
  return { snapshots: list, ...(base ? { base } : {}) };
}

/**
 * Write frames of a run's store again where `as` changes them: a value may be known for a secret only once
 * the test that showed it is over. Each keeps its id, by which the run's files tell of it. `again`: the frames
 * of the tries to look through; `tries`: those of every try, each in its order. One is kept as changes against
 * another of its own try, so a try with one that changes is written whole. Gives the bytes of each written.
 */
export function keepFramesAgain(
  store: string,
  again: string[][],
  tries: string[][],
  as: (file: SnapshotFile, id: string) => SnapshotFile,
): Map<string, Buffer> {
  const said = (f: SnapshotFile) => JSON.stringify([f.html, f.meta]);
  const now = new Map<string, SnapshotFile>();
  for (const id of new Set(again.flat())) {
    const was = readFrame(frameFile(store, id));
    const f = as(was, id);
    if (said(f) !== said(was)) now.set(id, f);
  }
  const whole = new Map(now);
  for (const ids of tries)
    if (ids.some((id) => now.has(id)))
      for (const id of ids) if (!whole.has(id)) whole.set(id, readFrame(frameFile(store, id)));
  const out = new Map([...whole].map(([id, f]) => [id, gzipSync(JSON.stringify(f))]));
  for (const [id, bytes] of out) {
    writeFileSync(frameFile(store, id), bytes);
    remember(frameFile(store, id), whole.get(id)!);
  }
  return out;
}

/**
 * The file of a session's snapshot by its id: `s1-3` is the third snapshot of session `s1`, a frame
 * of its store; `s1-3.focus-n12` a focus view written beside them.
 */
export function sessionSnapshotFile(
  cwd: string,
  key: string,
): { file: string; document?: string } | undefined {
  const m = /^(.+)-(\d+)(\.focus-.+)?$/.exec(key);
  if (!m) return undefined;
  const store = sessionStore(cwd, m[1]);
  if (m[3]) {
    const view = join(store, `${key}.json`);
    return existsSync(view) ? { file: view } : undefined;
  }
  const kept = sessionIndex(store)[Number(m[2]) - 1];
  if (!kept?.frame) return undefined;
  return {
    file: frameFile(store, kept.frame),
    ...(kept.document ? { document: kept.document } : {}),
  };
}

/** Every session snapshot kept under a folder, by its id, with its file. */
export function sessionSnapshots(cwd: string): { key: string; file: string }[] {
  const root = join(cwd, '.playblocks', 'snapshots');
  const out: { key: string; file: string }[] = [];
  if (!existsSync(root)) return out;
  for (const session of readdirSync(root).sort()) {
    const store = join(root, session);
    sessionIndex(store).forEach(({ frame }, i) => {
      if (frame) out.push({ key: `${session}-${i + 1}`, file: frameFile(store, frame) });
    });
    for (const f of readdirSync(store)
      .filter((x) => x.includes('.focus-') && x.endsWith('.json'))
      .sort())
      out.push({ key: f.slice(0, -'.json'.length), file: join(store, f) });
  }
  return out;
}

function sessionIndex(store: string): SessionSnapshot[] {
  const list = join(store, 'snapshots.json');
  try {
    return existsSync(list) ? (JSON.parse(readFileSync(list, 'utf8')) as SessionSnapshot[]) : [];
  } catch {
    return [];
  }
}

/** Where a stored frame lives in a store. */
export function frameFile(store: string, id: string): string {
  if (!/^[0-9a-f]{12}$/.test(id)) throw new PbError('E_INPUT', `no frame "${id}"`);
  return join(store, 'frames', `${id}.json.gz`);
}

/**
 * Store a frame's bytes once in a store (checked first: changes are read against a frame the store
 * holds); gives its id.
 */
export function storeFrame(store: string, bytes: Buffer): string {
  const f = unpackIn(store, bytes);
  const id = idOf(JSON.stringify(f));
  const file = frameFile(store, id);
  if (!existsSync(file)) {
    mkdirSync(join(store, 'frames'), { recursive: true });
    writeFileSync(file, bytes);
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

/** A stored frame, whole or read back from its changes and the frames under them in its store. */
export function readFrame(file: string): SnapshotFile {
  const had = recent.get(file);
  if (had) return had;
  const f = unpackIn(dirname(dirname(file)), readFileSync(file));
  remember(file, f);
  return f;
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

/**
 * Puts what the markup leaves out back into a page that is drawn, with nothing in it, since the page's style
 * rules count it (`tr:nth-child(even)` with a `<style>` between two rows). A copy has no scripts: what is no
 * style sheet stands there as a `<template>`, which is drawn nowhere either.
 */
function putBack(doc: Document): void {
  const page = new Written(doc);
  for (const el of [...doc.querySelectorAll(`[${ATTR.wrote}]`)]) {
    // Of a component the copy draws what shows in it, where it shows.
    if (el.localName === 'head' || el.hasAttribute(ATTR.root)) continue;
    for (const [left, before] of page.leftIn(el)) {
      if (left.localName === 'slot') continue;
      const stands = doc.createElement(left.localName === 'style' ? 'style' : 'template');
      for (const { name, value } of left.attributes)
        if (/^(?:id|class|data-.*)$/.test(name)) stands.setAttribute(name, value);
      el.insertBefore(stands, before ?? null);
    }
  }
}

/** A page of frames as a page that holds each where it stood: as HTML is read, a set of frames holds no picture. */
function framesApart(doc: Document): void {
  const set = bodyOf(doc);
  if (set?.localName !== 'frameset') return;
  const body = doc.createElement('body');
  for (const frame of set.querySelectorAll('frame')) {
    const [x, y] = (frame.getAttribute(ATTR.box) ?? '0,0').split(',');
    frame.setAttribute('style', `position:absolute;left:${x}px;top:${y}px`);
    body.append(frame);
  }
  set.replaceWith(body);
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
  putBack(doc);
  framesApart(doc);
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
