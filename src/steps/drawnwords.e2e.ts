// Words a page's style draws before and after what stands in an element (`::before`, `::after`): a count
// from an attribute, a unit, a star, a word that comes with a class. A person reads them as any others, so
// a Text is called by them, now and in the past, in a test and on a live session.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { outline, Snapshot } from '../snapshot/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const STYLE = `<!doctype html><meta charset="utf-8"><title>Drawn words</title><style>
  .count::after { content: attr(data-count) " new"; }
  .corner { position: relative; } .corner::after { position: absolute; left: 0; top: 0; content: "Beta"; }
  .need::after { content: " *"; } .weight::after { content: " kg"; } .loud::before { content: "sale: "; text-transform: uppercase; }
  ol { counter-reset: s; } .step::before { counter-increment: s; content: "Step " counter(s) ". "; }
  .icon::before { content: "\\f00d"; } .faint::after { content: "faint"; opacity: 0; } td:empty::after { content: "none"; }
  .sheet { position: absolute; inset: 0; background: #fff; }
</style>`;
const PAGE = `${STYLE}
<p id="inbox">Inbox <b class="count" id="count" data-count="3"></b></p>
<p>Label <b class="corner"></b></p>
<p class="need">City</p><p class="weight" id="weight">42</p><p class="loud">Lamp</p>
<ol><li class="step">Open</li><li class="step">Close</li></ol>
<p class="icon">Remove it</p><p class="faint">Shown</p><p>Sek<b>ret</b></p>
<button>Mail<i class="count" data-count="7"></i></button><h2 class="count" data-count="5">Orders</h2>
<table><tr><td></td><td>Row</td></tr></table>
<p style="display: none"><b class="count" data-count="8"></b></p>
<div style="position: relative"><b class="count" data-count="9"></b><div class="sheet">Sheet</div></div>`;

test('a Text is called by the words its styles draw, with its own words and alone', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  for (const [way, run] of [
    ['test', (line: string) => runSentence(page, line, { timeout: 1000 })],
    ['session', (line: string) => runOnDriver(host, line, { timeout: 1000 })],
  ] as const) {
    for (const text of [
      ...[
        '3 new',
        'Inbox 3 new',
        'Beta',
        'Label Beta',
        '42 kg',
        'SALE: Lamp',
        'Step 2. Close',
        '5 new',
        '7 new',
      ],
      // With the star that a field is needed and without it, and a word in two pieces that touch.
      ...['City *', 'City', '42', 'Lamp', 'Mail', 'Sekret'],
      'none',
    ])
      await run(`ensure the "${text}" Text is visible`);
    for (const text of ['8 new', '9 new', 'faint', 'Shownfaint', 'sale: Lamp', '4 new'])
      await run(`ensure the "${text}" Text is not visible`);
    await assert.rejects(run('ensure no "3 new" Text is visible'), way);
    // What holds no words of its own is what its style draws; what has some is those.
    await run('ensure the Text containing "3" is "3 new"');
    await run('ensure the 1st Cell is "none"');
    await run('ensure the "42 kg" Text is "42"');
    await run('ensure the "Orders" Heading is "Orders"');
    await run('ensure the "Remove it" Text is visible');
    await run('click the "3 new" Text');
  }
  // What an agent is told is what a step finds.
  const lines = outline(new Snapshot(await new BrowserDriver(page).snapshot()), { mode: 'human' });
  for (const said of ['text "3 new"', 'text "Beta"', 'text "42 kg"', 'text "City"', 'text "Remove it"'])
    assert.match(lines, new RegExp(said), lines);
  assert.match(lines, /text "9 new" ~dismiss/, 'one under a sheet says so');
  assert.doesNotMatch(lines, /8 new|\uf00d/);
  assert.equal(String(await runSentence(page, 'save the "3 new" Text as "n"')), '3 new');
});

test('the words a style drew are told in a check of the past', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'drawn.spec.ts': `import { pb, test } from 'playblocks';
const PAGE = ${JSON.stringify(`${PAGE}
<style>.busy .state::after { content: "Saving"; } #tip { display: inline-block; } #tip:hover::after { content: attr(data-tip); }</style>
<div id="box">State <b class="state"></b></div>
<button onclick="setTimeout(() => { count.dataset.count = 4 }, 50); setTimeout(() => { count.dataset.count = 6 }, 300)">Send</button>
<button onclick="box.classList.add('busy'); setTimeout(() => box.classList.remove('busy'), 300)">Save</button>
<button onclick="setTimeout(() => { weight.className = '' }, 50)">Bare</button>
<span id="tip" data-tip="Click me">Help</span>`)};
const seen = (text) => pb('ensure the "' + text + '" Text was visible in the last 5 seconds');
const unseen = (text) => pb('ensure the "' + text + '" Text was not visible in the last 5 seconds');
test.beforeEach(({ page }) => page.setContent(PAGE));
test('a count that went', async ({ page }) => {
  await pb('click the "Send" Button');
  await pb('ensure the "6 new" Text is visible');
  await seen('4 new'); await seen('Inbox 4 new'); await seen('3 new');
  await unseen('5 more'); await unseen('8 new');
  await pb('ensure the "4 new" Text is not visible');
});
test('a word that comes with a class round it', async ({ page }) => {
  await pb('click the "Save" Button');
  await page.waitForTimeout(500);
  await pb('ensure the "Saving" Text is not visible');
  await seen('Saving'); await seen('State Saving');
});
test('a unit that went, and a hint', async ({ page }) => {
  await pb('hover over the "Help" Text');
  await pb('click the "Bare" Button');
  await page.waitForTimeout(200);
  await pb('ensure the "42 kg" Text is not visible');
  await seen('42 kg'); await seen('42'); await seen('Click me');
});
`,
  });
  await runTests(dir, {});
});
