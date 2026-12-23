// The snapshot backend for the select module: runs query operands on a captured tree.
import { type Description, getCategory, thingReader } from '../element-types/index.ts';
import { PbError } from '../registry/index.ts';
import { type Backend, type Cost, operandKind } from '../select/index.ts';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve as resolvePath } from 'node:path';
import { crop, decodePng, type Image, imageThreshold, paintShare, ssim } from '../select/index.ts';
import { isItsWords } from './belongs.ts';
import type { Box, Level, SNode } from './model.ts';
import { applyBox, type Transform } from './frame.ts';
import { matchDescription } from './query.ts';
import { snapshotWordsEnv } from './wordsenv.ts';
import { severityOf, wordsFirst, wordsQueryFor } from './wordsfirst.ts';
import type { Snapshot } from './snapshot.ts';
import { xpath } from './xpath.ts';

interface BackendOptions {
  mode?: 'human' | 'full';
  level?: Level;
  /** The screenshot taken with the snapshot (viewport coordinates), for picture operands. */
  screenshot?: Image;
  /** Folder that image template paths are relative to. */
  cwd?: string;
  /**
   * Where the viewport sits in the screenshot: a full-page screenshot taken while scrolled to
   * (x, y) holds the viewport box (bx, by) at (bx + x, by + y). With an offset, elements a
   * person can scroll to are scored too.
   */
  shotOffset?: { x: number; y: number };
  /**
   * Where snapshot boxes land in the screenshot: scale, then shift. Wins
   * over shotOffset. Given, it means the picture is the full page, so elements a person can scroll
   * to are scored too (as with shotOffset).
   */
  shotTransform?: Transform;
}

