// Words a style puts where nobody sees them are seen by nobody, while they are there and once they are gone: cut
// away, squeezed, folded up, too small, moved off the page or beside the window. What stands past such a part
// shows still, and so does what a style draws in the place of an element's own words, which it is called by.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

/** Where words stand, by a name: the style round them, and what holds them (`@`) where that is not the element itself. */
type Places = Record<string, [style: string, inside?: string]>;

/** Words nobody sees. */
const AWAY: Places = {
  reader: ['position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)'],
  indented: ['text-indent: -9999px'],
  small: ['font-size: 0'],
  left: ['position: absolute; left: -9999px; width: 200px', '<div><i>@</i></div>'],
  squeezed: ['transform: scale(0)'],
  moved: ['transform: translateX(-9999px)'],
  folded: ['max-height: 0; overflow: hidden', '<div><p><b>@</b></p></div>'],
  held: ['height: 0; overflow: hidden; position: relative', '<b style="position: absolute">@</b>'],
  narrow: ['width: 0; overflow: hidden; white-space: nowrap'],
  below: ['height: 0; overflow: hidden; padding-top: 40px'],
  sliver: ['position: absolute; width: 1px; height: 1px; overflow: hidden'],
  clear: ['color: transparent', '<div style="display: contents">@</div>'],
  beside: ['position: fixed; left: -400px; width: 300px; height: 50px'],
};
/** Words a person sees, where a style has much of the same. */
const SEEN: Places = {
  plain: ['color: #222'],
  fixed: ['height: 0; overflow: hidden', '<b style="position: fixed; top: 5px; left: 5px">@</b>'],
  placed: ['height: 0; overflow: hidden', '<div><b style="position: absolute">@</b></div>'],
  padded: [
    'height: 0; overflow: hidden; padding-bottom: 40px; position: relative',
    '<b style="position: absolute; top: 2px">@</b>',
  ],
  slides: [
    'width: 300px; display: flex; transform: translateX(-1200px)',
    `${'<p style="flex: 0 0 300px">x</p>'.repeat(4)}<p style="flex: 0 0 300px">@</p>`,
  ],
  corner: [
    'position: fixed; left: 40px; bottom: 0; height: 0; width: 0',
    '<b style="position: absolute; bottom: 20px">@</b>',
  ],
};

test('words that were never in sight were not visible, and those past what hides others were', async (t) => {
  const s = await runTests(
    freshProject(t, {
      'playwright.config.ts':
        "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2 });\n",
      'away.spec.ts': `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
const LAST = ' in the last minute';
const holds = (line) => pb('ensure ' + line + LAST);
const no = (line) => expect(pb('ensure ' + line + LAST), line).rejects.toThrow(/: no(?:, it did)? \\(looked/);
for (const [seen, places] of Object.entries(${JSON.stringify({ '': AWAY, seen: SEEN })}))
  test('said for a moment, ' + (seen || 'out of sight'), async ({ page }) => {
    await page.setContent('<!doctype html><title>T</title><h1>Order</h1>' + Object.entries(places).map(([k, [style]]) => '<div id="' + k + '" style="' + style + '"></div><hr style="height: 40px">').join(''));
    await page.waitForTimeout(200);
    for (const [k, [, inside = '@']] of Object.entries(places)) {
      await page.evaluate(([k, html]) => { document.getElementById(k).innerHTML = html; }, [k, inside.replace('@', 'Note ' + k)]);
      await page.waitForTimeout(60);
    }
    // As the page says it now.
    for (const k of Object.keys(places)) await pb('ensure the "Note ' + k + '" Text is ' + (seen ? '' : 'not ') + 'visible');
    await page.evaluate((all) => { for (const k of all) document.getElementById(k).innerHTML = ''; }, Object.keys(places));
    await page.waitForTimeout(60);
    for (const k of Object.keys(places)) {
      await (seen ? holds : no)('the "Note ' + k + '" Text was visible');
      await (seen ? no : holds)('the Page did not contain "Note ' + k + '"');
    }
  });
test('a part that opens and shuts, and one that gets its room from what stands beside it', async ({ page }) => {
  await page.setContent('<!doctype html><style>.part { max-height: 0; overflow: hidden; transition: max-height .2s } .open { max-height: 200px }</style>'
    + '<div style="display: flex; flex-direction: column; height: 100px"><div id="full" style="flex: none; height: 100px"></div><div style="flex: 1; min-height: 0; overflow: hidden"><div id="rest"></div></div></div>'
    + '<section aria-label="Help"><div class="part" id="part"><p>Refund</p><button>Ask</button></div></section>');
  await page.waitForTimeout(200);
  await holds('the "Help" Section did not contain "Refund"');
  await holds('the "Ask" Button was not visible');
  for (const name of ['part open', 'part']) {
    await page.evaluate((c) => { document.getElementById('part').className = c; }, name);
    await page.waitForTimeout(400);
  }
  await holds('the "Help" Section contained "Refund"');
  await holds('the "Ask" Button was visible');
  for (const html of ['<p>Room</p>', '']) {
    await page.evaluate((h) => { document.getElementById('full')?.remove(); document.getElementById('rest').innerHTML = h; }, html);
    await page.waitForTimeout(80);
  }
  await holds('the "Room" Text was visible');
});
test('the letters a style draws on a button and in a prompt, and words drawn in place of others', async ({ page }) => {
  await page.setContent('<!doctype html><style>.caps { text-transform: uppercase } .buy, .old { visibility: hidden } .buy::after { visibility: visible; content: "Add to cart" } .none { font-size: 0 } .none::after { content: "Add to bag"; font-size: 16px }</style>'
    + '<div id="all"><input type="button" class="caps" value="save"><input class="caps" placeholder="email"><button class="buy">Order</button><button class="none">Buy</button><p class="old">Gone</p></div>');
  await page.waitForTimeout(200);
  await page.evaluate(() => { document.getElementById('all').remove(); });
  await page.waitForTimeout(60);
  for (const line of ['the "SAVE" Button', 'the "EMAIL" Textbox', 'the "Add to cart" Button', 'the "Add to bag" Button']) await holds(line + ' was visible');
  for (const words of ['Order', 'Buy', 'Gone']) await holds('no Text containing "' + words + '" was visible');
});
`,
    }),
    {},
  );
  assert.equal(s.failed + s.flaky, 0, JSON.stringify(s.failures, null, 1));
  assert.equal(s.passed, 4);
});

