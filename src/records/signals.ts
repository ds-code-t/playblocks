// Signals: one registry of things to flag,
// matched as on-screen text, on-screen pictures (a picture or a crop), under-the-hood log
// matches (an error code, class or message, at any level), or what PlayBlocks itself cost the test
// (the module `own`). PlayBlocks ships universal defaults; a
// project adds or removes signals through blocks, with the usual inheritance (setting `signals`).
// Signals are passive: scanned after the attempt or later, never slowing a test, never changing
// what it does. A hit is a log entry of kind "signal" pointing at a place. Triggers are separate:
// a trigger may react to a signal, a signal alone never acts.
//
// Pure matching here; the reporter scans and writes `signals.jsonl` (records/evidence.ts).
import { climbOf, costText, type Heap, type PhraseCost } from '../own/index.ts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Entry } from './entries.ts';
import { saidOn, type ScreenWords } from './screen.ts';
import { decodePicture, type Pic, type ShotRow } from './shots.ts';

export interface SignalDef {
  /** For people and agents: what it means and where to look first. */
  about: string;
  /** What it catches, as a person would see it. */
  example?: string;
  /** For sorting and colour only; a signal never fails a test. */
  level?: 'info' | 'warn' | 'error';
  on: {
    /** On-screen text, by a signal's own marks: "with its capitals", 'in any case', plain words in any case, /regex/. */
    text?: string[];
    /** A picture: a built-in name (red-cross, warning-triangle, broken-image) or a file, with a likeness. */
    image?: { builtin?: string; file?: string; likeness?: number };
    /** A blank screen: one colour over this share of the picture (not the first step). A page with a heading and a button is over 0.99 white. */
    blank?: number;
    /** Log matches: source, level, status (">=500"), text (the same marks). */
    log?: { source?: string; level?: string; status?: string; text?: string; kind?: string };
    /**
     * PlayBlocks' own cost: its work in one phrase past so many ms, or past the step's budget
     * (`budget`: the capture recipe's), at most once a page; or its memory climbing by more than so
     * many MB in all, over so many stretches in a row (a test, or 50 phrases of a long one).
     */
    own?: OwnMatch;
  };
  /**
   * Only on a page whose address has this, only in a step whose words have it (its own or those of a
   * step around it), each written as `text` is. Where neither can be told, it is not flagged.
   */
  where?: { url?: string; step?: string };
}

type OwnMatch = { ms: number | 'budget' } | { climbs: number; stretches?: number };

/** How many stretches in a row memory climbs over, where a signal does not say. */
const STRETCHES = 3;

export type SignalMap = Record<string, SignalDef | 'off'>;

