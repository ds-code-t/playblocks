// Screenshots kept light. Pictures identical as a person sees them are stored and sent once; every
// step has a visual-change score against the picture before it in its tab or app (the share of the screen
// that changed, shown as it is: no "big" cut-off and no noise drop by default, since both hide changes a person
// sees); the changed areas are kept as boxes (JSON), never baked into pictures. A region that keeps
// changing by itself (a clock, a caret) is learned and ignored, and the log says so. Pictures are
// PNG (a reshoot is byte-identical). Nothing here touches the page: it runs after the test.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '../select/index.ts';

const GRID_W = 64;
const GRID_H = 36;

export interface Pic {
  width: number;
  height: number;
  /** RGBA. */
  data: Uint8Array;
}

/** Visual settings (setting `visual`): when a change is big, keeping near-repeats, areas to ignore. */
export interface VisualSettings {
  /** A change at or above this share of the screen is flagged big; unset (the default): no flag, the share is shown. */
  bigChange?: number;
  /** Boxes [x, y, w, h] (CSS pixels) never compared (a project's known volatile areas). */
  ignore: [number, number, number, number][];
  /** A cell changes at this brightness difference (of 255) ... */
  cellBrightness: number;
  /** ... or this colour difference. */
  cellColour: number;
  /** Changed groups of at most this many touching cells are dropped as noise (0, the default: none). */
  noiseCells: number;
  /** Score each step picture: its change share, the changed boxes, its hash. */
  score: boolean;
}

export const VISUAL_DEFAULTS: VisualSettings = {
  ignore: [],
  cellBrightness: 24,
  cellColour: 36,
  noiseCells: 0,
  score: true,
};

export const sha12 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex').slice(0, 12);

/** Decode a step picture: PNG (PlayBlocks' own decoder). JPEG pictures from older runs are not read. */
export function decodePicture(buf: Uint8Array): Pic {
  if (buf[0] === 0x89 && buf[1] === 0x50) {
    const p = decodePng(buf);
    return { width: p.width, height: p.height, data: p.data as Uint8Array };
  }
  throw new Error('not a PNG');
}

export function cropPic(p: Pic, x: number, y: number, w: number, h: number): Pic {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const ww = Math.max(1, Math.min(p.width - x0, Math.ceil(w)));
  const hh = Math.max(1, Math.min(p.height - y0, Math.ceil(h)));
  const out = new Uint8Array(ww * hh * 4);
  for (let r = 0; r < hh; r++)
    out.set(p.data.subarray(((y0 + r) * p.width + x0) * 4, ((y0 + r) * p.width + x0 + ww) * 4), r * ww * 4);
  return { width: ww, height: hh, data: out };
}

/**
 * The coarse grid: 64 by 36 cells, each its average brightness and two colour channels (YCbCr).
 * About 7 KB of numbers, never stored in replies.
 */
export function gridOf(p: Pic): Float32Array {
  const g = new Float32Array(GRID_W * GRID_H * 3);
  const n = new Float32Array(GRID_W * GRID_H);
  // Sample every other pixel each way: plenty for cell averages, four times faster.
  for (let y = 0; y < p.height; y += 2) {
    const gy = Math.min(GRID_H - 1, Math.floor((y * GRID_H) / p.height));
    for (let x = 0; x < p.width; x += 2) {
      const gx = Math.min(GRID_W - 1, Math.floor((x * GRID_W) / p.width));
      const i = (y * p.width + x) * 4;
      const r = p.data[i];
      const gg = p.data[i + 1];
      const b = p.data[i + 2];
      const c = gy * GRID_W + gx;
      g[c * 3] += 0.299 * r + 0.587 * gg + 0.114 * b;
      g[c * 3 + 1] += 128 - 0.168736 * r - 0.331264 * gg + 0.5 * b;
      g[c * 3 + 2] += 128 + 0.5 * r - 0.418688 * gg - 0.081312 * b;
      n[c]++;
    }
  }
  for (let c = 0; c < n.length; c++) if (n[c]) for (let k = 0; k < 3; k++) g[c * 3 + k] /= n[c];
  return g;
}

/** A 64-bit difference hash, as 16 hex characters (for comparing runs: distance in bits). */
function dhash(grid: Float32Array): string {
  let bits = '';
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const cell = (gx: number, gy: number) =>
        grid[(Math.floor((gy * GRID_H) / 8) * GRID_W + Math.floor((gx * GRID_W) / 9)) * 3];
      bits += cell(x, y) > cell(x + 1, y) ? '1' : '0';
    }
  let hex = '';
  for (let i = 0; i < 64; i += 4) hex += Number.parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