/** Buttons and texts whose own words a style takes away, most with others in their place. */
const INSTEAD = `<!doctype html><meta charset="utf-8"><title>T</title><style>
  button, a, span, p { margin: 4px } button, a { display: inline-block }
  .size { font-size: 0 } .size::after { content: "Add to bag"; font-size: 16px }
  .seen { visibility: hidden } .seen::after { visibility: visible; content: "Add to cart" }
  .over { visibility: hidden; position: relative } .over::after { visibility: visible; content: "Swapped"; position: absolute; left: 0; top: 0 }
  .icon { font-size: 0 } .icon::before { content: "\\2715"; font-size: 16px }
  .bare { font-size: 0; border: 0; background: none }
  .sum { font-size: 0 } .sum::before { content: "Total: "; font-size: 14px } .sum b { font-size: 14px }
  .gone { visibility: hidden }
  .same { color: #fff; background: #fff; border: 0 } .same::after { content: "Add to list"; color: #222 }
  .clear { color: transparent } .clear::after { content: "Add to wishes"; color: #222 }
</style>
<button class="size" onclick="document.title = 'bag'">Buy</button><button class="seen" onclick="document.title = 'cart'">Order</button>
<span class="over" onclick="document.title = 'swap'">Old</span><button class="icon">Shut</button><button class="bare">Nothing</button>
<p class="sum">hid <b>40</b></p><p class="gone">Away <b>inside</b></p>
<button class="same" onclick="document.title = 'list'">Keep</button><button class="clear">Wish</button>`;

/** Words a style draws where nobody sees them, by how; the last shows, past the box that cuts off the one it stands in. */
const DRAWN = `<!doctype html><meta charset="utf-8"><title>T</title><style>
  .cut { width: 200px; overflow: hidden; position: relative } .cut b::after { content: "cut off"; position: absolute; left: 300px }
  .fixed::after { content: "beside"; position: fixed; left: 3000px; top: 0 }
  .past { width: 80px; height: 20px; overflow: hidden } .past::after { content: "past it"; position: absolute; left: 300px; top: 60px }
  .indent { width: 120px; height: 24px; text-indent: 100%; white-space: nowrap; overflow: hidden }
</style>
<div class="cut"><b>One</b></div><p class="fixed">Two</p><div class="past">Three</div><div class="indent">Four</div>`;

test('what a style draws in place of the words is what a person reads, and presses', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  for (const [way, run] of [
    ['test', (line: string) => runSentence(page, line, { timeout: 1000 })],
    ['session', (line: string) => runOnDriver(host, line, { timeout: 1000 })],
  ] as const) {
    await page.setContent(INSTEAD);
    for (const line of [
      'the "Add to bag" Button is visible',
      'any Text contains "Add to bag"',
      'the "Add to cart" Button is visible',
      'any Text contains "Add to cart"',
      'the "Swapped" Text is visible',
      'any Text contains "Total: 40"',
      'the "Add to list" Button is visible',
      'any Text contains "Add to list"',
      'the "Add to wishes" Button is visible',
      // The button with a sign alone shows, and is not called by the words nobody sees.
      'exactly 5 Buttons are visible',
      'the "Shut" Button is not visible',
      'the "Nothing" Button is not visible',
      ...['Buy', 'Order', 'Old', 'Shut', 'hid', 'Away', 'inside', 'Keep'].map(
        (w) => `no Text contains "${w}"`,
      ),
    ])
      await assert.doesNotReject(run(`ensure ${line}`), `${way}: ${line}`);
    for (const [line, title] of [
      ['click the "Add to bag" Button', 'bag'],
      ['click the "Add to cart" Button', 'cart'],
      ['click the "Swapped" Text', 'swap'],
      ['click the "Add to list" Button', 'list'],
    ] as const) {
      await run(line);
      assert.equal(await page.title(), title, `${way}: ${line}`);
    }
    await page.setContent(DRAWN);
    for (const words of ['cut off', 'beside', 'Four'])
      await assert.doesNotReject(run(`ensure no Text contains "${words}"`), `${way}: ${words}`);
    await run('ensure any Text contains "past it"');
  }
});