/** PlayBlocks' universal signals (a built-in definition: referenced, copied to change). */
export const DEFAULT_SIGNALS: Record<string, SignalDef> = {
  'page-not-found': {
    example: 'The page shows "Page not found".',
    about: 'The page said it was not found (404). A link or address is wrong, or the item was removed.',
    level: 'error',
    on: { text: ["'page not found'", "'404 not found'"] },
  },
  'server-error-page': {
    example: 'The page shows "Internal Server Error".',
    about: 'The page showed a server error (500). Look at failed requests around this step.',
    level: 'error',
    on: { text: ["'internal server error'", "'500 internal'"] },
  },
  'something-went-wrong': {
    example: 'The page shows "Something went wrong".',
    about:
      'The page showed a general error message. The app hit an error it did not explain; look at failed requests and page errors around this step first.',
    level: 'error',
    on: {
      text: ["'something went wrong'", "'an unexpected error'", "'an error occurred'", "'unexpected error'"],
    },
  },
  'try-again-later': {
    example: 'The page shows "Service unavailable, try again later".',
    about: 'The page asked to try again later: a service was busy or down.',
    level: 'warn',
    on: { text: ["'try again later'", "'service unavailable'"] },
  },
  'access-denied': {
    example: 'The page shows "Access denied".',
    about: 'The page refused access. The user lacks a right, or a login did not take.',
    level: 'warn',
    on: { text: ["'access denied'", "'forbidden'", "'not authorized'", "'not authorised'"] },
  },
  'session-expired': {
    example: 'The page shows "Your session expired, please sign in again".',
    about: 'The session ended: the user was logged out. A timeout or a login shared between tests.',
    level: 'warn',
    on: { text: ["'session expired'", "'you have been logged out'", "'please sign in again'"] },
  },
  'browser-error-page': {
    example: 'Chrome shows "This site can\'t be reached" (ERR_CONNECTION_REFUSED).',
    about: 'The browser could not reach the site (its own error page). Network, proxy or address.',
    level: 'error',
    on: { text: ["'this site can’t be reached'", "'this site can't be reached'", '/ERR_[A-Z_]{4,}/'] },
  },
  'red-error-icon': {
    example: 'A red circle with a white cross appears beside a field.',
    about: 'A red error icon (a circle with a cross) appeared on the screen.',
    level: 'warn',
    on: { image: { builtin: 'red-cross', likeness: 0.8 } },
  },
  'warning-icon': {
    example: 'A yellow warning triangle appears in a banner.',
    about: 'A warning triangle appeared on the screen.',
    level: 'info',
    on: { image: { builtin: 'warning-triangle', likeness: 0.8 } },
  },
  'blank-screen': {
    example: 'After a click the screen stays plain white.',
    about:
      'The screen was blank (one colour, with nothing on it) after the first step: the page did not draw.',
    level: 'warn',
    // Less than a word of two letters in a small window.
    on: { blank: 0.99995 },
  },
  'page-error': {
    example: 'The page throws "TypeError: cart is undefined" and nothing catches it.',
    about: 'The page threw an error nobody caught (in its own scripts).',
    level: 'error',
    on: { log: { source: 'pageerror' } },
  },
  'console-error': {
    example: 'The console shows "Failed to load resource".',
    about: "The page logged an error to the browser's console.",
    level: 'warn',
    on: { log: { source: 'console', level: 'error' } },
  },
  'server-5xx': {
    example: 'POST /api/orders answers 503.',
    about: 'A request to the server failed with a 5xx status.',
    level: 'error',
    on: { log: { source: 'net', status: '>=500' } },
  },
  'client-4xx': {
    example: 'GET /api/orders/42 answers 404.',
    about: 'A request was refused with a 4xx status (missing, not allowed, bad input).',
    level: 'info',
    on: { log: { source: 'net', status: '>=400' } },
  },
  certificate: {
    example: 'The log says "unable to get local issuer certificate".',
    about:
      'A certificate problem (an untrusted issuer, a self-signed or expired certificate, a wrong host name).',
    level: 'error',
    on: {
      log: {
        text: '/likely root cause \\(certificate\\)|unable to get local issuer certificate|self[- ]signed certificate|certificate has expired|ERR_CERT_|ERR_TLS_CERT/i',
      },
    },
  },
  proxy: {
    example: 'The log says "407 Proxy Authentication Required".',
    about: 'A proxy problem (unreachable, or it asked for a login).',
    level: 'error',
    on: {
      log: {
        text: '/likely root cause \\(proxy\\)|ERR_PROXY_|ERR_TUNNEL_CONNECTION_FAILED|Proxy Authentication Required/i',
      },
    },
  },
  'playblocks-slow': {
    example: "A click on a page of 3,000 rows takes 1,009 ms of PlayBlocks' own work.",
    about:
      "PlayBlocks' own work in one phrase took longer than the step's budget. The app did nothing wrong: the page may be very big, or the browser far away. `runs.own` says where the time went.",
    level: 'info',
    on: { own: { ms: 'budget' } },
  },
  'playblocks-memory': {
    example: 'A full collection leaves 66, 88, 110, then 131 MB from one test to the next.',
    about:
      "The test process holds on to more memory from one test to the next, so a long run may slow down or stop. It may be PlayBlocks, or something the tests keep; a profile (`timeline: { ownProfile: true }`) says which functions' it is.",
    level: 'warn',
    on: { own: { climbs: 50, stretches: STRETCHES } },
  },
};

/** Settings for scanning (setting `signalScan`). */
export interface SignalScan {
  /** Scan passed tests at the end of each attempt (end), or only in a later scan (later, default). */
  passed: 'end' | 'later';
  /** Time a scan of one failed test may take, cheapest first; past it, what was not checked is said. */
  budgetMs: number;
}

export const SIGNAL_SCAN_DEFAULTS: SignalScan = { passed: 'later', budgetMs: 2000 };

/** The signals in force: the defaults, then each map in order (a later one adds, replaces or switches off). */
export function effectiveSignals(...maps: (SignalMap | undefined)[]): Record<string, SignalDef> {
  const out: Record<string, SignalDef | 'off'> = { ...DEFAULT_SIGNALS };
  for (const m of maps) if (m) for (const [k, v] of Object.entries(m)) out[k] = v;
  return Object.fromEntries(Object.entries(out).filter((e): e is [string, SignalDef] => e[1] !== 'off'));
}

