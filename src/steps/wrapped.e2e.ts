// What stands beside something that runs over two lines is not under it. DevTools gives a link or a
// label over two lines one box, the rectangle round both, which holds whatever else is on them: a
// hit test on that box would call it covered, and a step could neither see nor click it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';

const TEXT = `<p>Read the <a href="#t" id="terms">terms</a>, the <a href="#p" id="privacy">privacy notice and the cookie policy</a> first.</p>`;
const BOXES = `<p><label id="news-label"><input type="checkbox" id="news"> News</label>
  <label id="offers-label"><input type="checkbox" id="offers"> Offers from our partners and friends</label></p>`;

const PAGE = `<!doctype html><style>
  body { font: 16px sans-serif; margin: 8px }
  .narrow { width: 260px }
  .tight { line-height: 1 }
  .padded a { padding: 3px 6px; border: 1px solid }
  .new::after { content: ' (opens in a new window)' }
  .badge { position: relative }
  .badge::after { content: '9'; position: absolute; left: 240px; top: 0 }
  .columns { columns: 2; width: 500px; height: 80px }
  .on-top { position: relative }
  .on-top div { position: absolute; inset: 0; background: #fff }
</style>
<div class="narrow">${TEXT}${BOXES}</div>
<div class="narrow tight">${TEXT}</div>
<div class="narrow padded">${TEXT}</div>
<div class="narrow" style="transform: scale(.9)">${TEXT}</div>
<div class="narrow" dir="rtl">${TEXT}</div>
<div class="narrow"><p>The <a href="#a">guide</a> and a <a href="#b" class="new">longer page</a> or <a href="#c">more</a></p></div>
<div class="narrow"><p><a href="#a" class="badge">Mail</a> then <a href="#b">all the rest</a></p></div>
<div class="narrow"><p>A <a href="#a">word</a>, <a href="#b">a break<br>here <b>and bold words over the line</b></a> <a href="#c">end</a></p></div>
<div class="narrow"><p><a href="#a">Plain</a> <a href="#b"><img width="20" height="40" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="> an icon, taller than its line</a></p></div>
<ul class="columns"><li><a href="#a">First</a></li><li><a href="#b">Second</a></li>
  <li>A long third line of the list, <a href="#c">with a link</a> in it, that starts in the first column of the two and goes on in the second one, as text in columns does.</li>
  <li><a href="#d">Fourth</a></li></ul>
<div class="narrow on-top" data-under>${TEXT}<div></div></div>`;

test('each link, label and box is covered in the frame only where it is on the page', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await page.setContent(PAGE);
  // The page's own answer: whether the middle of any line of the element is the element's.
  const truth = await page.evaluate(() =>
    [...document.querySelectorAll('a, label, input, li')].map((e, i) => {
      e.setAttribute('data-n', String(i));
      return {
        tag: e.outerHTML.slice(0, 60),
        lines: e.getClientRects().length,
        under: !!e.closest('[data-under]'),
        covered: ![...e.getClientRects()].some((r) => {
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return !!top && e.contains(top);
        }),
      };
    }),
  );
  assert.ok(truth.filter((e) => e.lines > 1).length >= 10, 'the page wraps what it is there to wrap');
  const { html } = await new BrowserDriver(page).snapshot();
  const got = truth.map((e, i) => {
    const tag = new RegExp(`<[a-z]+ [^>]*data-n="${i}"[^>]*>`).exec(html)?.[0] ?? '';
    return { tag: e.tag, covered: / data-pb-hit="0"/.test(tag) };
  });
  assert.deepEqual(
    got,
    truth.map((e) => ({ tag: e.tag, covered: e.covered })),
  );
  assert.deepEqual(
    truth.filter((e) => e.covered !== e.under),
    [],
    'only what lies under the cover is covered',
  );
});

test('a step sees and uses what stands beside a wrapped link and a wrapped label', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'wrapped.spec.ts': `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
test('wrapped', async ({ page }) => {
  await page.setContent(${JSON.stringify(`<div style="width:260px;font:16px sans-serif">${TEXT}${BOXES}</div>`)});
  const quick = { timeout: 3000 };
  await pb('ensure the "terms" Link is visible', quick);
  await pb('click the "terms" Link', quick);
  expect(new URL(page.url()).hash).toBe('#t');
  await pb('click the "privacy notice and the cookie policy" Link', quick);
  expect(new URL(page.url()).hash).toBe('#p');
  await pb('click the "News" Checkbox, then ensure the "News" Checkbox is checked', quick);
  await pb('ensure the "Offers from our partners and friends" Checkbox is unchecked', quick);
  await pb('click the "Offers from our partners and friends" Checkbox', quick);
  expect(await page.locator(':checked').count()).toBe(2);
});
`,
  });
  await runTests(dir, {});
});

const NARROW = `<style>table { font: 16px monospace } td { width: 62px } .drop::first-letter { font-size: 40px }</style>
<table><tr><th>Id</th><th>Due</th><th>City</th></tr>
<tr><td>R-1042-77-ABCD</td><td>2026-12-10</td><td>New York City</td></tr></table>
<p class="drop">Once upon a time</p>
<button style="width: 70px; font: 16px monospace">Save<wbr>AndClose</button>`;

test('a date, a code and a word that wrap are checked, compared and saved as they are written', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'narrow.spec.ts': `import assert from 'node:assert/strict';
import { pb, test } from 'playblocks';
test('narrow', async ({ page }) => {
  await page.setContent(${JSON.stringify(NARROW)});
  const lines = await page.locator('td').evaluateAll((tds) => tds.map((td) => {
    const r = document.createRange();
    r.selectNodeContents(td);
    return new Set([...r.getClientRects()].map((b) => b.y)).size;
  }));
  assert.ok(lines.every((n) => n > 1), 'each cell wraps');
  await pb('ensure the 1st Cell in the Row containing "2026-12-10" is "R-1042-77-ABCD"');
  await pb('ensure the "Due" Cell in the Row containing "R-1042-77" is "2026-12-10"');
  await pb('ensure the "City" Cell in the Row containing "R-1042-77" is "New York City"');
  await pb('save the "Due" Cell in the Row containing "R-1042-77" as "due"');
  await pb('ensure "{{due}}" equals "2026-12-10"');
  await pb('ensure the "Once upon a time" Text is visible');
  await pb('ensure the "SaveAndClose" Button text is "SaveAndClose"');
});
`,
  });
  await runTests(dir, {});
});
