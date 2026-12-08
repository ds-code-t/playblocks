// Lighthouse audits (Dan, 2026-12-03, locked): bundled with the Workbench, used by the Workbench
// and AI agents to see why a page is slow or hard to use. Never part of a saved test: an audit runs
// from the Workbench or an agent (this op), or in a sandbox run; plain Playwright runs never load
// Lighthouse (it is imported only here, when an audit is asked for).
import { mkdirSync, writeFileSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { join } from 'node:path';
import { detectBrowsers } from '../config/index.ts';
import { PbError } from '../registry/index.ts';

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

export const AUDIT_CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'] as const;

export interface AuditSummary {
  url: string;
  /** Scores from 0 to 100, per category. */
  scores: Record<string, number | null>;
  /** The main lab metrics, as Lighthouse shows them. */
  metrics: Record<string, string>;
  /** What to fix first: the failing audits that weigh most, with what Lighthouse measured. */
  fix: { category: string; title: string; value?: string }[];
  /** The full report (HTML), to open in a browser. */
  report: string;
  ms: number;
}

interface LhResult {
  lhr: {
    finalDisplayedUrl?: string;
    categories: Record<string, { score: number | null; auditRefs: { id: string; weight: number }[] }>;
    audits: Record<
      string,
      { title: string; score: number | null; scoreDisplayMode: string; displayValue?: string }
    >;
  };
  report: string | string[];
}

/**
 * Audit a page with Lighthouse in a Chromium of its own (it needs a debugging port), with the
 * session's cookies so a signed-in page audits as signed in.
 */
export async function auditPage(
  url: string,
  opts: {
    categories?: string[];
    cookies?: { name: string; value: string }[];
    cwd: string;
    chromePath?: string;
  },
): Promise<AuditSummary> {
  if (!/^https?:/.test(url))
    throw new PbError('E_INPUT', `Lighthouse audits web pages; this one is at "${url}"`, {
      possibleCause: 'this may be because the page is not an http(s) page',
    });
  const cats = (opts.categories?.length ? opts.categories : [...AUDIT_CATEGORIES]).map((c) =>
    c.toLowerCase(),
  );
  for (const c of cats)
    if (!(AUDIT_CATEGORIES as readonly string[]).includes(c))
      throw new PbError('E_INPUT', `no audit category "${c}"`, { candidates: [...AUDIT_CATEGORIES] });
  const t0 = Date.now();
  const [{ default: lighthouse }, { chromium }] = await Promise.all([
    import('lighthouse'),
    import('@playwright/test'),
  ]);
  // Playwright starts the browser (the same way on every system); a debugging port of our own lets
  // Lighthouse in.
  const port = await freePort();
  // An installed Chrome or Edge when there is one (as the rest of PlayBlocks does), else Playwright's Chromium.
  const found = detectBrowsers()[0];
  const browser = await chromium.launch({
    ...(opts.chromePath ? { executablePath: opts.chromePath } : found ? { executablePath: found.path } : {}),
    args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'],
  });
  try {
    const cookie = (opts.cookies ?? []).map((c) => `${c.name}=${c.value}`).join('; ');
    const r = (await lighthouse(url, {
      port,
      output: 'html',
      logLevel: 'error',
      onlyCategories: cats,
      ...(cookie ? { extraHeaders: { Cookie: cookie } } : {}),
    })) as unknown as LhResult | undefined;
    if (!r) throw new PbError('E_STATE', 'Lighthouse gave no result');
    const { lhr } = r;
    const scores: Record<string, number | null> = {};
    const fix: AuditSummary['fix'] = [];
    for (const [id, c] of Object.entries(lhr.categories)) {
      scores[id] = c.score === null ? null : Math.round(c.score * 100);
      for (const ref of [...c.auditRefs].sort((a, b) => b.weight - a.weight)) {
        const a = lhr.audits[ref.id];
        if (!a || a.score === null || a.score >= 0.9 || a.scoreDisplayMode === 'informative') continue;
        if (fix.filter((f) => f.category === id).length >= 5) break;
        fix.push({ category: id, title: a.title, ...(a.displayValue ? { value: a.displayValue } : {}) });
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
      if (lhr.audits[id]?.displayValue) metrics[label] = lhr.audits[id].displayValue!;
    const dir = join(opts.cwd, '.playblocks', 'audits');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `audit-${new Date().toISOString().replace(/[:.]/g, '-')}.html`);
    writeFileSync(file, Array.isArray(r.report) ? r.report[0] : r.report);
    return {
      url: lhr.finalDisplayedUrl ?? url,
      scores,
      metrics,
      fix,
      report: file.slice(opts.cwd.length + 1).replaceAll('\\', '/'),
      ms: Date.now() - t0,
    };
  } finally {
    await browser.close();
  }
}