/**
 * A signal's own marks for a text, which are not a step's: "with its capitals", 'in any case',
 * /regex/flags, and plain words in any case; each anywhere in the text.
 */
export function textMatcher(pattern: string): (s: string) => string | undefined {
  const p = pattern.trim();
  const rx = /^\/(.+)\/([a-z]*)$/s.exec(p);
  if (rx) {
    const re = new RegExp(rx[1], rx[2].replace('g', ''));
    return (s) => re.exec(s)?.[0];
  }
  if (p.startsWith('"') && p.endsWith('"') && p.length > 1) {
    const t = p.slice(1, -1);
    return (s) => (s.includes(t) ? t : undefined);
  }
  const t = (p.startsWith("'") && p.endsWith("'") ? p.slice(1, -1) : p).toLowerCase();
  return (s) => {
    const i = s.toLowerCase().indexOf(t);
    return i >= 0 ? s.slice(i, i + t.length) : undefined;
  };
}

function statusOk(cond: string, status: unknown): boolean {
  const n = typeof status === 'number' ? status : Number(/\b([1-5]\d\d)\b/.exec(String(status ?? ''))?.[1]);
  if (!n) return false;
  const m = /^(>=|<=|>|<|=)?\s*(\d+)$/.exec(cond.trim());
  if (!m) return false;
  const v = Number(m[2]);
  switch (m[1] ?? '=') {
    case '>=':
      return n >= v;
    case '<=':
      return n <= v;
    case '>':
      return n > v;
    case '<':
      return n < v;
    default:
      return n === v;
  }
}

/** A moment of a test: its step's number, the time (ms from its start), and the page's address where it is known. */
interface Moment {
  st?: number;
  t?: number;
  url?: string;
}

/** The address of the page and the words of the step, and of those around it, at a moment of a test. */
type PlaceOf = (at: Moment) => { url?: string; steps: string[] };

/** Where a test was, from its log: the page each phrase ran on and each page kept, and its steps. */
export function placesOf(entries: Entry[]): PlaceOf {
  const steps = new Map(entries.filter((e) => e.st && e.k === 'step').map((e) => [e.st!, e]));
  const byId = new Map(entries.map((e) => [e.id, e]));
  const pages: { t: number; url: string }[] = [];
  for (const e of entries) {
    const d = e.d as { url?: unknown; own?: { page?: string } } | undefined;
    const url = e.k === 'phrase' ? d?.own?.page : e.k === 'frame' || e.k === 'dom' ? d?.url : undefined;
    if (typeof url === 'string') pages.push({ t: e.t, url });
  }
  pages.sort((a, b) => a.t - b.t);
  return ({ st, t, url }) => {
    // With no time given, a step's end: what it left.
    const own = st ? steps.get(st) : undefined;
    const when = t ?? (own && own.t + (own.ms ?? 0));
    const said: string[] = [];
    for (let e = own; e?.k === 'step'; e = e.p ? byId.get(e.p) : undefined) said.push(e.msg);
    const last = when === undefined ? pages.at(-1) : (pages.findLast((p) => p.t <= when) ?? pages[0]);
    const on = url ?? last?.url;
    return { steps: said, ...(on ? { url: on } : {}) };
  };
}

/** Whether a signal is looked for at a moment, by its `where`. */
export function lookedForAt(s: SignalDef, at: Moment, places?: PlaceOf): boolean {
  if (!s.where) return true;
  const { url, step } = s.where;
  const here = places?.(at) ?? { steps: [], ...(at.url ? { url: at.url } : {}) };
  return (
    (url === undefined || (here.url !== undefined && textMatcher(url)(here.url) !== undefined)) &&
    (step === undefined || here.steps.some((words) => textMatcher(step)(words) !== undefined))
  );
}

/** What is wrong with the form of a signal's `where`, if anything. */
export function whereProblem(where: unknown): string | undefined {
  const w = (where && typeof where === 'object' ? where : {}) as Record<string, unknown>;
  const said = Object.entries(w);
  if (said.length && said.every(([k, v]) => (k === 'url' || k === 'step') && typeof v === 'string' && v))
    return undefined;
  return "where is { url: words of the page's address, step: words of the step }, one or both";
}

