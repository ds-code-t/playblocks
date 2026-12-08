// Measure the words-first locator (batch 5, G105) against the engine without it, on the same pages:
// the research cases (right answers), the Pega torture page (scripts/pega-torture.ts) and the
// big page of 3,000 rows, the cap for torture and stress pages (G130) (src/steps/bigpage.e2e.ts's ten clicks). Run:
//   node scripts/wordsfirst-measure.ts [--json]
// The engine without the routes is the step machinery with setWordsFirst(false): everything else
// (states, human mode, holding a slow find) is the same, so the difference is the routes alone.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../src/config/index.ts';
import { parseDescription } from '../src/describe/index.ts';
import { registerEngine } from '../src/steps/pagequery.ts';
import { locate, runSentence, setWordsFirst } from '../src/steps/run.ts';
import { runPega, servePega } from './pega-torture.ts';

const CASES = readFileSync(join(import.meta.dirname, 'fixtures/proglocator/cases.html'), 'utf8');
/** The research cases, as in src/steps/wordsfirst.e2e.ts. */
const RIGHT: [string, string, ('human' | 'full')?][] = [
  ['the "Submit order" Button', 'b-own'],
  ['the "Subscribe" Button', 'b-split'],
  ['the "Delete" Button', 'b-icon', 'full'],
  ['the "Print" Button', 'b-img', 'full'],
  ['the "Email" Textbox', 't-for'],
  ['the "Phone" Textbox', 't-wrap'],
  ['the "Postal code" Textbox', 't-lb'],
  ['the "Search orders" Textbox', 't-ph'],
  ['the "Account number" Textbox', 't-above'],
  ['the "First name" Textbox', 't-first'],
  ['the "Last name" Textbox', 't-last'],
  ['the "Accept terms" Checkbox', 'c-terms'],
  ['the "Share data" Checkbox', 'c-share'],
  ['the "City:" Textbox', 't-colon'],
  ['the ~City~ Textbox', 't-colon'],
  ['the "Country" Dropdown', 's-country'],
  ['the "Yes" Radio in the "Contact by phone" Group', 'r-phone-yes'],
  ['the "Yes" Radio', 'r-email-yes'],
  ['the "Save" Button', 'b-save-main'],
  ['the "Archive" Button', 'b-archive'],
  ['the "Edit" Button in the Row containing "Bob"', 'b-edit-bob'],
  ['the "Amount" Cell in the "Di" Row', 'dg-di-amount'],
  ['the "Amount" Cell in the "Fay" Row', 'dr-fay-amount'],
  ['the "Amount" Cell in the "Gus" Row', 'mt-gus-amount'],
  ['the "Q2" Cell in the "Revenue" Row', 'rh-rev-q2'],
  ['the "Owner" Field', 'kv-owner'],
  ['the "Due date" Field', 'ro-due'],
  ['the "Priority" Field', 'dl-priority'],
  ['the "Refresh" Button', 'sh-refresh'],
  ['the "Checkout" Button', 'b-covered'],
];

async function cases(page: Page): Promise<{ right: number; of: number; ms: number; wrong: string[] }> {
  await page.setContent(CASES);
  const wrong: string[] = [];
  const t0 = performance.now();
  for (const [d, want, mode] of RIGHT) {
    let got = '(none)';
    try {
      const loc = (await locate(page, parseDescription(d), mode ?? 'human')).first();
      got = (await loc.getAttribute('id', { timeout: 1500 }).catch(() => null)) ?? '(none)';
    } catch (e) {
      got = `error: ${(e as Error).message.split('\n')[0].slice(0, 60)}`;
    }
    if (got !== want) wrong.push(`${d}: ${got}`);
  }
  return {
    right: RIGHT.length - wrong.length,
    of: RIGHT.length,
    ms: Math.round(performance.now() - t0),
    wrong,
  };
}

async function bigPage(page: Page): Promise<{ clicks: number[]; rowContext: number; total: number }> {
  const rows = Array.from(
    { length: 3000 },
    (_, i) =>
      `<tr><td>Row ${i + 1}</td><td><button onclick="document.title='clicked ${i + 1}'">Go</button></td></tr>`,
  ).join('');
  await page.setContent(`<!doctype html><title>none</title><table>${rows}</table>`);
  const clicks: number[] = [];
  for (const n of [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]) {
    const t0 = performance.now();
    await runSentence(page, `click the ${n}th "Go" Button`, { timeout: 60_000 });
    clicks.push(Math.round(performance.now() - t0));
    if ((await page.title()) !== `clicked ${n}`) throw new Error(`the ${n}th click went elsewhere`);
  }
  const t1 = performance.now();
  await runSentence(page, 'click the "Go" Button in the Row containing "Row 15000"', { timeout: 60_000 });
  const rowContext = Math.round(performance.now() - t1);
  if ((await page.title()) !== 'clicked 15000') throw new Error('the row-context click went elsewhere');
  return { clicks, rowContext, total: clicks.reduce((a, b) => a + b, 0) };
}

async function main(): Promise<void> {
  await registerEngine();
  const ch = detectBrowsers()[0];
  const browser: Browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  const pega = await servePega();
  const out: Record<string, unknown> = {};
  try {
    for (const on of [true, false]) {
      setWordsFirst(on);
      const name = on ? 'words first' : 'without the routes';
      const page = await browser.newPage();
      const c = await cases(page);
      const t0 = performance.now();
      const rows = await runPega(browser, pega.url);
      const pegaMs = Math.round(performance.now() - t0);
      const big = await bigPage(page);
      await page.close();
      out[name] = {
        cases: `${c.right}/${c.of} right, ${c.ms} ms`,
        casesWrong: c.wrong,
        pega: `${rows.filter((r) => r.ok).length}/${rows.length} right, ${pegaMs} ms`,
        pegaWrong: rows.filter((r) => !r.ok).map((r) => `${r.id}: ${r.got}`),
        bigPage: `ten clicks ${big.total} ms (${big.clicks.join(', ')}); in the row containing: ${big.rowContext} ms`,
      };
    }
  } finally {
    setWordsFirst(true);
    pega.close();
    await browser.close();
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 2));
  else
    for (const [k, v] of Object.entries(out)) {
      console.log(`== ${k}`);
      for (const [a, b] of Object.entries(v as object))
        console.log(`  ${a}: ${Array.isArray(b) ? b.join(' | ') || '-' : b}`);
    }
}

await main();
