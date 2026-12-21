// A small mask of an SVG icon, drawn from its shapes on this computer: the picture match of the
// words-first look route compares an icon's mask with a reference picture's. The frame keeps an
// icon's markup, so its mask is drawn here, never in the page. Paths, circles, ellipses, rects,
// lines, polylines and polygons are flattened to lines, filled by the non-zero rule and stroked with
// round ends, on a 24 by 24 grid; the ink is then moved and scaled to its own bounding box on 16 by
// 16, so size and padding do not count.
import type * as Linkedom from 'linkedom';
import { lazyModule } from '../registry/index.ts';

// Loaded on first use: importing PlayBlocks stays light.
const linkedom = lazyModule<typeof Linkedom>('linkedom');

type Pt = [number, number];

const N = 24;
const OUT = 16;
/** Samples per pixel side, for the share of a pixel the ink covers. */
const SS = 4;
/** Ink under this share of a pixel is none (as a canvas pixel's alpha under 60 of 255). */
const INK = 60 / 255;

/** The numbers of a path's data, in order. */
function numbers(s: string): number[] {
  return (s.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
}

/** A path's data as lines: one list of points per subpath, and whether each is closed. */
function pathLines(d: string): { pts: Pt[]; closed: boolean }[] {
  const out: { pts: Pt[]; closed: boolean }[] = [];
  let cur: Pt[] = [];
  let [x, y] = [0, 0];
  let [sx, sy] = [0, 0];
  let last: Pt | undefined;
  let prev = '';
  const end = (closed: boolean) => {
    if (cur.length > 1) out.push({ pts: cur, closed });
    cur = [];
  };
  const curve = (p: Pt[], steps = 10) => {
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      // De Casteljau: each pass one point fewer, the last is the point on the curve.
      let pts = [...p];
      while (pts.length > 1)
        pts = pts
          .slice(1)
          .map((q, i): Pt => [pts[i][0] + (q[0] - pts[i][0]) * t, pts[i][1] + (q[1] - pts[i][1]) * t]);
      cur.push(pts[0]);
    }
  };
  for (const [, c, args] of d.matchAll(/([MLHVCSQTAZmlhvcsqtaz])([^MLHVCSQTAZmlhvcsqtaz]*)/g)) {
    const a = numbers(args);
    const rel = c === c.toLowerCase();
    const C = c.toUpperCase();
    const at = (dx: number, dy: number): Pt => (rel ? [x + dx, y + dy] : [dx, dy]);
    if (C === 'Z') {
      if (cur.length) cur.push([sx, sy]);
      end(true);
      [x, y] = [sx, sy];
      prev = C;
      continue;
    }
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 }[C] ?? 2;
    for (let i = 0; i + size <= a.length || (i === 0 && size === 0); i += size) {
      const v = a.slice(i, i + size);
      if (C === 'M' && i === 0) {
        end(false);
        [x, y] = at(v[0], v[1]);
        [sx, sy] = [x, y];
        cur = [[x, y]];
      } else if (C === 'M' || C === 'L') {
        [x, y] = at(v[0], v[1]);
        cur.push([x, y]);
      } else if (C === 'H') {
        x = rel ? x + v[0] : v[0];
        cur.push([x, y]);
      } else if (C === 'V') {
        y = rel ? y + v[0] : v[0];
        cur.push([x, y]);
      } else if (C === 'C' || C === 'S') {
        const c1: Pt =
          C === 'C'
            ? at(v[0], v[1])
            : last && (prev === 'C' || prev === 'S')
              ? [2 * x - last[0], 2 * y - last[1]]
              : [x, y];
        const c2 = C === 'C' ? at(v[2], v[3]) : at(v[0], v[1]);
        const to = C === 'C' ? at(v[4], v[5]) : at(v[2], v[3]);
        curve([[x, y], c1, c2, to]);
        last = c2;
        [x, y] = to;
      } else if (C === 'Q' || C === 'T') {
        const c1: Pt =
          C === 'Q'
            ? at(v[0], v[1])
            : last && (prev === 'Q' || prev === 'T')
              ? [2 * x - last[0], 2 * y - last[1]]
              : [x, y];
        const to = C === 'Q' ? at(v[2], v[3]) : at(v[0], v[1]);
        curve([[x, y], c1, to]);
        last = c1;
        [x, y] = to;
      } else if (C === 'A') {
        const to = at(v[5], v[6]);
        arc([x, y], to, v[0], v[1], v[2], !!v[3], !!v[4]).forEach((p) => {
          cur.push(p);
        });
        [x, y] = to;
      }
      prev = C;
    }
  }
  end(false);
  return out;
}