export interface Hit {
  /** g1, g2, ... per attempt. */
  id?: string;
  sig: string;
  /** text, image, blank, log, own. */
  src: string;
  /** The step (or the range of steps a shared picture covers). */
  st?: number | [number, number];
  /** The entry the evidence belongs to. */
  at?: string;
  img?: string;
  box?: [number, number, number, number];
  /** What matched. */
  m: string;
  /** The words stood out of the window: a person had to scroll to them. */
  beyond?: true;
  t?: number;
  /** When it was found: end (the attempt ended), later (a later scan), live (a trigger). */
  scan: 'end' | 'later' | 'live';
}

/** Log matches over the entries (the cheapest kind). */
export function scanLog(
  signals: Record<string, SignalDef>,
  entries: Entry[],
  scan: Hit['scan'],
  places?: PlaceOf,
): Hit[] {
  const out: Hit[] = [];
  for (const [name, s] of Object.entries(signals)) {
    const l = s.on.log;
    if (!l) continue;
    const tm = l.text ? textMatcher(l.text) : undefined;
    for (const e of entries) {
      if (l.source && (e.src ?? (e.k === 'error' ? 'pb' : e.k)) !== l.source && e.k !== l.source) continue;
      if (l.kind && e.k !== l.kind) continue;
      if (l.level && (e.lvl ?? 'info') !== l.level) continue;
      if (l.status && !statusOk(l.status, (e.d as { status?: unknown } | undefined)?.status ?? e.msg))
        continue;
      const m = tm ? tm(`${e.msg} ${JSON.stringify(e.d ?? '')}`) : e.msg;
      if (!m || !lookedForAt(s, e, places)) continue;
      out.push({
        sig: name,
        src: 'log',
        ...(e.st ? { st: e.st } : {}),
        at: `e${e.id}`,
        m: m.slice(0, 120),
        t: e.t,
        scan,
      });
      break; // the first place is what matters; later hits are counted by later scans
    }
  }
  return out;
}

/**
 * What PlayBlocks itself cost, against the signals on it: a run's numbers from its log (`runCost`)
 * after the test, or the running test's (`costsNow`) at the end of a step. A slow phrase counts once
 * a page. The numbers are at hand, so nothing is read for it.
 */
export function scanOwn(
  signals: Record<string, SignalDef>,
  cost: { phrases: PhraseCost[] } & Heap,
  scan: Hit['scan'],
  places?: PlaceOf,
): Hit[] {
  const out: Hit[] = [];
  for (const [sig, s] of Object.entries(signals)) {
    const on = s.on.own;
    if (!on) continue;
    if ('ms' in on) {
      const pages = new Set<string | undefined>();
      for (const { own, page, st, e, t } of cost.phrases) {
        if (pages.has(page) || !(on.ms === 'budget' ? own.over : own.ms > on.ms)) continue;
        if (!lookedForAt(s, { st, t, ...(page ? { url: page } : {}) }, places)) continue;
        pages.add(page);
        out.push({
          sig,
          src: 'own',
          ...(st ? { st } : {}),
          ...(e ? { at: `e${e}` } : {}),
          m: costText(own),
          ...(t !== undefined ? { t } : {}),
          scan,
        });
      }
      continue;
    }
    const { lows, bytes } = climbOf(cost);
    if (lows.length <= (on.stretches ?? STRETCHES) || bytes <= on.climbs * 1_000_000) continue;
    if (!lookedForAt(s, {}, places)) continue;
    const mb = (n: number) => Math.round(n / 1_000_000);
    out.push({
      sig,
      src: 'own',
      m: `a full collection leaves ${mb(bytes)} MB more after ${lows.length - 1} stretches: ${lows.map(mb).join(', ')} MB`,
      scan,
    });
  }
  return out;
}

/** What is wrong with the form of a signal on PlayBlocks' own cost, if anything. */
export function ownMatchProblem(own: unknown): string | undefined {
  const o = (typeof own === 'object' ? own : null) as Record<string, unknown> | null;
  const over = (v: unknown) => typeof v === 'number' && v > 0;
  const said = Object.keys(o ?? {})
    .sort()
    .join();
  if (said === 'ms' && (o?.ms === 'budget' || over(o?.ms))) return undefined;
  if (
    /^climbs(,stretches)?$/.test(said) &&
    over(o?.climbs) &&
    (o?.stretches === undefined || over(o.stretches))
  )
    return undefined;
  return "own is { ms: a number, or 'budget' } or { climbs: MB, stretches: a number }";
}

