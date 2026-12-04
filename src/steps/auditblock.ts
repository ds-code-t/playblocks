// The audit toggle (Dan, 2026-12-03, locked at 21:24; Phase 58; docs/proposals/diagnosis-hooks-audit.md).
// The cascading setting `audit` runs a Lighthouse timespan from the start of the block that switches
// it on to its end, covering the block's own steps and everything nested in it. Every moment of the
// test belongs to the innermost block that set `audit`: a nested block that switches it off, or on
// again for itself, pauses the outer audit, and the outer one goes on in a new part after it (Chrome
// allows only one performance trace at a time). At the block's end a Lighthouse snapshot audits the
// page as it stands (accessibility and SEO come only from that).
//
// Workbench runs only (principle 17): on a plain run nothing loads and nothing runs, so the setting
// is safe to save. Scores go to the run record and the report, never to steps.
import { writeFileSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { cdpPort } from '../config/index.ts';
import { currentScope, onScopeEnd, type Scope } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { runKind } from './hooks.ts';
import { pauseTrace, resumeTrace } from './recording.ts';
import { AUDIT_CATEGORIES, type AuditSetting, ownSettings } from './settings.ts';

type Cat = (typeof AUDIT_CATEGORIES)[number];
// Lighthouse's timespans measure only these; accessibility and SEO need the snapshot at the end.
const TIMESPAN_CATS: Cat[] = ['performance', 'best-practices'];

interface LhFlow {
  startTimespan(o: { name: string; onlyCategories?: string[] }): Promise<void>;
  endTimespan(): Promise<void>;
  snapshot(o: { name: string; onlyCategories?: string[] }): Promise<void>;
  createFlowResult(): Promise<{ steps: { name: string; lhr: LhResult }[] }>;
  generateReport(): Promise<string>;
}
interface LhResult {
  gatherMode: string;
  categories: Record<string, { score: number | null; auditRefs: { id: string; weight: number }[] }>;
  audits: Record<
    string,
    { title: string; score: number | null; scoreDisplayMode: string; displayValue?: string }
  >;
}

interface Segment {
  owner: Scope;
  name: string;
  cats: Cat[];
  snapshot: boolean;
  timespan: boolean;
}

interface TestAudits {
  page?: Page;
  flow?: LhFlow;
  disconnect?: () => Promise<void>;
  current?: Segment;
  parts: Map<Scope, number>;
  failed?: string;
  ended?: boolean;
}

const tests = new WeakMap<TestInfo, TestAudits>();

/**
 * Lighthouse's config for one part: it must not change the page under test (no throttling, no
 * screen emulation, no storage reset). Each part's categories are its own flags.
 */
function lhConfig() {
  return {
    extends: 'lighthouse:default',
    settings: {
      throttlingMethod: 'provided',
      screenEmulation: { disabled: true },
      formFactor: 'desktop',
      disableStorageReset: true,
    },
  };
}

/** The audit setting as one shape: off, or the categories and the end snapshot. */
export function auditOf(v: unknown): { on: boolean; cats: Cat[]; snapshot: boolean } {
  if (v === 'on') return { on: true, cats: [...AUDIT_CATEGORIES], snapshot: true };
  if (v && typeof v === 'object') {
    const a = v as AuditSetting;
    return {
      on: true,
      cats: a.categories?.length ? [...a.categories] : [...AUDIT_CATEGORIES],
      snapshot: a.snapshot ?? true,
    };
  }
  return { on: false, cats: [], snapshot: false };
}

/** The innermost scope that set `audit`, and what it set. */
function owner(scope: Scope): { scope: Scope; value: unknown } | undefined {
  for (let s: Scope | undefined = scope; s; s = s.parent) {
    const own = ownSettings(s);
    if (own && 'audit' in own) return { scope: s, value: own.audit };
  }
  return undefined;
}

const noted = new WeakSet<TestInfo>();

/**
 * Before each step: make the audit follow the block the step is in. Never throws; a problem ends
 * the test's audits and is noted in its record.
 */
export async function syncAudit(ti: TestInfo | undefined, page: Page | undefined): Promise<void> {
  if (!ti) return;
  const o = owner(currentScope());
  if (runKind() === 'plain') {
    if (o && auditOf(o.value).on && !noted.has(ti)) {
      noted.add(ti);
      recordEvent({ type: 'audit', status: 'skipped', reason: 'Workbench runs only; this is a plain run' });
    }
    return;
  }
  const t: TestAudits = tests.get(ti) ?? { parts: new Map() };
  tests.set(ti, t);
  if (t.failed || t.ended) return;
  if (t.current && t.current.owner === o?.scope) return;
  try {
    if (t.current) await endSegment(ti, t, false);
    if (!o) return;
    const a = auditOf(o.value);
    if (!a.on || !page) return;
    await startSegment(ti, t, o.scope, a, page);
  } catch (e) {
    t.failed = (e as Error).message.split('\n')[0];
    recordEvent({ type: 'audit', status: 'failed', reason: t.failed });
  }
}

async function connect(ti: TestInfo, t: TestAudits, page: Page): Promise<LhFlow> {
  if (t.flow && t.page === page) return t.flow;
  const port = cdpPort();
  if (!port) throw new Error("no debugging port for this worker's browser (Workbench runs give one)");
  const [{ default: puppeteer }, { startFlow }] = await Promise.all([
    import('puppeteer-core'),
    import('lighthouse'),
  ]);
  // The test's own tab: Playwright and Puppeteer each ask Chrome for its target id.
  const pw = await page.context().newCDPSession(page);
  const { targetInfo } = (await pw.send('Target.getTargetInfo')) as { targetInfo: { targetId: string } };
  await pw.detach();
  const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, defaultViewport: null });
  let ppPage: unknown;
  for (const target of browser.targets()) {
    if (target.type() !== 'page') continue;
    const c = await target.createCDPSession();
    const { targetInfo: info } = (await c.send('Target.getTargetInfo')) as {
      targetInfo: { targetId: string };
    };
    await c.detach();
    if (info.targetId === targetInfo.targetId) {
      ppPage = await target.page();
      break;
    }
  }
  if (!ppPage) {
    await browser.disconnect();
    throw new Error("could not find the test's tab in its browser");
  }
  // Lighthouse must not change the page under test: no throttling, no screen emulation, no storage reset.
  const flow = (await startFlow(
    ppPage as never,
    {
      name: ti.title,
      config: {
        extends: 'lighthouse:default',
        settings: {
          throttlingMethod: 'provided',
          screenEmulation: { disabled: true },
          formFactor: 'desktop',
          disableStorageReset: true,
        },
      },
    } as never,
  )) as unknown as LhFlow;
  if (t.disconnect && t.page !== page) await t.disconnect().catch(() => undefined);
  t.flow = flow;
  t.page = page;
  t.disconnect = () => browser.disconnect();
  return flow;
}