/** image=icons/save.png@0.8 (threshold optional). */
const IMAGE_RE = /^image=(.+?)(?:@(0?\.\d+|1(?:\.0+)?))?$/i;
/** paint~#d32f2f<10>40% (colour, optional distance, optional share; defaults 10 and 30%). */
const PAINT_RE = /^paint~(#?[0-9a-z]+)(?:<(\d+(?:\.\d+)?))?(?:>(\d+(?:\.\d+)?)%)?$/i;

/** XPath 3 syntax the homemade XPath 1 subset does not read: functions, operators, expressions. */
/**
 * CSS as the frame answers it: what the browser knew only live is a mark of the capture (the
 * element with the keyboard focus is `data-pb-focused`).
 */
export function frameCss(css: string): string {
  return css
    .replace(/:focus-within\b/g, ':has([data-pb-focused="1"])')
    .replace(/:focus(-visible)?\b/g, '[data-pb-focused="1"]');
}

export const XPATH3_RE =
  /\b(matches|replace|tokenize|string-join|upper-case|lower-case|ends-with|format-number|exists|empty|head|tail|reverse|distinct-values|sort|abs|round-half-to-even|serialize|parse-json|path)\s*\(|\b(let|for|some|every)\s+\$|\b(instance\s+of|treat\s+as|cast\s+as|castable\s+as)\b|\|\||=>|\bmap\s*\{|\barray\s*\{|\bif\s*\(.*\)\s*then\b/;

/** Which XPath engine a query uses: forced by xpath1= / xpath3=, otherwise picked by its syntax. */
export function xpathEngine(src: string): { engine: 'xpath1' | 'xpath3'; expr: string } | undefined {
  if (src.startsWith('xpath3=')) return { engine: 'xpath3', expr: src.slice(7) };
  if (src.startsWith('xpath1=')) return { engine: 'xpath1', expr: src.slice(7) };
  const expr = src.startsWith('xpath=') ? src.slice(6) : /^\(*\//.test(src) ? src : undefined;
  if (expr === undefined) return undefined;
  // Words inside string literals ("contains(., 'map {')") are not syntax.
  const bare = expr.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'/g, '""');
  return { engine: XPATH3_RE.test(bare) ? 'xpath3' : 'xpath1', expr };
}

let fontoxpath: typeof import('fontoxpath') | undefined;
function xpath3(doc: Document, expr: string): Element[] {
  if (!fontoxpath) {
    try {
      fontoxpath = createRequire(import.meta.url)('fontoxpath');
    } catch {
      throw new PbError('E_CONFIG', `XPath 3 needs the optional package fontoxpath: ${expr}`, {
        possibleCause: 'this may be because the optional package fontoxpath is not installed in this project',
      });
    }
  }
  const fx = fontoxpath!;
  // HTML elements live in the XHTML namespace; make it the default so //button works.
  const q = `declare default element namespace "http://www.w3.org/1999/xhtml"; ${expr}`;
  try {
    return fx.evaluateXPathToNodes(q, doc, null, null, {
      language: fx.evaluateXPath.XQUERY_3_1_LANGUAGE,
    }) as unknown as Element[];
  } catch (e) {
    throw new PbError('E_INPUT', `bad XPath 3: ${(e as Error).message.split('\n')[0]}`);
  }
}

const templates = new Map<string, Image>();
function template(path: string): Image {
  let t = templates.get(path);
  if (!t) {
    try {
      t = decodePng(readFileSync(path));
    } catch (e) {
      throw new PbError('E_INPUT', `cannot read the image ${path}: ${(e as Error).message}`);
    }
    templates.set(path, t);
  }
  return t;
}

const iou = (a: Box, b: Box) => {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const i = x * y;
  return i / (a.w * a.h + b.w * b.h - i || 1);
};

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
const COLOR_RE = /^(fg|bg)~(#?[0-9a-z]+)(?:<(\d+(?:\.\d+)?))?$/i;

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
    itself: (src, thing) =>
      (thing !== undefined || operandKind(src.trim()).kind === 'desc') &&
      isItsWords(((thing as Description | undefined) ?? thingReader()(src.trim())).category),
    order: (n) => n.order,
    label: (n) => `${n.ref} ${n.role}${n.name ? ` "${n.name}"` : ''}`,
    cost(src): Cost {
      const k = operandKind(src);
      // A description placed by a box relation reads boxes.
      if (k.kind === 'desc' && /\b(near|above|below|left of|right of)\b/i.test(src)) return 'box';
      return k.cost;
    },
    operand(src, scope, hints, thing) {
      // A description the grammar read, held as it is.
      if (thing !== undefined)
        return {
          nodes: matchDescription(
            snap,
            thing as Description,
            scope,
            all,
            mode === 'human',
            undefined,
            hints?.place,
          ),
          engine: 'description',
        };
      const s = src.trim();
      if (snap.byRef.has(s)) return { nodes: inScope(scope, [snap.node(s)]), engine: 'ref' };
      const kind = operandKind(s).kind;
      if (kind === 'ref') return { nodes: inScope(scope, [snap.node(s.slice(4))]), engine: 'ref' };
      if (kind === 'css') {
        try {
          return {
            nodes: inScope(scope, els([...snap.doc.querySelectorAll(frameCss(s.slice(4)))])),
            engine: 'css',
          };
        } catch (e) {
          throw new PbError('E_INPUT', `bad CSS selector: ${(e as Error).message}`);
        }
      }
      const xp = kind === 'xpath' ? xpathEngine(s) : undefined;
      if (xp) {
        const found = xp.engine === 'xpath3' ? xpath3(snap.doc, xp.expr) : xpath(snap.doc, xp.expr);
        return { nodes: inScope(scope, els(found)), engine: xp.engine };
      }
      const rm = kind === 'role' ? ROLE_RE.exec(s) : null;
      if (kind === 'role' && !rm)
        throw new PbError('E_INPUT', `not a role operand: ${s} (role=button[name="Save"])`);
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
      if (kind === 'text') {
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
      const cm = kind === 'fg' || kind === 'bg' ? COLOR_RE.exec(s) : null;
      if ((kind === 'fg' || kind === 'bg') && !cm)
        throw new PbError('E_INPUT', `not a colour operand: ${s} (fg~#d32f2f<12)`);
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
      const im = kind === 'image' ? IMAGE_RE.exec(s) : null;
      const pm = kind === 'paint' ? PAINT_RE.exec(s) : null;
      if ((kind === 'image' && !im) || (kind === 'paint' && !pm))
        throw new PbError(
          'E_INPUT',
          `not a picture operand: ${s} (image=icons/save.png@0.8, paint~#d32f2f<10>40%)`,
        );
      if (im || pm) {
        const shot = opts.screenshot;
        if (!shot)
          throw new PbError('E_INPUT', `picture operands need a screenshot: ${s}`, {
            possibleCause: 'this may be because this snapshot was saved without its screenshot',
          });
        const reasons = new Map<SNode, string>();
        const scores = new Map<SNode, number>();
        const tf: Transform | undefined =
          opts.shotTransform ??
          (opts.shotOffset ? { s: 1, dx: opts.shotOffset.x, dy: opts.shotOffset.y } : undefined);
        const off = !!(opts.shotOffset || opts.shotTransform);
        const seen = scope
          .filter(
            (n) =>
              n.box && n.box.w > 1 && n.box.h > 1 && (off ? n.level !== 'hidden' : n.level === 'visible'),
          )
          .map((n) => n);
        const boxOf = (n: SNode) => (tf ? applyBox(tf, n.box!) : n.box!);
        if (pm) {
          const want = parseColor(pm[1]);
          const tol = pm[2] ? Number(pm[2]) : 10;
          const share = (pm[3] ? Number(pm[3]) : 30) / 100;
          const nodes = seen.filter((n) => {
            const b = boxOf(n);
            const got = paintShare(crop(shot, b.x, b.y, b.w, b.h), want, tol, deltaE);
            scores.set(n, got);
            if (got < share)
              reasons.set(n, `paint ${(got * 100).toFixed(0)}% < ${(share * 100).toFixed(0)}%`);
            return got >= share;
          });
          return { nodes, reasons, scores, engine: 'paint' };
        }
        const t = template(resolvePath(opts.cwd ?? process.cwd(), im![1]));
        const threshold = im![2] ? Number(im![2]) : imageThreshold(hints?.threshold);
        const near = seen.filter((n) => {
          const r = n.box!.w / n.box!.h / (t.width / t.height);
          const size = (n.box!.w * n.box!.h) / (t.width * t.height);
          return r > 0.5 && r < 2 && size > 0.15 && size < 9;
        });
        const hits: { n: SNode; score: number }[] = [];
        for (const n of near) {
          const b = boxOf(n);
          const score = ssim(t, crop(shot, b.x, b.y, b.w, b.h)) ?? 0;
          scores.set(n, score);
          if (score >= threshold) hits.push({ n, score });
          else reasons.set(n, `image ${score.toFixed(2)} < ${threshold}`);
        }
        // Nested elements over the same picture count once: the best score wins.
        hits.sort((a, b) => b.score - a.score);
        const kept: typeof hits = [];
        for (const h of hits) if (!kept.some((k) => iou(k.n.box!, h.n.box!) > 0.6)) kept.push(h);
        return { nodes: kept.map((k) => k.n), reasons, scores, engine: `image ssim>=${threshold}` };
      }
      const sv = kind === 'severity' ? /^severity=(error|warning|info|success)$/i.exec(s) : null;
      if (kind === 'severity' && !sv)
        throw new PbError('E_INPUT', `not a severity: ${s} (error, warning, info or success)`);
      if (sv)
        return { nodes: scope.filter((n) => severityOf(n.el) === sv[1].toLowerCase()), engine: 'severity' };
      // words=Textbox:"Email": the words-first route, written in a query.
      const wm = kind === 'words' ? /^words=(?:([^:"]+):)?"([\s\S]*)"$/.exec(s) : null;
      if (kind === 'words' && !wm)
        throw new PbError('E_INPUT', `not a words operand: ${s} (words=Textbox:"Email")`);
      if (wm) {
        const type = (wm[1] ?? 'element').trim();
        const cat = getCategory(type);
        if (!cat) throw new PbError('E_INPUT', `unknown element type "${type}" in ${s}`);
        const wq = wordsQueryFor(
          { exact: true, states: [], context: [], text: wm[2] },
          { ...cat, routes: cat.routes ?? ['on it'] },
          { human: mode === 'human', pictures: false },
        );
        const set = new Set(scope);
        const found = wq ? wordsFirst(wq, snapshotWordsEnv(snap)).found : [];
        return { nodes: els(found).filter((n) => set.has(n)), engine: 'words' };
      }
      if (kind !== 'desc')
        throw new PbError('E_INPUT', `a ${operandKind(s).label} operand does not run on a snapshot: ${s}`);
      return {
        nodes: matchDescription(
          snap,
          thingReader()(s),
          scope,
          all,
          mode === 'human',
          undefined,
          hints?.place,
        ),
        engine: 'description',
      };
    },
  };
}