/** Text matches over what a person read on each page the run kept. */
export function scanText(
  signals: Record<string, SignalDef>,
  pages: ScreenWords[],
  scan: Hit['scan'],
  places?: PlaceOf,
): Hit[] {
  const out: Hit[] = [];
  for (const [name, s] of Object.entries(signals)) {
    if (!s.on.text?.length) continue;
    const ms = s.on.text.map(textMatcher);
    for (const p of pages) {
      const said = saidOn(p, (s) => ms.map((f) => f(s)).find(Boolean));
      if (!said || !lookedForAt(s, p, places)) continue;
      out.push({
        sig: name,
        src: 'text',
        ...(p.st ? { st: p.st } : {}),
        ...(p.at ? { at: p.at } : {}),
        m: said.m,
        ...(said.beyond ? { beyond: true as const } : {}),
        ...(p.t !== undefined ? { t: p.t } : {}),
        scan,
      });
      break;
    }
  }
  return out;
}

/** The share of a picture in its most common colour, every dot counted (coarse: 32 levels per channel). */
function blankShare(p: Pic): number {
  const counts = new Map<number, number>();
  let n = 0;
  for (let i = 0; i < p.data.length; i += 4) {
    const k = ((p.data[i] >> 3) << 10) | ((p.data[i + 1] >> 3) << 5) | (p.data[i + 2] >> 3);
    counts.set(k, (counts.get(k) ?? 0) + 1);
    n++;
  }
  return n ? Math.max(...counts.values()) / n : 0;
}

/** A built-in icon, drawn at 16 by 16 (shipped as code, not files). */
export function builtinIcon(name: string): Pic | undefined {
  const w = 16;
  const h = 16;
  const data = new Uint8Array(w * h * 4).fill(255);
  const set = (x: number, y: number, r: number, g: number, b: number) => {
    const i = (y * w + x) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  };
  if (name === 'red-cross') {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (d <= 7.5) set(x, y, 211, 47, 47);
        if (d <= 6 && (Math.abs(x - y) <= 1 || Math.abs(x + y - 15) <= 1)) set(x, y, 255, 255, 255);
      }
    return { width: w, height: h, data };
  }
  if (name === 'warning-triangle') {
    for (let y = 1; y < h; y++)
      for (let x = 0; x < w; x++) if (Math.abs(x - 7.5) <= (y * 7.5) / 15) set(x, y, 240, 160, 0);
    for (let y = 5; y < 11; y++) set(7, y, 0, 0, 0);
    set(7, 13, 0, 0, 0);
    return { width: w, height: h, data };
  }
  if (name === 'broken-image') {
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++)
        if (x === 1 || y === 1 || x === w - 2 || y === h - 2) set(x, y, 128, 128, 128);
    for (let x = 3; x < 13; x++) set(x, 10 - Math.abs(x - 8), 76, 175, 80);
    return { width: w, height: h, data };
  }
  return undefined;
}

function crop(p: Pic, a: [number, number, number, number]): Pic {
  const x0 = Math.max(0, Math.floor(a[0]));
  const y0 = Math.max(0, Math.floor(a[1]));
  const w = Math.max(1, Math.min(p.width - x0, Math.ceil(a[2])));
  const h = Math.max(1, Math.min(p.height - y0, Math.ceil(a[3])));
  const data = new Uint8Array(w * h * 4);
  for (let r = 0; r < h; r++)
    data.set(p.data.subarray(((y0 + r) * p.width + x0) * 4, ((y0 + r) * p.width + x0 + w) * 4), r * w * 4);
  return { width: w, height: h, data };
}

/** Grey levels of a picture region, scaled to w by h (for correlation). */
function greyScaled(
  p: Pic,
  x: number,
  y: number,
  rw: number,
  rh: number,
  w: number,
  h: number,
): Float64Array {
  const out = new Float64Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const sx = Math.min(p.width - 1, Math.floor(x + (i * rw) / w));
      const sy = Math.min(p.height - 1, Math.floor(y + (j * rh) / h));
      const k = (sy * p.width + sx) * 4;
      out[j * w + i] = 0.299 * p.data[k] + 0.587 * p.data[k + 1] + 0.114 * p.data[k + 2];
    }
  return out;
}

/**
 * Find a template in a picture (a patch, usually): normalized correlation at the template's own
 * size over a stride of a quarter of it. Returns the best place when it is at least the likeness.
 */