async function startSegment(
  ti: TestInfo,
  t: TestAudits,
  scope: Scope,
  a: { cats: Cat[]; snapshot: boolean },
  page: Page,
): Promise<void> {
  const flow = await connect(ti, t, page);
  const part = (t.parts.get(scope) ?? 0) + 1;
  t.parts.set(scope, part);
  const name = `${scope.name}${part > 1 ? ` (part ${part})` : ''}`;
  const tcats = a.cats.filter((c) => TIMESPAN_CATS.includes(c));
  const seg: Segment = { owner: scope, name, cats: a.cats, snapshot: a.snapshot, timespan: tcats.length > 0 };
  // Chrome allows one performance trace at a time: the failure recording's steps aside.
  await pauseTrace(ti, 'a Lighthouse audit ran');
  if (seg.timespan) await flow.startTimespan({ name, onlyCategories: tcats });
  t.current = seg;
  // The block's end ends its audit (with the snapshot), whatever happened inside.
  if (part === 1)
    onScopeEnd(scope, async () => {
      if (t.current?.owner === scope) await endSegment(ti, t, true).catch(() => undefined);
    });
}

async function endSegment(ti: TestInfo, t: TestAudits, final: boolean): Promise<void> {
  const seg = t.current;
  if (!seg || !t.flow) return;
  t.current = undefined;
  if (seg.timespan) await t.flow.endTimespan();
  const scats = seg.cats.filter((c) => c !== 'performance');
  if (final && seg.snapshot && scats.length)
    await t.flow.snapshot({ name: `${seg.owner.name} (end)`, onlyCategories: scats });
  await resumeTrace(ti, t.page);
}

