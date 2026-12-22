// An SVG icon as a small picture of its ink, drawn from its shapes on this computer: what an icon's
// drawing shows (drawing.ts) compares it with the reference icons'. The frame keeps an icon's markup,
// so it is drawn here, never in the page. Paths, circles, ellipses, rects, lines, polylines and
// polygons are flattened to lines, filled by their own rule and stroked with round ends, moved and
// scaled so that the ink's own bounding box is the picture: size and padding do not count.
import type * as Linkedom from 'linkedom';
import { lazyModule } from '../registry/index.ts';

// Loaded on first use: importing PlayBlocks stays light.
const linkedom = lazyModule<typeof Linkedom>('linkedom');

type Pt = [number, number];

/** The side of the picture an icon is given as. */
export const SIDE = 32;
/** The points of the grid it is drawn on in one pixel of the picture, each way: a point is ink or none. */
const POINTS = 3;
const GRID = SIDE * POINTS;

/** The numbers of a path's data, in order. */
function numbers(s: string): number[] {
  return (s.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
}

/** An arc's numbers, seven at a time: its two flags are one digit each, so what follows one may touch it (`a2 2 0 012 2`). */
function arcNumbers(s: string): number[] {
  const n = String.raw`(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*`;
  const flag = String.raw`([01])[\s,]*`;
  return [...s.matchAll(new RegExp(n + n + n + flag + flag + n + n, 'gi'))].flatMap((m) =>
    m.slice(1).map(Number),
  );
}

/** A path's data as lines: one list of points per subpath, a closed one back at its start. */
function pathLines(d: string): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  let [x, y] = [0, 0];
  let [sx, sy] = [0, 0];
  let last: Pt | undefined;
  let prev = '';
  const end = () => {
    if (cur.length > 1) out.push(cur);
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
    const rel = c === c.toLowerCase();
    const C = c.toUpperCase();
    const a = C === 'A' ? arcNumbers(args) : numbers(args);
    const at = (dx: number, dy: number): Pt => (rel ? [x + dx, y + dy] : [dx, dy]);
    if (C === 'Z') {
      if (cur.length) cur.push([sx, sy]);
      end();
      [x, y] = [sx, sy];
      prev = C;
      continue;
    }
    // After a closed subpath the next one starts where that one did, with no move of its own.
    if (!cur.length && C !== 'M') cur.push([x, y]);
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 }[C] ?? 2;
    for (let i = 0; i + size <= a.length; i += size) {
      const v = a.slice(i, i + size);
      if (C === 'M' && i === 0) {
        end();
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
  end();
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
function shapeLines(p: Element): Pt[][] {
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
      return [ring(n('cx'), n('cy'), n('r'), n('r'))];
    case 'ellipse':
      return [ring(n('cx'), n('cy'), n('rx'), n('ry'))];
    case 'rect': {
      const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')];
      return [
        [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
          [x, y],
        ],
      ];
    }
    case 'line':
      return [
        [
          [n('x1'), n('y1')],
          [n('x2'), n('y2')],
        ],
      ];
    default: {
      const v = numbers(p.getAttribute('points') ?? '');
      const pts: Pt[] = [];
      for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
      if (p.tagName.toLowerCase() === 'polygon' && pts.length) pts.push(pts[0]);
      return [pts];
    }
  }
}

/** A shape's own say on how it is drawn, by its style or an attribute, or the nearest group's round it. */
function inherited(e: Element, name: string): string | undefined {
  for (let x: Element | null = e; x; x = x.parentElement) {
    const styled = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, 'i').exec(x.getAttribute('style') ?? '');
    const v = styled?.[1].trim() || x.getAttribute(name);
    if (v) return v;
  }
  return undefined;
}

/** Shapes that say where others show, or are drawn only where they are used: no ink of their own. */
const NOT_DRAWN = 'defs, clipPath, mask, symbol, pattern';

/** Fill the lines' inside on the grid, one row of points at a time. */
function fill(grid: Uint8Array, lines: Pt[][], evenOdd: boolean): void {
  for (let y = 0; y < GRID; y++) {
    const py = y + 0.5;
    const cuts: { x: number; turn: number }[] = [];
    for (const pts of lines)
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (a[1] <= py !== b[1] <= py)
          cuts.push({
            x: a[0] + ((py - a[1]) / (b[1] - a[1])) * (b[0] - a[0]),
            turn: a[1] <= py ? 1 : -1,
          });
      }
    cuts.sort((a, b) => a.x - b.x);
    let wind = 0;
    for (let i = 0; i + 1 < cuts.length; i++) {
      wind += cuts[i].turn;
      if (evenOdd ? i % 2 : !wind) continue;
      for (let x = Math.max(0, Math.ceil(cuts[i].x - 0.5)); x < GRID && x + 0.5 < cuts[i + 1].x; x++)
        grid[y * GRID + x] = 1;
    }
  }
}