function findTemplate(
  p: Pic,
  t: Pic,
  likeness = 0.8,
): { box: [number, number, number, number]; score: number } | undefined {
  if (p.width < t.width || p.height < t.height) return undefined;
  const tg = greyScaled(t, 0, 0, t.width, t.height, t.width, t.height);
  let tm = 0;
  for (const v of tg) tm += v;
  tm /= tg.length;
  let tv = 0;
  for (let i = 0; i < tg.length; i++) {
    tg[i] -= tm;
    tv += tg[i] * tg[i];
  }
  if (!tv) return undefined;
  const pg = greyScaled(p, 0, 0, p.width, p.height, p.width, p.height);
  const step = Math.max(1, Math.floor(Math.min(t.width, t.height) / 4));
  let best: { box: [number, number, number, number]; score: number } | undefined;
  for (let y = 0; y + t.height <= p.height; y += step)
    for (let x = 0; x + t.width <= p.width; x += step) {
      let m = 0;
      for (let j = 0; j < t.height; j++) {
        const o = (y + j) * p.width + x;
        for (let i = 0; i < t.width; i++) m += pg[o + i];
      }
      m /= tg.length;
      let num = 0;
      let pv = 0;
      for (let j = 0; j < t.height; j++) {
        const o = (y + j) * p.width + x;
        for (let i = 0; i < t.width; i++) {
          const d = pg[o + i] - m;
          num += d * tg[j * t.width + i];
          pv += d * d;
        }
      }
      const sc = pv ? num / Math.sqrt(pv * tv) : 0;
      if (!best || sc > best.score) best = { box: [x, y, t.width, t.height], score: sc };
    }
  return best && best.score >= likeness ? best : undefined;
}

/** A picture a signal names by its file, from the project's folder. */
function pictureIn(file: string): Pic | undefined {
  try {
    return decodePicture(readFileSync(resolve(file)));
  } catch {
    return undefined;
  }
}

/** Picture matches: templates over the changed areas of new pictures only, and the blank screen. */
export function scanPictures(
  signals: Record<string, SignalDef>,
  shots: ShotRow[],
  load: (img: string) => Pic | undefined,
  scan: Hit['scan'],
  deadline = Number.POSITIVE_INFINITY,
  places?: PlaceOf,
): { hits: Hit[]; notChecked: string[] } {
  const out: Hit[] = [];
  const notChecked: string[] = [];
  for (const [name, s] of Object.entries(signals)) {
    if (s.on.blank) {
      for (let i = 1; i < shots.length; i++) {
        const r = shots[i];
        if (r.same || !lookedForAt(s, { st: r.st, t: r.at }, places)) continue;
        const p = load(r.img);
        if (p && blankShare(p) >= s.on.blank) {
          out.push({ sig: name, src: 'blank', st: r.st, img: `img:${r.img}`, m: 'blank screen', scan });
          break;
        }
      }
      continue;
    }
    const im = s.on.image;
    if (!im) continue;
    const t = im.builtin ? builtinIcon(im.builtin) : im.file ? pictureIn(im.file) : undefined;
    if (!t) {
      notChecked.push(`${name} (no picture)`);
      continue;
    }
    let found = false;
    for (const r of shots) {
      if (Date.now() > deadline) {
        notChecked.push(`${name} (budget)`);
        break;
      }
      // Only what changed is searched: the changed boxes of a new picture (grown a little), or
      // the whole first picture.
      if (r.same || !lookedForAt(s, { st: r.st, t: r.at }, places)) continue;
      const p = load(r.img);
      if (!p) continue;
      const areas: [number, number, number, number][] =
        r.boxes?.length && r !== shots[0]
          ? r.boxes.map((b) => [Math.max(0, b[0] - 16), Math.max(0, b[1] - 16), b[2] + 32, b[3] + 32])
          : [[0, 0, p.width, p.height]];
      for (const a of areas) {
        const part = a[0] === 0 && a[1] === 0 && a[2] >= p.width && a[3] >= p.height ? p : crop(p, a);
        const hit = findTemplate(part, t, im.likeness ?? 0.8);
        if (hit) {
          out.push({
            sig: name,
            src: 'image',
            st: r.st,
            img: `img:${r.img}`,
            box: [hit.box[0] + a[0], hit.box[1] + a[1], hit.box[2], hit.box[3]],
            m: `${im.builtin ?? im.file} (${Math.round(hit.score * 100)}%)`,
            scan,
          });
          found = true;
          break;
        }
      }
      if (found) break;
    }
  }
  return { hits: out, notChecked };
}
