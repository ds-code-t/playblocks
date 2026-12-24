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
import { type Box, matchesInImage } from '../search-core/index.ts';
import { resize } from '../select/index.ts';
import { climbOf, costText, type Heap, type PhraseCost } from '../own/index.ts';
import { toldShort } from '../registry/index.ts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Entry } from './entries.ts';
import { saidOn, type ScreenWords } from './screen.ts';
import { decodePicture, type Pic, type ShotRow } from './shots.ts';
import { SIGN_NAMES, signsIn } from './signs.ts';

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
    /** A picture: a sign PlayBlocks knows (error-icon, warning-icon), at any size, or a file at its own, with a likeness. */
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

/**
 * A line of the log, or a failure's message, that says what the network said: PlayBlocks' own naming of the
 * cause, the error of a page that did not load, of a request or of a service call, by its code or its words.
 * What a step or a check quotes stands after a quotation mark, and is no word of the network's, but in the reply of
 * a call that came back with an error, as the log keeps it: a quoted text would have its marks escaped.
 */
const byNetwork = (kind: string, codes: string, words: string): string => {
  const asked = `\\w+\\.\\w+: (?:${words})`;
  return `/^(?:\\w*Error: )?(?:likely root cause \\(${kind}\\)|${asked}|[^"'\\n]*\\bnet::ERR_(?:${codes}))|\\{"status":0,"error":"${asked}/im`;
};

/** What says that a certificate, or the proxy, is what stopped the test: a signal and a possible cause alike. */
export const NETWORK_SAYS = {
  certificate: byNetwork(
    'certificate',
    'CERT_',
    'unable to (?:get local issuer|verify the first) certificate|self[- ]signed certificate|certificate has expired|Hostname\\/IP does not match',
  ),
  proxy: byNetwork('proxy', 'PROXY_|TUNNEL_CONNECTION_FAILED|UNEXPECTED_PROXY_AUTH', 'Proxy '),
};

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
    about:
      'A red error icon appeared on the screen: a circle, an octagon, a triangle or a diamond with a cross or an exclamation mark, 14 pixels or larger.',
    level: 'warn',
    on: { image: { builtin: 'error-icon' } },
  },
  'warning-icon': {
    example: 'A yellow warning triangle appears in a banner.',
    about:
      'A yellow or orange triangle or circle with an exclamation mark appeared on the screen, 14 pixels or larger.',
    level: 'info',
    on: { image: { builtin: 'warning-icon' } },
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
    example: 'A page does not load: "net::ERR_CERT_DATE_INVALID".',
    about:
      'A certificate problem (an untrusted issuer, a self-signed or expired certificate, a wrong host name).',
    level: 'error',
    on: { log: { text: NETWORK_SAYS.certificate } },
  },
  proxy: {
    example: 'A page does not load: "net::ERR_PROXY_CONNECTION_FAILED".',
    about: 'A proxy problem (unreachable, or it asked for a login).',
    level: 'error',
    on: { log: { text: NETWORK_SAYS.proxy } },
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
interface PlaceOf {
  (at: Moment): { url?: string; steps: string[] };
  /** Whether a signal was switched off there, by a block below the test's own or by a line. */
  off?(signal: string, at: Moment): boolean;
}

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
  const phrases = new Map<number, Entry[]>();
  for (const e of entries) if (e.k === 'phrase' && e.st) phrases.set(e.st, [...(phrases.get(e.st) ?? []), e]);
  const offIn = (e: Entry | undefined): string[] => (e?.d as { off?: string[] } | undefined)?.off ?? [];
  const everOff = entries.some((e) => offIn(e).length);
  /** Each phrase says which were off for it: the one that ran then, or the last of its step; a step with none is as the one around it. */
  const off = (signal: string, { st, t }: Moment): boolean => {
    if (!everOff) return false;
    for (let e = st ? steps.get(st) : undefined; e?.k === 'step'; e = e.p ? byId.get(e.p) : undefined) {
      const ran = phrases.get(e.st!);
      if (ran) return offIn(ran.find((p) => t !== undefined && t <= p.t) ?? ran.at(-1)).includes(signal);
    }
    return false;
  };
  const place = ({ st, t, url }: Moment) => {
    // With no time given, a step's end: what it left.
    const own = st ? steps.get(st) : undefined;
    const when = t ?? (own && own.t + (own.ms ?? 0));
    const said: string[] = [];
    for (let e = own; e?.k === 'step'; e = e.p ? byId.get(e.p) : undefined) said.push(e.msg);
    const last = when === undefined ? pages.at(-1) : (pages.findLast((p) => p.t <= when) ?? pages[0]);
    const on = url ?? last?.url;
    return { steps: said, ...(on ? { url: on } : {}) };
  };
  return Object.assign(place, { off });
}

