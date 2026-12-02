// The snapshot backend for the select module: runs query operands on a captured tree.
import { parseDescription } from '../describe/index.ts';
import { PbError } from '../registry/index.ts';
import type { Backend, Cost } from '../select/index.ts';
import type { Level, SNode } from './model.ts';
import { matchDescription } from './query.ts';
import type { Snapshot } from './snapshot.ts';
import { xpath } from './xpath.ts';

export interface BackendOptions {
  mode?: 'human' | 'full';
  level?: Level;
}

const normText = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

// ---------- colour ----------

const NAMED: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  gray: '#808080',
  grey: '#808080',
};

export function parseColor(s: string): [number, number, number] {
  const c = NAMED[s.toLowerCase()] ?? s;
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(c);
  if (!m) throw new PbError('E_INPUT', `not a colour: ${s} (use #rrggbb, #rgb, or a basic name)`);
  const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1];
  return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function toLab([r, g, b]: [number, number, number]): [number, number, number] {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIEDE2000 colour difference (0 = same; about 2 is the smallest a person notices). */
export function deltaE(a: [number, number, number], b: [number, number, number]): number {
  const [L1, a1, b1] = toLab(a);
  const [L2, a2, b2] = toLab(b);
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h = (x: number, y: number) => {
    if (x === 0 && y === 0) return 0;
    const v = Math.atan2(y, x) / rad;
    return v < 0 ? v + 360 : v;
  };
  const h1p = h(a1p, b1);
  const h2p = h(a2p, b2);
  const dL = L2 - L1;
  const dC = C2p - C1p;
  let dh = 0;
  if (C1p * C2p) {
    dh = h2p - h1p;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh / 2) * rad);
  const Lb = (L1 + L2) / 2;
  const Cbp = (C1p + C2p) / 2;
  let hb = h1p + h2p;
  if (C1p * C2p) {
    if (Math.abs(h1p - h2p) <= 180) hb /= 2;
    else hb = h1p + h2p < 360 ? (hb + 360) / 2 : (hb - 360) / 2;
  }
  const T =
    1 -
    0.17 * Math.cos((hb - 30) * rad) +
    0.24 * Math.cos(2 * hb * rad) +
    0.32 * Math.cos((3 * hb + 6) * rad) -
    0.2 * Math.cos((4 * hb - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hb - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2);
  const Sc = 1 + 0.045 * Cbp;
  const Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}

/** fg~#d32f2f<12 or bg~red (default tolerance 10). */
export const COLOR_RE = /^(fg|bg)~(#?[0-9a-z]+)(?:<(\d+(?:\.\d+)?))?$/i;

// ---------- backend ----------

const ROLE_RE = /^role=([\w-]+)(?:\[name(\*?)=["']([^"']*)["']\])?$/;

export function snapshotBackend(snap: Snapshot, opts: BackendOptions = {}): Backend<SNode> {
  const mode = opts.mode ?? 'human';
  const all = snap.inView(mode).filter((n) => !opts.level || n.level === opts.level);
  const inScope = (scope: SNode[], list: Iterable<SNode>) => {
    const set = new Set(scope);
    return [...list].filter((n) => set.has(n));
  };
  const els = (list: Element[]) => list.map((e) => snap.byEl.get(e)).filter((n): n is SNode => !!n);
  return {
    all: () => all,
    inside: (nodes) => all.filter((n) => nodes.some((o) => o !== n && o.el.contains(n.el))),
    order: (n) => n.order,
    label: (n) => `${n.ref} ${n.role}${n.name ? ` "${n.name}"` : ''}`,
    cost(src): Cost {
      if (/^(css[=:]|xpath1?=|\/)/.test(src)) return 'dom';
      if (COLOR_RE.test(src)) return 'style';
      if (/^(image|paint)[=~]/.test(src)) return 'pixels';
      if (/\b(near|above|below|left of|right of)\b/i.test(src)) return 'box';
      return 'index';
    },
    operand(src, scope) {
      const s = src.trim();
      if (snap.byRef.has(s)) return { nodes: inScope(scope, [snap.node(s)]), engine: 'ref' };
      if (s.startsWith('ref=')) return { nodes: inScope(scope, [snap.node(s.slice(4))]), engine: 'ref' };
      if (s.startsWith('css=') || s.startsWith('css:')) {
        try {
          return { nodes: inScope(scope, els([...snap.doc.querySelectorAll(s.slice(4))])), engine: 'css' };
        } catch (e) {
          throw new PbError('E_INPUT', `bad CSS selector: ${(e as Error).message}`);
        }
      }
      if (s.startsWith('xpath1='))
        return { nodes: inScope(scope, els(xpath(snap.doc, s.slice(7)))), engine: 'xpath1' };
      if (s.startsWith('xpath='))
        return { nodes: inScope(scope, els(xpath(snap.doc, s.slice(6)))), engine: 'xpath1' };
      if (s.startsWith('/')) return { nodes: inScope(scope, els(xpath(snap.doc, s))), engine: 'xpath1' };
      const rm = ROLE_RE.exec(s);
      if (rm) {
        const [, role, star, name] = rm;
        const want = name === undefined ? undefined : normText(name);
        return {
          nodes: scope.filter(
            (n) =>
              n.role === role &&
              (want === undefined || (star ? normText(n.name).includes(want) : normText(n.name) === want)),
          ),
          engine: 'role',
        };
      }
      if (s.startsWith('text=')) {
        const raw = s.slice(5);
        const exact = /^["'].*["']$/.test(raw);
        const text = normText(exact ? raw.slice(1, -1) : raw);
        const hits = scope.filter(
          (n) => n.text && (exact ? normText(n.text) === text : normText(n.text).includes(text)),
        );
        const set = new Set(hits);
        return {
          nodes: hits.filter((n) => !hits.some((o) => o !== n && n.el.contains(o.el) && set.has(o))),
          engine: 'text',
        };
      }
      const cm = COLOR_RE.exec(s);
      if (cm) {
        const want = parseColor(cm[2]);
        const tol = cm[3] ? Number(cm[3]) : 10;
        const reasons = new Map<SNode, string>();
        const nodes = scope.filter((n) => {
          const have = cm[1].toLowerCase() === 'fg' ? n.fg : n.bg;
          if (!have) {
            reasons.set(n, `no captured ${cm[1]} colour`);
            return false;
          }
          const d = deltaE(have, want);
          if (d > tol) reasons.set(n, `${cm[1]} distance ${d.toFixed(1)} > ${tol}`);
          return d <= tol;
        });
        return { nodes, reasons, engine: 'color' };
      }
      if (/^(image|paint)[=~]/.test(s))
        throw new PbError('E_INPUT', `picture operands need a screenshot: ${s}`, {
          fix: 'use a page session or a snapshot saved with its screenshot',
        });
      return { nodes: matchDescription(snap, parseDescription(s), scope, all), engine: 'description' };
    },
  };
}
