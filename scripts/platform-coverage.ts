// The platform and everyday test pages' coverage table (batch 11, G149 and G150). The platform pages
// (scripts/fixtures/platforms/<platform>/index.html) all carry one element and state list
// (scripts/fixtures/platforms/steps.json); the everyday pages (scripts/fixtures/everyday/<kind>/)
// carry their own steps (steps.json beside each page). Each step runs with PlayBlocks' own steps
// in human mode; an action is right when it reached the element marked data-expect=<key> (in the
// page, its frames or open shadow roots), a check when it passes. The differences show as a table.
// Run: node scripts/platform-coverage.ts [--write] [--only pega,extjs] [--everyday] [--timeout 1500]
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../src/config/index.ts';
import { runSentence } from '../src/steps/index.ts';

const ROOT = join(import.meta.dirname, 'fixtures');
export const PLATFORMS_DIR = join(ROOT, 'platforms');
export const EVERYDAY_DIR = join(ROOT, 'everyday');

export interface PageStep {
  key: string;
  step: string;
  check?: boolean;
}
export type Outcome = 'right' | 'wrong' | 'failed';
export interface PageResult {
  page: string;
  steps: { key: string; step: string; outcome: Outcome; why?: string }[];
}

/** The pages of a folder (each sub-folder with an index.html), in name order. */
export function pagesIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'index.html')))
    .map((e) => e.name)
    .sort();
}

export function stepsFor(dir: string, page: string): PageStep[] {
  const own = join(dir, page, 'steps.json');
  const shared = join(dir, 'steps.json');
  const f = existsSync(own) ? own : shared;
  return (JSON.parse(readFileSync(f, 'utf8')) as { steps: PageStep[] }).steps;
}

/** Whether the element marked data-expect=<key> was reached, in the page, its frames and shadow roots. */
async function reached(page: Page, key: string): Promise<boolean> {
  for (const f of page.frames()) {
    const hit = await f
      .evaluate((k) => {
        const roots: (Document | ShadowRoot)[] = [document];
        for (let i = 0; i < roots.length; i++)
          for (const e of roots[i].querySelectorAll('*')) if (e.shadowRoot) roots.push(e.shadowRoot);
        return roots.some((r) =>
          [...r.querySelectorAll(`[data-expect="${k}"]`)].some((e) => (e as HTMLElement).dataset.hit),
        );
      }, key)
      .catch(() => false);
    if (hit) return true;
  }
  return false;
}

/** Run one page's steps; each step on a fresh load, so one step's effect never helps another. */
export async function runPage(
  browser: Browser,
  file: string,
  steps: PageStep[],
  timeout = 1500,
): Promise<PageResult['steps']> {
  const out: PageResult['steps'] = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    for (const s of steps) {
      await page.goto(pathToFileURL(file).href);
      await page.waitForLoadState('load');
      try {
        await runSentence(page, s.step, { timeout });
        if (s.check || (await reached(page, s.key))) out.push({ key: s.key, step: s.step, outcome: 'right' });
        else out.push({ key: s.key, step: s.step, outcome: 'wrong', why: 'reached another element' });
      } catch (e) {
        out.push({
          key: s.key,
          step: s.step,
          outcome: 'failed',
          why: (e as Error).message.split('\n')[0].slice(0, 160),
        });
      }
    }
  } finally {
    await page.close();
  }
  return out;
}

const mark = { right: 'yes', wrong: 'WRONG', failed: 'no' } as const;

/** The coverage table: one row per step, one column per page. */
export function coverageTable(results: PageResult[], steps: PageStep[]): string {
  const head = `| Step | ${results.map((r) => r.page).join(' | ')} |`;
  const sep = `| --- | ${results.map(() => '---').join(' | ')} |`;
  const rows = steps.map(
    (s) =>
      `| ${s.step.replace(/\|/g, '\\|')} | ${results.map((r) => mark[r.steps.find((x) => x.key === s.key)?.outcome ?? 'failed']).join(' | ')} |`,
  );
  const tally = `| **right** | ${results.map((r) => `${r.steps.filter((x) => x.outcome === 'right').length}/${r.steps.length}`).join(' | ')} |`;
  return [head, sep, ...rows, tally].join('\n');
}

export async function launchChrome(): Promise<Browser> {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

async function main() {
  const arg = (k: string) => {
    const i = process.argv.indexOf(k);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const only = arg('--only')?.split(',');
  const timeout = Number(arg('--timeout') ?? 1500);
  const browser = await launchChrome();
  const lines: string[] = [
    '# Platform and everyday test pages: coverage',
    '',
    `Written by \`node scripts/platform-coverage.ts --write\` on ${new Date().toISOString().slice(0, 10)} (batch 11, G149 and G150). yes: the step reached the marked element (or the check passed); WRONG: it reached another one; no: it failed. Each page is written from scratch (no logos, branding or copied markup).`,
    '',
  ];
  try {
    const plat = pagesIn(PLATFORMS_DIR).filter((p) => !only || only.includes(p));
    const steps = JSON.parse(readFileSync(join(PLATFORMS_DIR, 'steps.json'), 'utf8')).steps as PageStep[];
    const results: PageResult[] = [];
    for (const p of plat) {
      results.push({
        page: p,
        steps: await runPage(browser, join(PLATFORMS_DIR, p, 'index.html'), steps, timeout),
      });
      console.error(
        `${p}: ${results.at(-1)!.steps.filter((x) => x.outcome === 'right').length}/${steps.length}`,
      );
    }
    lines.push('## Platform pages: one element and state list', '', coverageTable(results, steps), '');
    const misses = results.flatMap((r) =>
      r.steps
        .filter((x) => x.outcome !== 'right')
        .map((x) => `- ${r.page}, ${mark[x.outcome]}: ${x.step}${x.why ? ` (${x.why})` : ''}`),
    );
    if (misses.length) lines.push('### Why each miss', '', ...misses, '');
    if (process.argv.includes('--everyday')) {
      lines.push('## Everyday kinds of web page', '');
      for (const p of pagesIn(EVERYDAY_DIR).filter((x) => !only || only.includes(x))) {
        const st = stepsFor(EVERYDAY_DIR, p);
        const r = await runPage(browser, join(EVERYDAY_DIR, p, 'index.html'), st, timeout);
        console.error(`${p}: ${r.filter((x) => x.outcome === 'right').length}/${st.length}`);
        lines.push(
          `### ${p}`,
          '',
          ...r.map((x) => `- ${mark[x.outcome]}: ${x.step}${x.why ? ` (${x.why})` : ''}`),
          '',
        );
      }
    }
  } finally {
    await browser.close();
  }
  const text = lines.join('\n');
  if (process.argv.includes('--write'))
    writeFileSync(join(import.meta.dirname, '..', 'docs', 'regression', 'platform-coverage.md'), text);
  else console.log(text);
}

if (import.meta.filename === process.argv[1]) await main();