/** Whether a signal is looked for at a moment: not where it was switched off, and by its `where`. */
export function lookedForAt(name: string, s: SignalDef, at: Moment, places?: PlaceOf): boolean {
  if (places?.off?.(name, at)) return false;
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
      if (!m || !lookedForAt(name, s, e, places)) continue;
      out.push({
        sig: name,
        src: 'log',
        ...(e.st ? { st: e.st } : {}),
        at: `e${e.id}`,
        m: toldShort(m, 120),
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
        if (!lookedForAt(sig, s, { st, t, ...(page ? { url: page } : {}) }, places)) continue;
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
    if (!lookedForAt(sig, s, {}, places)) continue;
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
      if (!said || !lookedForAt(name, s, p, places)) continue;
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

/** A picture a signal names by its file, from the project's folder. */
function pictureIn(file: string): Pic | undefined {
  try {
    return decodePicture(readFileSync(resolve(file)));
  } catch {
    return undefined;
  }
}

type Finder = (p: Pic, regions: Box[], likeness?: number) => { box: Box; score: number }[];

/** How a signal's picture is looked for: a sign at any size, or a file's picture as it is. */
function finderOf(im: NonNullable<SignalDef['on']['image']>): Finder | undefined {
  if (im.builtin)
    return SIGN_NAMES.includes(im.builtin)
      ? (p, at, least) => signsIn(p, im.builtin as string, at, least)
      : undefined;
  const file = im.file ? pictureIn(im.file) : undefined;
  return file && ((p, at, least) => matchesInImage(p, file, at, least));
}

/**
 * A picture as it is looked through: in the page's pixels, as a live look is, so that a sign is as large in
 * the one as in the other whatever screen it was taken on.
 */
function inPagePixels(load: (img: string) => Pic | undefined): (r: ShotRow) => Pic | undefined {
  const made = new Map<string, Pic | undefined>();
  return (r) => {
    const { density: k } = r;
    if (!k) return load(r.img);
    if (!made.has(r.img)) {
      const p = load(r.img);
      made.set(r.img, p && (resize(p, Math.round(p.width / k), Math.round(p.height / k)) as Pic));
    }
    return made.get(r.img);
  };
}

/** Picture matches: over the changed areas of new pictures only, and the blank screen. */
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
  const picture = inPagePixels(load);
  for (const [name, s] of Object.entries(signals)) {
    if (s.on.blank) {
      for (let i = 1; i < shots.length; i++) {
        const r = shots[i];
        if (r.same || !lookedForAt(name, s, { st: r.st, t: r.at }, places)) continue;
        const p = picture(r);
        if (p && blankShare(p) >= s.on.blank) {
          out.push({ sig: name, src: 'blank', st: r.st, img: `img:${r.img}`, m: 'blank screen', scan });
          break;
        }
      }
      continue;
    }
    const im = s.on.image;
    if (!im) continue;
    const find = finderOf(im);
    if (!find) {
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
      if (r.same || !lookedForAt(name, s, { st: r.st, t: r.at }, places)) continue;
      const p = picture(r);
      if (!p) continue;
      const k = r.density ?? 1;
      const areas: Box[] =
        r.boxes?.length && r !== shots[0]
          ? r.boxes
              .map((b) => b.map((v) => v / k))
              .map(([x, y, w, h]) => [Math.max(0, x - 16), Math.max(0, y - 16), w + 32, h + 32])
          : [[0, 0, p.width, p.height]];
      for (const a of areas) {
        const hit = find(p, [a], im.likeness)[0];
        if (hit) {
          out.push({
            sig: name,
            src: 'image',
            st: r.st,
            img: `img:${r.img}`,
            box: hit.box.map((v) => Math.round(v * k)) as Box,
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