/** An SVG arc from one point to another, as points (the endpoint form turned to its centre form). */
function arc(p0: Pt, p1: Pt, rx0: number, ry0: number, deg: number, large: boolean, sweep: boolean): Pt[] {
  let [rx, ry] = [Math.abs(rx0), Math.abs(ry0)];
  if (!rx || !ry) return [p1];
  const phi = (deg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const dx = (p0[0] - p1[0]) / 2;
  const dy = (p0[1] - p1[1]) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  const l = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (l > 1) [rx, ry] = [rx * Math.sqrt(l), ry * Math.sqrt(l)];
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const k =
    (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / (rx * rx * y1 * y1 + ry * ry * x1 * x1)));
  const cx1 = (k * rx * y1) / ry;
  const cy1 = (-k * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (p0[0] + p1[0]) / 2;
  const cy = sin * cx1 + cos * cy1 + (p0[1] + p1[1]) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const t0 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const steps = Math.max(4, Math.ceil((Math.abs(dt) / Math.PI) * 12));
  const out: Pt[] = [];
  for (let s = 1; s <= steps; s++) {
    const t = t0 + (dt * s) / steps;
    out.push([
      cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin,
      cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos,
    ]);
  }
  return out;
}

/** A shape as lines, in the SVG's own units. */
function shapeLines(p: Element): { pts: Pt[]; closed: boolean }[] {
  const n = (k: string) => Number(p.getAttribute(k) || 0);
  const ring = (cx: number, cy: number, rx: number, ry: number): Pt[] =>
    Array.from({ length: 33 }, (_, i) => {
      const t = (i / 32) * 2 * Math.PI;
      return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as Pt;
    });
  switch (p.tagName.toLowerCase()) {
    case 'path':
      return pathLines(p.getAttribute('d') ?? '');
    case 'circle':
      return [{ pts: ring(n('cx'), n('cy'), n('r'), n('r')), closed: true }];
    case 'ellipse':
      return [{ pts: ring(n('cx'), n('cy'), n('rx'), n('ry')), closed: true }];
    case 'rect': {
      const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')];
      return [
        {
          pts: [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
            [x, y],
          ],
          closed: true,
        },
      ];
    }
    case 'line':
      return [
        {
          pts: [
            [n('x1'), n('y1')],
            [n('x2'), n('y2')],
          ],
          closed: false,
        },
      ];
    default: {
      const v = numbers(p.getAttribute('points') ?? '');
      const pts: Pt[] = [];
      for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
      const closed = p.tagName.toLowerCase() === 'polygon';
      if (closed && pts.length) pts.push(pts[0]);
      return [{ pts, closed }];
    }
  }
}

/** An attribute of a shape or the nearest group round it. */
function inherited(e: Element, name: string): string | null {
  for (let x: Element | null = e; x; x = x.parentElement) {
    const v = x.getAttribute(name);
    if (v) return v;
  }
  return null;
}

/** The distance from a point to a segment. */
function toSegment(px: number, py: number, a: Pt, b: Pt): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len)) : 0;
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}

/** An SVG icon (its element, or its markup) as a 16 by 16 mask of its ink; undefined when it draws nothing. */
export function rasterSvg(svg: Element | string): Uint8Array | undefined {
  const el =
    typeof svg === 'string'
      ? linkedom.parseHTML(`<html><body>${svg}</body></html>`).document.querySelector('svg')
      : svg;
  if (!el) return undefined;
  const vb = (el.getAttribute('viewBox') || '0 0 24 24').split(/[\s,]+/).map(Number);
  const sc = N / Math.max(vb[2] || 24, vb[3] || 24);
  const fills: Pt[][] = [];
  const strokes: { segs: [Pt, Pt][]; half: number }[] = [];
  for (const p of el.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse')) {
    const tag = p.tagName.toLowerCase();
    const lines = shapeLines(p).map((l) => ({
      closed: l.closed,
      pts: l.pts.map(([x, y]) => [(x - vb[0]) * sc, (y - vb[1]) * sc] as Pt),
    }));
    const fill = inherited(p, 'fill') ?? '#000';
    const stroke = inherited(p, 'stroke') ?? 'none';
    if (fill !== 'none' && tag !== 'line' && tag !== 'polyline') for (const l of lines) fills.push(l.pts);
    if (stroke !== 'none') {
      const half = ((Number(inherited(p, 'stroke-width')) || 1) * sc) / 2;
      const segs: [Pt, Pt][] = [];
      for (const l of lines) for (let i = 0; i + 1 < l.pts.length; i++) segs.push([l.pts[i], l.pts[i + 1]]);
      strokes.push({ segs, half });
    }
  }
  // The share of each pixel the ink covers, by samples.
  const ink = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let hit = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = y + (sy + 0.5) / SS;
          let wind = 0;
          for (const ring of fills)
            for (let i = 0; i < ring.length; i++) {
              const a = ring[i];
              const b = ring[(i + 1) % ring.length];
              if (a[1] <= py ? b[1] > py && cross(a, b, px, py) > 0 : b[1] <= py && cross(a, b, px, py) < 0)
                wind += a[1] <= py ? 1 : -1;
            }
          if (wind !== 0 || strokes.some((s) => s.segs.some(([a, b]) => toSegment(px, py, a, b) <= s.half)))
            hit++;
        }
      ink[y * N + x] = hit / (SS * SS);
    }
  let [x0, y0, x1, y1] = [N, N, -1, -1];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      if (ink[y * N + x] > INK) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) return undefined;
  const out = new Uint8Array(OUT * OUT);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const s = Math.max(w, h);
  for (let y = 0; y < OUT; y++)
    for (let x = 0; x < OUT; x++) {
      const sx = x0 + Math.floor(((x + 0.5) * s) / OUT) - Math.floor((s - w) / 2);
      const sy = y0 + Math.floor(((y + 0.5) * s) / OUT) - Math.floor((s - h) / 2);
      out[y * OUT + x] = sx >= 0 && sy >= 0 && sx < N && sy < N && ink[sy * N + sx] > INK ? 1 : 0;
    }
  return out;
}

/** Which side of the edge a to b a point is on (the non-zero rule's test). */
function cross(a: Pt, b: Pt, px: number, py: number): number {
  return (b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1]);
}