/** The short summary the audit tool gives: scores, metrics, what to fix first. */
function summarize(lhr: LhResult) {
  const scores: Record<string, number | null> = {};
  const fix: { category: string; title: string; value?: string }[] = [];
  for (const [id, c] of Object.entries(lhr.categories)) {
    scores[id] = c.score === null ? null : Math.round(c.score * 100);
    for (const ref of [...c.auditRefs].sort((x, y) => y.weight - x.weight)) {
      const a = lhr.audits[ref.id];
      if (!a || a.score === null || a.score >= 0.9 || a.scoreDisplayMode === 'informative') continue;
      if (fix.filter((f) => f.category === id).length >= 3) break;
      fix.push({ category: id, title: a.title, ...(a.displayValue ? { value: a.displayValue } : {}) });
    }
  }
  const metrics: Record<string, string> = {};
  for (const [id, label] of [
    ['total-blocking-time', 'TBT'],
    ['cumulative-layout-shift', 'CLS'],
    ['interaction-to-next-paint', 'INP'],
  ] as const)
    if (lhr.audits[id]?.displayValue) metrics[label] = lhr.audits[id].displayValue!;
  return { scores, metrics, fix };
}

/**
 * When the test ends (pages still open): end what is still running, write the flow report into the
 * run record and one summary per part. Never throws.
 */
export async function finishAudits(ti: TestInfo): Promise<void> {
  const t = tests.get(ti);
  tests.delete(ti);
  if (!t?.flow) return;
  t.ended = true;
  try {
    if (t.current) await endSegment(ti, t, true);
    const result = await t.flow.createFlowResult();
    for (const step of result.steps) {
      const s = summarize(step.lhr);
      recordEvent({ type: 'audit', status: 'done', part: step.name, mode: step.lhr.gatherMode, ...s });
      await ti
        .attach(`audit: ${step.name}`, { body: JSON.stringify(s, null, 1), contentType: 'application/json' })
        .catch(() => undefined);
    }
    const file = ti.outputPath('audit-flow.html');
    writeFileSync(file, await t.flow.generateReport());
    await ti.attach('audit report', { path: file, contentType: 'text/html' }).catch(() => undefined);
  } catch (e) {
    recordEvent({ type: 'audit', status: 'failed', reason: (e as Error).message.split('\n')[0] });
  } finally {
    await t.disconnect?.().catch(() => undefined);
  }
}

/**
 * A Lighthouse snapshot of the page as it stands, into the test's flow report (the `audit snapshot`
 * hook item). Workbench runs only; skipped while a block's timespan is running (one at a time).
 */
export async function auditSnapshot(
  ti: TestInfo,
  page: Page,
  name: string,
  categories?: string[],
): Promise<void> {
  if (runKind() === 'plain') return;
  const t: TestAudits = tests.get(ti) ?? { parts: new Map() };
  tests.set(ti, t);
  if (t.failed || t.ended) return;
  if (t.current?.timespan) {
    recordEvent({ type: 'audit', status: 'skipped', part: name, reason: "a block's audit is running" });
    return;
  }
  const flow = await connect(ti, t, page);
  const cats = (categories?.length ? categories : [...AUDIT_CATEGORIES]).filter((c) => c !== 'performance');
  await pauseTrace(ti, 'a Lighthouse audit ran');
  try {
    await flow.snapshot({ name, onlyCategories: cats });
  } finally {
    await resumeTrace(ti, page);
  }
}
