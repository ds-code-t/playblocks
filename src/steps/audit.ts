// Lighthouse audits: bundled with the Workbench, used by the Workbench
// and AI agents to see why a page is slow or hard to use. Never part of a saved test: an audit runs
// from the Workbench or an agent (this op), or in a sandbox run; plain Playwright runs never load
// Lighthouse (it is imported only here, when an audit is asked for).
import { mkdirSync, writeFileSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { join } from 'node:path';
import { detectBrowsers } from '../config/index.ts';
import { later, PbError, toldShort } from '../registry/index.ts';
import { AUDIT_CATEGORIES } from '../settings/index.ts';
import { toPosix } from '../paths/index.ts';
import { keptReport } from './maskshot.ts';

/** A free local port. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

/** Asked for by name. Absent from older Lighthouse builds, which say so instead of guessing. */
const AUDIT_OPT_IN = ['agentic-browsing'] as const;

const AUDIT_MODES = ['navigation', 'snapshot', 'timespan'] as const;
type AuditMode = (typeof AUDIT_MODES)[number];

const NAV_PROTOCOLS = new Set(['http:', 'https:', 'chrome:', 'chrome-extension:']);

/**
 * Which Lighthouse mode a URL uses. http(s), chrome and chrome-extension load as a navigation.
 * file: and about:blank are a snapshot of the page as it is. Asking for a navigation of those
 * is an input error that names snapshot mode.
 */
export function auditModeFor(url: string, requested?: string): AuditMode {
  const asked = requested?.trim().toLowerCase() ?? '';
  if (asked && !(AUDIT_MODES as readonly string[]).includes(asked))
    throw new PbError('E_INPUT', `no audit mode "${requested}"`, { candidates: [...AUDIT_MODES] });
  let protocol = '';
  try {
    protocol = new URL(url).protocol;
  } catch {
    protocol = '';
  }
  const navOk = NAV_PROTOCOLS.has(protocol);
  if (!asked) return navOk ? 'navigation' : 'snapshot';
  if (asked === 'navigation' && !navOk)
    throw new PbError('E_INPUT', `navigation audits web pages; this one is at "${url}"`, {
      possibleCause:
        'this may be because the page is not an http(s) page; snapshot mode audits the page as it is',
    });
  return asked as AuditMode;
}

interface AuditNode {
  selector: string;
  snippet?: string;
}

interface AuditSummary {
  url: string;
  mode: AuditMode;
  /** Scores from 0 to 100, per category. */
  scores: Record<string, number | null>;
  /** The main lab metrics, as Lighthouse shows them. */
  metrics: Record<string, string>;
  /** What to fix first: the failing audits that weigh most, with what Lighthouse measured. */
  fix: { category: string; title: string; value?: string; nodes?: AuditNode[] }[];
  /** The full report (HTML), to open in a browser. */
  report: string;
  /** A category this Lighthouse does not have, in plain words. */
  notes?: string[];
  ms: number;
}

interface LhAudit {
  title: string;
  score: number | null;
  scoreDisplayMode: string;
  displayValue?: string;
  details?: unknown;
}

interface LhResult {
  lhr: {
    finalDisplayedUrl?: string;
    categories: Record<string, { score: number | null; auditRefs: { id: string; weight: number }[] }>;
    audits: Record<string, LhAudit>;
  };
  report?: string | string[];
}

/** How many flagged nodes one failing audit keeps. The shipped default is 5. */
function flaggedCap(override?: number): number {
  return override && override > 0 ? Math.floor(override) : 5;
}

/** Selectors Lighthouse points at, capped, from one audit's details. */
export function flaggedNodes(details: unknown, max = flaggedCap()): AuditNode[] {
  const out: AuditNode[] = [];
  const seen = new Set<string>();
  const walk = (v: unknown, depth: number) => {
    if (out.length >= max || depth > 8 || !v || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    const o = v as Record<string, unknown>;
    const node = o.node && typeof o.node === 'object' ? (o.node as Record<string, unknown>) : o;
    if (typeof node.selector === 'string' && node.selector && !seen.has(node.selector)) {
      seen.add(node.selector);
      const snippet = typeof node.snippet === 'string' ? toldShort(node.snippet, 200) : undefined;
      out.push({ selector: node.selector, ...(snippet ? { snippet } : {}) });
    }
    for (const x of Object.values(o)) if (x && typeof x === 'object') walk(x, depth + 1);
  };
  walk(details, 0);
  return out;
}

const CANCELLED = 'the call was cancelled (the client went away)';

function cancelled(): PbError {
  return new PbError('E_STATE', CANCELLED);
}

async function supportedCategories(): Promise<Set<string>> {
  const mod = (await later(() => import('lighthouse'))) as {
    defaultConfig?: { categories?: Record<string, unknown> };
  };
  const names = mod.defaultConfig?.categories ? Object.keys(mod.defaultConfig.categories) : [];
  return new Set(names.length ? names : AUDIT_CATEGORIES);
}

function summarise(
  r: LhResult,
  url: string,
  mode: AuditMode,
  cap: number,
  notes: string[],
  t0: number,
  cwd: string,
): AuditSummary {
  const { lhr } = r;
  const scores: Record<string, number | null> = {};
  const fix: AuditSummary['fix'] = [];
  for (const [id, c] of Object.entries(lhr.categories ?? {})) {
    scores[id] = c.score === null ? null : Math.round(c.score * 100);
    for (const ref of [...(c.auditRefs ?? [])].sort((a, b) => b.weight - a.weight)) {
      const a = lhr.audits[ref.id];
      if (!a || a.score === null || a.score >= 0.9 || a.scoreDisplayMode === 'informative') continue;
      if (fix.filter((f) => f.category === id).length >= 5) break;
      const nodes = flaggedNodes(a.details, cap);
      fix.push({
        category: id,
        title: a.title,
        ...(a.displayValue ? { value: a.displayValue } : {}),
        ...(nodes.length ? { nodes } : {}),
      });
    }
  }
  const metrics: Record<string, string> = {};
  for (const [id, label] of [
    ['first-contentful-paint', 'FCP'],
    ['largest-contentful-paint', 'LCP'],
    ['total-blocking-time', 'TBT'],
    ['cumulative-layout-shift', 'CLS'],
    ['speed-index', 'Speed Index'],
  ] as const)
    if (lhr.audits[id]?.displayValue) metrics[label] = lhr.audits[id].displayValue;
  const dir = join(cwd, '.playblocks', 'audits');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `audit-${new Date().toISOString().replace(/[:.]/g, '-')}.html`);
  const report = Array.isArray(r.report) ? r.report[0] : r.report;
  writeFileSync(file, keptReport(report ?? ''));
  return {
    url: lhr.finalDisplayedUrl ?? url,
    mode,
    scores,
    metrics,
    fix,
    report: toPosix(file.slice(cwd.length + 1)),
    ...(notes.length ? { notes } : {}),
    ms: Date.now() - t0,
  };
}

interface PuppeteerPage {
  url(): string;
  goto(url: string, opts?: { waitUntil?: 'domcontentloaded'; timeout?: number }): Promise<unknown>;
  setCookie(...cookies: { name: string; value: string; url?: string }[]): Promise<unknown>;
}

interface PuppeteerBrowser {
  pages(): Promise<PuppeteerPage[]>;
  newPage(): Promise<PuppeteerPage>;
  disconnect(): Promise<void>;
}

async function connectPuppeteer(port: number, signal?: AbortSignal): Promise<PuppeteerBrowser> {
  const puppeteer = (await later(() => import('puppeteer-core'))).default;
  let last: unknown;
  for (let i = 0; i < 25; i++) {
    if (signal?.aborted) throw cancelled();
    try {
      return (await puppeteer.connect({
        browserURL: `http://127.0.0.1:${port}`,
        defaultViewport: null,
      })) as unknown as PuppeteerBrowser;
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new PbError('E_STATE', `could not connect to the debugging port ${port}`, {
    possibleCause: 'the browser may have closed before Lighthouse attached',
    cause: last,
  });
}

async function pageAt(browser: PuppeteerBrowser, url: string, live: boolean): Promise<PuppeteerPage> {
  const pages = await browser.pages();
  const hit = pages.find((p) => p.url() === url);
  if (hit) return hit;
  if (live)
    throw new PbError('E_STATE', 'the session page is not at the URL being audited', {
      possibleCause: 'the page may have moved; open the URL in the session and audit again',
    });
  const page = await browser.newPage();
  return page;
}

/**
 * Audit a page with Lighthouse. Navigation is a fresh load of an http(s) page in a Chromium of
 * its own. Snapshot and timespan read the page as it is, which is how a file: or about:blank page
 * is audited. `--live` uses the session's own loopback debugging port and does not close it.
 */
export async function auditPage(
  url: string,
  opts: {
    categories?: string[];
    cookies?: { name: string; value: string }[];
    cwd: string;
    chromePath?: string;
    mode?: string;
    /** Flagged nodes kept per failing audit (default 5). */
    nodes?: number;
    /** Timespan length in milliseconds (default 1000). */
    ms?: number;
    /** The session's loopback debugging port. The browser is left open. */
    livePort?: number;
    signal?: AbortSignal;
  },
): Promise<AuditSummary> {
  const mode = auditModeFor(url, opts.mode);
  const asked = (opts.categories?.length ? opts.categories : [...AUDIT_CATEGORIES]).map((c) =>
    c.toLowerCase(),
  );
  const allowed = new Set<string>([...AUDIT_CATEGORIES, ...AUDIT_OPT_IN]);
  for (const c of asked)
    if (!allowed.has(c))
      throw new PbError('E_INPUT', `no audit category "${c}"`, {
        candidates: [...AUDIT_CATEGORIES, ...AUDIT_OPT_IN],
      });
  const have = await supportedCategories();
  const notes = asked.filter((c) => !have.has(c)).map((c) => `${c} is not supported by this Lighthouse`);
  const cats = asked.filter((c) => have.has(c));
  if (!cats.length)
    throw new PbError('E_INPUT', notes[0] ?? 'no audit category', {
      possibleCause: 'this Lighthouse may be older than the category (agentic-browsing needs a newer one)',
    });
  if (opts.signal?.aborted) throw cancelled();
  const t0 = Date.now();
  const cap = flaggedCap(opts.nodes);
  const cookie = (opts.cookies ?? []).map((c) => `${c.name}=${c.value}`).join('; ');
  const flags = {
    output: 'html' as const,
    logLevel: 'error' as const,
    onlyCategories: cats,
    disableStorageReset: true,
    ...(cookie ? { extraHeaders: { Cookie: cookie } } : {}),
  };
  const lh = await later(() => import('lighthouse'));

  // A live audit attaches to the session's browser and never closes it.
  if (opts.livePort) {
    const browser = await connectPuppeteer(opts.livePort, opts.signal);
    try {
      if (mode === 'navigation') {
        const r = (await lh.default(url, { ...flags, port: opts.livePort })) as unknown as
          | LhResult
          | undefined;
        if (!r?.lhr) throw new PbError('E_STATE', 'Lighthouse gave no result');
        return summarise(r, url, mode, cap, notes, t0, opts.cwd);
      }
      const page = await pageAt(browser, url, true);
      const r = await runOnPage(lh as unknown as LhRunner, page, mode, flags, opts.ms ?? 1000, opts.signal);
      return summarise(r, url, mode, cap, notes, t0, opts.cwd);
    } catch (e) {
      if (opts.signal?.aborted) throw cancelled();
      throw e;
    } finally {
      await browser.disconnect().catch(() => {});
    }
  }

  const port = await freePort();
  const { chromium } = await later(() => import('@playwright/test'));
  const found = detectBrowsers()[0];
  const browser = await chromium.launch({
    ...(opts.chromePath ? { executablePath: opts.chromePath } : found ? { executablePath: found.path } : {}),
    args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'],
  });
  const stop = () => void browser.close().catch(() => {});
  if (opts.signal) {
    if (opts.signal.aborted) {
      stop();
      throw cancelled();
    }
    opts.signal.addEventListener('abort', stop, { once: true });
  }
  try {
    let r: LhResult | undefined;
    if (mode === 'navigation') {
      r = (await lh.default(url, {
        port,
        output: 'html',
        logLevel: 'error',
        onlyCategories: cats,
        ...(cookie ? { extraHeaders: { Cookie: cookie } } : {}),
      })) as unknown as LhResult | undefined;
    } else {
      const connected = await connectPuppeteer(port, opts.signal);
      try {
        const page = await connected.newPage();
        if (opts.cookies?.length && /^https?:/.test(url))
          await page.setCookie(...opts.cookies.map((c) => ({ ...c, url }))).catch(() => {});
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
        r = await runOnPage(lh as unknown as LhRunner, page, mode, flags, opts.ms ?? 1000, opts.signal);
      } finally {
        await connected.disconnect().catch(() => {});
      }
    }
    if (opts.signal?.aborted) throw cancelled();
    if (!r?.lhr) throw new PbError('E_STATE', 'Lighthouse gave no result');
    return summarise(r, url, mode, cap, notes, t0, opts.cwd);
  } catch (e) {
    if (opts.signal?.aborted) throw cancelled();
    throw e;
  } finally {
    opts.signal?.removeEventListener('abort', stop);
    await browser.close().catch(() => {});
  }
}

interface LhRunner {
  snapshot: (page: PuppeteerPage, opts?: { flags?: Record<string, unknown> }) => Promise<unknown>;
  startTimespan: (
    page: PuppeteerPage,
    opts?: { flags?: Record<string, unknown> },
  ) => Promise<{ endTimespan: () => Promise<unknown> }>;
}

async function runOnPage(
  lh: LhRunner,
  page: PuppeteerPage,
  mode: AuditMode,
  flags: Record<string, unknown>,
  ms: number,
  signal?: AbortSignal,
): Promise<LhResult> {
  if (signal?.aborted) throw cancelled();
  if (mode === 'timespan') {
    const flow = await lh.startTimespan(page, { flags });
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, ms);
      const onAbort = () => {
        clearTimeout(t);
        reject(cancelled());
      };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });
    return (await flow.endTimespan()) as LhResult;
  }
  return (await lh.snapshot(page, { flags })) as LhResult;
}