/** Draw a line `half` wide on each side, with round ends. */
function stroke(grid: Uint8Array, a: Pt, b: Pt, half: number): void {
  const within = (v: number) => Math.max(0, Math.min(GRID - 1, v));
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = dx * dx + dy * dy;
  const [y0, y1] = [Math.min(a[1], b[1]) - half, Math.max(a[1], b[1]) + half];
  const [x0, x1] = [Math.min(a[0], b[0]) - half, Math.max(a[0], b[0]) + half];
  for (let y = within(Math.floor(y0)); y <= within(Math.ceil(y1)); y++)
    for (let x = within(Math.floor(x0)); x <= within(Math.ceil(x1)); x++) {
      const [px, py] = [x + 0.5 - a[0], y + 0.5 - a[1]];
      const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
      if (Math.hypot(px - t * dx, py - t * dy) <= half) grid[y * GRID + x] = 1;
    }
}

/** A shape as it is drawn: its lines, in the SVG's own units, filled, stroked or both. */
interface Shape {
  lines: Pt[][];
  filled: boolean;
  evenOdd: boolean;
  /** Half the width of its stroke; 0 with none. */
  half: number;
}

function shapesOf(svg: Element): Shape[] {
  return [...svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse')]
    .filter((p) => !p.closest(NOT_DRAWN))
    .map((p) => ({
      lines: shapeLines(p),
      filled: (inherited(p, 'fill') ?? '#000') !== 'none' && p.tagName.toLowerCase() !== 'line',
      evenOdd: inherited(p, 'fill-rule') === 'evenodd',
      half:
        (inherited(p, 'stroke') ?? 'none') === 'none'
          ? 0
          : (Number.parseFloat(inherited(p, 'stroke-width') ?? '') || 1) / 2,
    }))
    .filter((s) => s.filled || s.half);
}

/** An SVG icon (its element, or its markup) as the share of ink in each pixel; undefined when it draws nothing. */
export function rasterSvg(svg: Element | string): Float32Array | undefined {
  const el =
    typeof svg === 'string'
      ? linkedom.parseHTML(`<html><body>${svg}</body></html>`).document.querySelector('svg')
      : svg;
  if (!el) return undefined;
  const shapes = shapesOf(el);
  // The box round the ink, no further than what the SVG shows: its longer side is the grid's.
  const [vx, vy, vw, vh] = (el.getAttribute('viewBox') || '0 0 24 24').split(/[\s,]+/).map(Number);
  const ends = (axis: 0 | 1, from: number, to: number): [number, number] => {
    let [low, high] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const s of shapes)
      for (const pts of s.lines)
        for (const p of pts) {
          low = Math.min(low, p[axis] - s.half);
          high = Math.max(high, p[axis] + s.half);
        }
    return [Math.max(low, from), Math.min(high, to)];
  };
  const [x0, x1] = ends(0, vx, vx + vw);
  const [y0, y1] = ends(1, vy, vy + vh);
  const side = Math.max(x1 - x0, y1 - y0);
  if (!(side > 0)) return undefined;
  const scale = GRID / side;
  const [left, top] = [(x0 + x1 - side) / 2, (y0 + y1 - side) / 2];
  const grid = new Uint8Array(GRID * GRID);
  for (const s of shapes) {
    const lines = s.lines.map((l) => l.map(([x, y]): Pt => [(x - left) * scale, (y - top) * scale]));
    if (s.filled) fill(grid, lines, s.evenOdd);
    if (s.half)
      for (const pts of lines)
        for (let i = 0; i + 1 < pts.length; i++) stroke(grid, pts[i], pts[i + 1], s.half * scale);
  }
  const out = new Float32Array(SIDE * SIDE);
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++)
      out[Math.floor(y / POINTS) * SIDE + Math.floor(x / POINTS)] += grid[y * GRID + x] / (POINTS * POINTS);
  return out;
}