/**
 * A picture's colour fingerprint: its main colours and their
 * shares, layout ignored, so two very different pages of one app or theme still come out close.
 * Colours are cut to 8 levels a channel; the background (the commonest colour along the edges) comes
 * first: `bg:<rgb>;<rgb>:<share>,...` with up to 6 colours, shares in hundredths.
 */
function palette(p: Pic): string {
  const bin = (i: number) => ((p.data[i] >> 5) << 6) | ((p.data[i + 1] >> 5) << 3) | (p.data[i + 2] >> 5);
  const all = new Map<number, number>();
  const edge = new Map<number, number>();
  let n = 0;
  const step = Math.max(1, Math.floor((p.width * p.height) / 20000));
  for (let k = 0; k < p.width * p.height; k += step) {
    const b = bin(k * 4);
    all.set(b, (all.get(b) ?? 0) + 1);
    n++;
    const x = k % p.width;
    const y = Math.floor(k / p.width);
    if (x < 2 || y < 2 || x >= p.width - 2 || y >= p.height - 2) edge.set(b, (edge.get(b) ?? 0) + 1);
  }
  const top = [...all.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const bg = [...(edge.size ? edge : all).entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const hx = (b: number) => b.toString(8).padStart(3, '0');
  return `bg:${hx(bg)};${top.map(([b, c]) => `${hx(b)}:${Math.round((c * 100) / n)}`).join(',')}`;
}

/** How close two colour fingerprints are, 0 to 1: the shared share of colours (four fifths) and the same background (one fifth). */
export function paletteCloseness(a: string, b: string): number {
  const parse = (x: string) => {
    const [bg, rest = ''] = x.replace(/^bg:/, '').split(';');
    return {
      bg,
      cols: new Map(
        rest
          .split(',')
          .filter(Boolean)
          .map((c) => c.split(':'))
          .map(([k, v]) => [k!, Number(v) / 100]),
      ),
    };
  };
  const A = parse(a);
  const B = parse(b);
  let shared = 0;
  for (const [k, v] of A.cols) shared += Math.min(v, B.cols.get(k) ?? 0);
  return Math.round((shared * 0.8 + (A.bg === B.bg ? 0.2 : 0)) * 100) / 100;
}

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    let x = Number.parseInt(a[i], 16) ^ Number.parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

interface Change {
  /** Share of the screen changed after noise and ignored areas, 0 to 1. */
  chg: number;
  /** Up to 4 boxes [x, y, w, h] in the picture's pixels. */
  boxes: [number, number, number, number][];
  /** Cells that changed (after noise), for learning volatile areas. */
  cells: number[];
  /** Changed groups dropped as noise, and cells ignored as volatile. */
  noise: number;
  ignored: number;
}

interface RegionDiff {
  /** Share of the compared area that changed, 0 to 1. */
  changed: number;
  boxes: [number, number, number, number][];
  /** same: nothing moved. shift: the same colours in new places. new: the colours changed. */
  kind: 'same' | 'shift' | 'new';
}

/**
 * How two pictures differ inside a box (the whole picture when the box is omitted).
 * A shift is the same colours in different places. Anything else that changed is new.
 */
export function regionDiff(a: Pic, b: Pic, box?: [number, number, number, number]): RegionDiff {
  const ignore = new Set<number>();
  let area = GRID_W * GRID_H;
  if (box) {
    const inside = cellsOf(box, a.width, a.height);
    area = Math.max(1, inside.length);
    const keep = new Set(inside);
    for (let c = 0; c < GRID_W * GRID_H; c++) if (!keep.has(c)) ignore.add(c);
  }
  const ga = gridOf(a);
  const gb = gridOf(b);
  const c = compareGrids(ga, gb, b, VISUAL_DEFAULTS, ignore);
  if (!c.cells.length) return { changed: 0, boxes: [], kind: 'same' };
  const sig = (g: Float32Array) => {
    const rows: string[] = [];
    for (let i = 0; i < GRID_W * GRID_H; i++) {
      if (ignore.has(i)) continue;
      rows.push(`${Math.round(g[i * 3])},${Math.round(g[i * 3 + 1])},${Math.round(g[i * 3 + 2])}`);
    }
    rows.sort();
    return rows.join(';');
  };
  return { changed: c.cells.length / area, boxes: c.boxes, kind: sig(ga) === sig(gb) ? 'shift' : 'new' };
}

/** Cells covered by a box in a w by h picture. */
function cellsOf(box: [number, number, number, number], w: number, h: number): number[] {
  const out: number[] = [];
  const x0 = Math.max(0, Math.floor((box[0] * GRID_W) / w));
  const y0 = Math.max(0, Math.floor((box[1] * GRID_H) / h));
  const x1 = Math.min(GRID_W - 1, Math.floor(((box[0] + box[2]) * GRID_W) / w));
  const y1 = Math.min(GRID_H - 1, Math.floor(((box[1] + box[3]) * GRID_H) / h));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(y * GRID_W + x);
  return out;
}

/**
 * Compare two grids: a cell changes when its brightness moves cellBrightness or more, or a colour
 * channel cellColour or more. Touching groups of at most noiseCells cells are noise; ignored cells
 * (volatile areas, the project's list) never count.
 */
export function compareGrids(
  a: Float32Array,
  b: Float32Array,
  size: { width: number; height: number },
  v: VisualSettings = VISUAL_DEFAULTS,
  ignore: Set<number> = new Set(),
): Change {
  const changed = new Uint8Array(GRID_W * GRID_H);
  let ignored = 0;
  for (let c = 0; c < changed.length; c++) {
    const dy = Math.abs(a[c * 3] - b[c * 3]);
    const dc = Math.max(Math.abs(a[c * 3 + 1] - b[c * 3 + 1]), Math.abs(a[c * 3 + 2] - b[c * 3 + 2]));
    if (dy >= v.cellBrightness || dc >= v.cellColour) {
      if (ignore.has(c)) ignored++;
      else changed[c] = 1;
    }
  }
  // Touching groups (4-neighbours).
  const seen = new Uint8Array(changed.length);
  const groups: number[][] = [];
  for (let c = 0; c < changed.length; c++) {
    if (!changed[c] || seen[c]) continue;
    const g: number[] = [];
    const stack = [c];
    seen[c] = 1;
    while (stack.length) {
      const k = stack.pop()!;
      g.push(k);
      const x = k % GRID_W;
      const y = Math.floor(k / GRID_W);
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
        const nk = ny * GRID_W + nx;
        if (changed[nk] && !seen[nk]) {
          seen[nk] = 1;
          stack.push(nk);
        }
      }
    }
    groups.push(g);
  }
  const kept = groups.filter((g) => g.length > v.noiseCells);
  const cells = kept.flat();
  const cw = size.width / GRID_W;
  const ch = size.height / GRID_H;
  const boxes = kept
    .sort((x, y) => y.length - x.length)
    .slice(0, 4)
    .map((g) => {
      const xs = g.map((k) => k % GRID_W);
      const ys = g.map((k) => Math.floor(k / GRID_W));
      const x0 = Math.min(...xs);
      const y0 = Math.min(...ys);
      return [
        Math.round(x0 * cw),
        Math.round(y0 * ch),
        Math.round((Math.max(...xs) - x0 + 1) * cw),
        Math.round((Math.max(...ys) - y0 + 1) * ch),
      ] as [number, number, number, number];
    });
  return { chg: cells.length / changed.length, boxes, cells, noise: groups.length - kept.length, ignored };
}

/**
 * Volatile areas, learned (the suggestion taken): cells that change in small
 * areas between two consecutive pictures, again and again at the same place, while the rest of the
 * screen holds still (a clock, a caret, a spinner). Reported, never hidden.
 */
function learnVolatile(changes: Change[], v: VisualSettings = VISUAL_DEFAULTS): Set<number> {
  const counts = new Map<number, number>();
  for (const c of changes) {
    if (c.chg === 0 || c.chg > 0.05) continue;
    for (const k of c.cells) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const out = new Set<number>();
  for (const [k, n] of counts) if (n >= 2) out.add(k);
  void v;
  return out;
}

/** Store a picture once per launch, by the hash of its bytes; returns its id. */
export function storePicture(launchDir: string, bytes: Uint8Array, ext = 'png'): string {
  const id = sha12(bytes);
  const dir = join(launchDir, 'shots');
  const f = join(dir, `${id}.${ext}`);
  if (!existsSync(f)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(f, bytes);
  }
  return id;
}

export interface ShotRow {
  /** The step's index, and when (ms from the attempt's start). */
  st?: number;
  at?: number;
  /** The tab or the app it is of. */
  tab?: string;
  /** The picture shown at this step (the earlier one's id when it looks the same). */
  img: string;
  /** This step's own file, when it was byte-different but looked the same. */
  own?: string;
  /** Share of the screen changed since the picture before it in its tab or app, 0 to 1; all of it for the first. */
  chg: number;
  /** Only when visual.bigChange is set and reached. */
  big?: boolean;
  /** The same bytes as that one (the only "no change"). */
  same?: boolean;
  /** Part of chg that came from areas changing by themselves (learned). */
  self?: number;
  /** Scoring was off for this test (visual.score: false). */
  unscored?: boolean;
  /** Up to 4 changed areas [x, y, w, h], in the picture's pixels. */
  boxes?: [number, number, number, number][];
  dhash?: string;
  /** The picture's colour fingerprint (palette()). */
  pal?: string;
  w?: number;
  h?: number;
  /** How many of its pixels there are to one of the page's, where that is not one. */
  density?: number;
  ext?: string;
}

type InTab = { tab?: string; same?: boolean };

/** Whether a picture is the very one just before it: the same bytes, of the same tab or app. */
export const repeats = (all: readonly InTab[], i: number): boolean =>
  !!all[i]?.same && all[i].tab === all[i - 1]?.tab;

/** Whether a picture is the first of its tab or app: nothing says what changed since. */
export const firstOfTab = (all: readonly InTab[], i: number): boolean =>
  all.findIndex((x) => x.tab === all[i].tab) === i;

/** A change share as people read it: never "0%" for a picture whose bytes changed. */
export const pct = (x: number | undefined): string =>
  !x || x <= 0 ? '0%' : x < 0.001 ? 'under 0.1%' : `${Math.round(x * 1000) / 10}%`;

/** The share of pixels that differ at all, and the box round them (pictures of one size). */
function pixelChange(a: Pic, b: Pic): { share: number; box?: [number, number, number, number] } {
  if (a.width !== b.width || a.height !== b.height) return { share: 1 };
  let n = 0;
  let x0 = b.width;
  let y0 = b.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < b.height; y++)
    for (let x = 0; x < b.width; x++) {
      const i = (y * b.width + x) * 4;
      if (
        a.data[i] !== b.data[i] ||
        a.data[i + 1] !== b.data[i + 1] ||
        a.data[i + 2] !== b.data[i + 2] ||
        a.data[i + 3] !== b.data[i + 3]
      ) {
        n++;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
  // Never 0 when the bytes differ: at least one pixel's worth.
  const share = Math.max(n, 1) / (b.width * b.height);
  return n ? { share, box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1] } : { share };
}

/** A step's picture as a test took it. */
interface StepPicture {
  file: string;
  st?: number;
  at?: number;
  tab?: string;
  keep?: boolean;
}

/**
 * Score and store a test's step pictures, in order, those of each tab and app among themselves: a test that
 * goes from a page to an app and back changed neither by it.
 */
export function processShots(
  launchDir: string,
  pics: StepPicture[],
  v: VisualSettings = VISUAL_DEFAULTS,
): { rows: ShotRow[]; notes: string[] } {
  const rows: ShotRow[] = [];
  const notes: string[] = [];
  const tabs = [...new Set(pics.map((p) => p.tab))];
  for (const tab of tabs) {
    const own = pics.flatMap((p, i) => (p.tab === tab ? [i] : []));
    const scored = scoreShots(
      launchDir,
      own.map((i) => pics[i]),
      v,
    );
    own.forEach((i, k) => {
      rows[i] = { ...scored.rows[k], ...(tab ? { tab } : {}) };
    });
    notes.push(...scored.notes.map((n) => (tab && tabs.length > 1 ? `${tab}: ${n}` : n)));
  }
  return { rows, notes };
}

/**
 * The pictures of one tab or app: exact repeats point at the first; a picture
 * that only looks the same (the grid says so: a caret, a clock tick) points at the earlier one; a
 * changed one is stored once, with its change share and changed boxes. Each says itself whether it is
 * kept (timeline.keepPictures as its step had it); one that is not is scored alone.
 */
function scoreShots(
  launchDir: string,
  pics: StepPicture[],
  v: VisualSettings,
): { rows: ShotRow[]; notes: string[] } {
  const rows: ShotRow[] = [];
  const notes: string[] = [];
  const decoded: { id: string; pic?: Pic; grid?: Float32Array }[] = [];
  for (const p of pics) {
    const bytes = readFileSync(p.file);
    const id = sha12(bytes);
    let pic: Pic | undefined;
    try {
      pic = decodePicture(bytes);
    } catch {
      pic = undefined;
    }
    decoded.push({ id, pic, grid: pic ? gridOf(pic) : undefined });
  }
  const ignoreBase = new Set<number>();
  const first = decoded.find((d) => d.pic)?.pic;
  if (first)
    for (const b of v.ignore) for (const c of cellsOf(b, first.width, first.height)) ignoreBase.add(c);
  const raw: Change[] = [];
  for (let i = 1; i < decoded.length; i++) {
    const a = decoded[i - 1];
    const b = decoded[i];
    if (a.grid && b.grid && b.pic) raw.push(compareGrids(a.grid, b.grid, b.pic, v, ignoreBase));
  }
  const volatile = learnVolatile(raw, v);
  if (volatile.size)
    notes.push(
      `ignored ${volatile.size} volatile cell${volatile.size > 1 ? 's' : ''} (an area that changed by itself, step after step)`,
    );
  const ignore = new Set([...ignoreBase, ...volatile]);
  // Kept by its bytes' hash (an exact repeat once), or not kept at all
  // (score only).
  const put = (i: number, ext: string): string =>
    pics[i].keep === false ? '' : storePicture(launchDir, readFileSync(pics[i].file), ext);
  /** The picture before as it is stored; empty where it was not kept. */
  let stored = '';
  for (let i = 0; i < decoded.length; i++) {
    const d = decoded[i];
    const meta = pics[i];
    const ext = meta.file.endsWith('.jpg') ? 'jpg' : 'png';
    if (!v.score || !d.pic || !d.grid) {
      const id = put(i, ext);
      rows.push({
        st: meta.st,
        at: meta.at,
        img: id,
        chg: v.score ? 1 : 0,
        ext,
        ...(v.score ? {} : { unscored: true }),
      });
      stored = id;
      continue;
    }
    const prev = i > 0 ? decoded[i - 1] : undefined;
    if (prev && prev.id === d.id) {
      // The same bytes: the only "no change" there is. One that was only scored is kept where this one is.
      stored ||= put(i, ext);
      rows.push({ st: meta.st, at: meta.at, img: stored, chg: 0, same: true });
      continue;
    }
    const base = {
      st: meta.st,
      at: meta.at,
      dhash: dhash(d.grid),
      pal: palette(d.pic),
      w: d.pic.width,
      h: d.pic.height,
    };
    // The share counts every area, the ones that change by themselves too (the score still shows
    // them); how much of it came from those areas is said apart.
    const c = prev?.grid ? compareGrids(prev.grid, d.grid, d.pic, v, ignoreBase) : undefined;
    const cv = c && volatile.size && prev?.grid ? compareGrids(prev.grid, d.grid, d.pic, v, ignore) : c;
    const id = put(i, ext);
    if (c && c.chg === 0 && prev?.pic) {
      // Different bytes the grid can't see (a caret, one pixel): a tiny change gets a tiny score,
      // never "unchanged".
      const px = pixelChange(prev.pic, d.pic);
      rows.push({ ...base, img: id, chg: px.share, ...(px.box ? { boxes: [px.box] } : {}) });
      stored = id;
      continue;
    }
    stored = id;
    const chg = c ? c.chg : 1;
    const self = c && cv ? Math.max(0, c.chg - cv.chg) : 0;
    rows.push({
      ...base,
      img: id,
      chg,
      ...(self > 0 ? { self } : {}),
      ...(c?.boxes.length ? { boxes: c.boxes } : {}),
      ...(v.bigChange !== undefined && chg - self >= v.bigChange ? { big: true } : {}),
    });
  }
  return { rows, notes };
}

/** A visual line for the summary: big changes, and runs of steps that look the same. */
export function visualLine(rows: ShotRow[]): string {
  const parts: string[] = [];
  // The share is shown as it is: the largest changes first (no cut-off decides what matters).
  const top = rows
    .map((r, i) => ({ r, i }))
    .filter(({ r, i }) => !firstOfTab(rows, i) && !r.same && r.chg > 0)
    .sort((a, b) => b.r.chg - a.r.chg)
    .slice(0, 3);
  if (top.length) parts.push(top.map(({ r }) => `step ${r.st ?? '?'} changed ${pct(r.chg)}`).join(', '));
  let i = 0;
  while (i < rows.length) {
    let j = i;
    while (repeats(rows, j + 1)) j++;
    if (j > i && j - i >= 2)
      parts.push(`steps ${rows[i + 1].st} to ${rows[j].st} look the same as step ${rows[i].st}`);
    i = j + 1;
  }
  return parts.join('; ');
}
