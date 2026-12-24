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
    // A claim of its words is asked of them as a person reads them there, too, and a failure says how that is.
    for (const [line, why] of [
      ['ensure the "42" Text does not contain "kg"', /shows "42 kg"/],
      ['ensure the "42" Text is not "42 kg"', /is "42 kg"/],
      ['ensure every Text does not end with "kg"', /it is "42 kg"/],
      ['ensure the "Orders" Heading does not contain "5 new"', /shows "Orders5 new"/],
    ] as const)
      await assert.rejects(run(line), why, `${way}: ${line}`);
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

/** The ways a page keeps words out of sight, and of each how the same words show. */
const HIDDEN: Record<string, [hidden: string, shown: string]> = {
  squeezed: ['display: inline-block; transform: scale(0)', 'transform: none'],
  left: ['position: absolute; left: -9999px', 'left: auto'],
  below: ['position: fixed; top: 200vh', 'top: auto'],
  clipped: ['position: absolute; clip: rect(0 0 0 0)', 'clip: auto'],
  cut: ['display: inline-block; clip-path: inset(50%)', 'clip-path: none'],
  flat: ['display: block; height: 0; overflow: hidden', 'height: auto'],
  tiny: ['font-size: 1px', 'font-size: 14px'],
  white: ['color: #fff', 'color: #000'],
  clear: ['color: transparent', 'color: #000'],
  moved: ['display: block; text-indent: -999px', 'text-indent: 0'],
};
const OUT_OF_SIGHT = `<!doctype html><meta charset="utf-8"><style>p { position: relative; } b { font-weight: normal; }
  ${Object.entries(HIDDEN)
    .map(
      ([k, [hidden, shown]]) =>
        `.${k} b::after { content: "drawn ${k}"; ${hidden}; } .${k} i { ${hidden}; } .${k}.on b::after, .${k}.on i { ${shown}; }`,
    )
    .join('\n')}
  .badge { position: relative; width: 60px; height: 20px; color: #fff; }
  .badge::before { content: ""; position: absolute; inset: 0; background: #c00; } .badge::after { content: "9 left"; position: absolute; left: 4px; }
  .photo { position: relative; color: #fff; } .photo i { position: absolute; inset: 0; background: #024; } .photo::after { content: "on the box"; position: relative; }
</style>${Object.keys(HIDDEN)
  .map((k) => `<p class="${k}">Own <b></b></p><p class="${k}">Its <i>written ${k}</i></p>`)
  .join('')}<div class="badge"></div><div class="photo"><i></i></div>
<button style="width: 40px; height: 20px; text-indent: -999px; overflow: hidden; background: #06c">Find</button>`;

test('words a style draws where nobody sees them are no more visible than the same words in an element', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(OUT_OF_SIGHT);
  const is = (text: string, how: string) =>
    runSentence(page, `ensure the "${text}" Text is ${how}`, { timeout: 500 });
  for (const k of Object.keys(HIDDEN))
    for (const text of [`drawn ${k}`, `written ${k}`]) await is(text, 'not visible');
  // White on a box that is drawn under it, by the style too, is read.
  await is('9 left', 'visible');
  await is('on the box', 'visible');
  // A picture in place of a text: the button shows, and its words do not.
  await is('Find', 'not visible');
  await runSentence(page, 'ensure the last Button is visible', { timeout: 500 });
  await page.evaluate(() => {
    for (const p of document.querySelectorAll('p')) p.classList.add('on');
  });
  for (const k of Object.keys(HIDDEN))
    for (const text of [`drawn ${k}`, `written ${k}`]) await is(text, 'visible');
});

test('the words a style drew are told in a check of the past', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'drawn.spec.ts': `import { expect, pb, test } from 'playblocks';
const PAGE = ${JSON.stringify(`${PAGE}
<style>.busy .state::after { content: "Saving"; } #tip { display: inline-block; } #tip:hover::after { content: attr(data-tip); }</style>
<div id="box">State <b class="state"></b></div>
<button onclick="setTimeout(() => { count.dataset.count = 4 }, 50); setTimeout(() => { count.dataset.count = 6 }, 300)">Send</button>
<button onclick="box.classList.add('busy'); setTimeout(() => box.classList.remove('busy'), 300)">Save</button>
<button onclick="setTimeout(() => { weight.className = '' }, 50)">Bare</button>
<span id="tip" data-tip="Click me">Help</span>`)};
const HIDDEN = ${JSON.stringify(OUT_OF_SIGHT)};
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
test('words that came into sight and went, and those that never did', async ({ page }) => {
  await page.setContent(HIDDEN);
  await page.waitForTimeout(300);
  // Nothing keeps on what words stood, so white on white is not told.
  const ways = ['squeezed', 'left', 'below', 'clipped', 'cut', 'flat', 'tiny', 'clear', 'moved'];
  const all = (on, name = 'on') =>
    page.evaluate(([on, name]) => document.querySelectorAll('p').forEach((p) => p.classList.toggle(name, on)), [on, name]);
  // A change round them that brings none into sight.
  await all(true, 'other');
  await page.waitForTimeout(100);
  await all(false, 'other');
  for (const k of ways) await unseen('drawn ' + k);
  await all(true);
  await page.waitForTimeout(100);
  await all(false);
  await pb('ensure the "drawn left" Text is not visible');
  for (const k of ways) await seen('drawn ' + k);
});
test('a unit that went, and a hint', async ({ page }) => {
  await pb('hover over the "Help" Text');
  await pb('click the "Bare" Button');
  await page.waitForTimeout(200);
  await pb('ensure the "42 kg" Text is not visible');
  await seen('42 kg'); await seen('42'); await seen('Click me');
});
test('what several did not say, none of them said', async ({ page }) => {
  const then = (line) => pb('ensure ' + line + ' in the last 30 seconds', { timeout: 300 });
  await pb('click the "Save" Button');
  await pb('click the "Bare" Button');
  await page.waitForTimeout(500);
  for (const [holds, fails] of [
    ['no Text contained "Nowhere"', 'no Text contained "Saving"'],
    ['every Text did not contain "Nowhere"', 'every Text did not contain "Saving"'],
    ['the Texts did not contain "Nowhere"', 'the Texts did not contain "Saving"'],
    ['every Text did not end with "Nowhere"', 'every Text did not end with "Saving"'],
    ['every "Nowhere" Text was not visible', 'every "Saving" Text was not visible'],
    ['(the "City" Text and the "42" Text) did not contain "Saving"', '(the "City" Text and the "42" Text) did not contain "kg"'],
    ['all of (the "City" Text and the "42" Text) did not start with "Sav"', 'all of (the "City" Text and the "42" Text) did not start with "42 k"'],
    ['the "42" Text did not contain "lb"', 'the "42" Text did not contain "kg"'],
    ['every Cell did not contain "Late"', 'every Cell did not contain "Row"'],
  ]) {
    await then(holds);
    await expect(then(fails), fails).rejects.toThrow(/no, it did/);
  }
  await pb('get every Cell, then ensure they did not start with "Late" in the last 30 seconds');
  await expect(pb('get every Cell, then ensure they did not start with "Row" in the last 30 seconds', { timeout: 300 })).rejects.toThrow(/no, it did/);
  await pb('save every Cell as "cells", then ensure all of {{cells}} did not contain "Late" in the last 30 seconds');
  await expect(pb('ensure all of {{cells}} did not contain "Row" in the last 30 seconds', { timeout: 300 })).rejects.toThrow(/no, it did/);
});
`,
  });
  await runTests(dir, {});
});
