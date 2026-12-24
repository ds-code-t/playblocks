// A page of frames (`<frameset>`), and one that shows another in an object: what a frame shows is in that Frame,
// whichever site it is of, and the Page is all of them together, as a person sees it. So a check that something is in none, or not on the Page, fails where
// it is in sight, and a line that says a Frame works in that one; on a page and on a live session alike, and in a
// check of the past. Its kept copy draws each frame where it stood.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver, frameDrawing } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { drawFrame, frameOf } from '../snapshot/index.ts';
import { ariaOf } from './axtree.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const MENU = `<title>Menu</title><h1>Shop</h1><button onclick="this.textContent = 'Opened'">Open</button>`;
const ORDERS = `<title>Orders</title><table><tr><th>Name</th><th>State</th></tr><tr><td>Ada</td><td id="s">Late</td></tr></table>
<button onclick="this.textContent = 'Pressed'">Send</button><label>Note <input></label><p style="margin-top: 1500px">Far below</p>`;
const shop = (site: string, rows = 'rows') =>
  `<title>Shop</title><frameset cols="40%,60%"><frame title="Menu" src="/menu"><frame title="Orders" src="http://${site}.test/${rows}"><noframes><body>No frames here</body></noframes></frameset>`;
/** The pages by their path: the orders on the shop's site, on another one, and in a page of frames in a frame. */
const PAGES: Record<string, string> = {
  '/own': shop('shop'),
  '/other': shop('bank'),
  '/deep': shop('shop', 'inner'),
  '/object': `<title>Shop</title><iframe title="Menu" src="/menu"></iframe><object title="Orders" type="text/html" data="/rows"><p>No frames here</p></object>`,
  '/embed': `<title>Shop</title><iframe title="Menu" src="/menu"></iframe><embed title="Orders" type="text/html" src="http://bank.test/rows" width="400" height="200">`,
  '/inner': `<frameset rows="70%,30%"><frame title="List" src="http://bank.test/rows"><frame title="Foot" src="/foot"></frameset>`,
  '/menu': MENU,
  '/foot': '<p>By the shop</p>',
  '/rows': ORDERS,
};

/** Lines that hold, and lines that do not, as the page first shows; then what works in a frame. */
const HOLD = [
  'ensure the "Orders" Frame contains "Ada"',
  'ensure the Table in the "Orders" Frame exists',
  'ensure the "Menu" Frame does not contain "Ada"',
  'ensure the Page contains "Late", and ensure the Page contains "Shop"',
  'ensure the "Late" Match in the Page exists',
  'ensure the "Late" Text exists, and ensure the "Name" Column contains "Ada"',
  'ensure the Page does not contain "No frames", and ensure no Text contains "No frames"',
  'ensure the title is "Shop"',
];
const FAIL = [
  'ensure no Table exists in the "Orders" Frame',
  'ensure the "Orders" Frame does not contain "Ada"',
  'ensure the "Orders" Frame is empty',
  'ensure no Text contains "Late"',
  'ensure the Page does not contain "Late"',
  'ensure no "Late" Match in the Page',
  'in the "Menu" Frame, ensure the "Send" Button exists',
];
const WORK = [
  'in the "Orders" Frame, click the Button, then ensure the "Pressed" Button is visible',
  'in the Page, click the "Open" Button',
  'ensure the "Opened" Button in the "Menu" Frame exists',
  'enter "soon" into the "Note" Textbox, then ensure the "Orders" Frame contains "Pressed"',
  'ensure the "Note" Textbox is "soon"',
  'click the "Far below" Text',
];

const serve = (page: Page) =>
  page.route('**/*', (r) =>
    r.fulfill({ contentType: 'text/html', body: PAGES[new URL(r.request().url()).pathname] ?? '' }),
  );
const launch = () => {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
};

test('what a frame of a page of frames shows is in it, and on the Page', async (t) => {
  const browser = await launch();
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  const wrong: string[] = [];
  for (const [path, how] of [
    ...['own', 'other', 'deep'].flatMap((p) => [
      [p, 'page'],
      [p, 'session'],
    ]),
    ...[
      ['object', 'page'],
      ['embed', 'session'],
    ],
  ]) {
    const page = await browser.newPage();
    await serve(page);
    await page.goto(`http://shop.test/${path}`, { waitUntil: 'networkidle' });
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    const run = (line: string, timeout: number) =>
      withScope('test', 'frames', () =>
        how === 'page' ? runSentence(page, line, { timeout }) : runOnDriver(host, line, { timeout }),
      ).then(
        () => 'it held',
        (e: Error) => e.message,
      );
    for (const line of [...HOLD, ...WORK]) {
      const got = await run(line, 2000);
      if (got !== 'it held') wrong.push(`${path}, ${how}: ${line}: ${got}`);
      if (line !== HOLD.at(-1)) continue;
      for (const no of FAIL) if ((await run(no, 0)) === 'it held') wrong.push(`${path}, ${how}: ${no} held`);
    }
    await page.close();
  }
  assert.deepEqual(wrong, []);
});

test('its kept copy draws each frame where it stood, and what a screen reader is told is asked of it', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  await serve(page);
  await page.goto('http://shop.test/other', { waitUntil: 'networkidle' });
  const read = await new BrowserDriver(page).read();
  const { drawing, assets } = await frameDrawing(page, read.drawn, read.sheets);
  const copy = await browser.newPage({ viewport: { width: 800, height: 500 } });
  await copy.setContent(drawFrame(frameOf(read.file(), drawing), (n) => assets.get(n)));
  const boxes = (of: Page, css: string) =>
    of.locator(css).evaluateAll((all) => all.map((e) => JSON.stringify(e.getBoundingClientRect())));
  assert.deepEqual(await boxes(copy, 'img'), await boxes(page, 'frame'));
  assert.match(await ariaOf(page), /iframe/);
});

const PAST = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const PAGES = ${JSON.stringify(PAGES)};
const said = (line: string) => pb(line, { timeout: 0 }).then(() => 'it held', (e: Error) => e.message);
for (const path of ['own', 'other', 'deep', 'object', 'embed'])
  test(path, async ({ page }) => {
    await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: PAGES[new URL(r.request().url()).pathname] ?? '' }));
    await page.goto('http://shop.test/' + path, { waitUntil: 'networkidle' });
    await pb('ensure the "Orders" Frame contains "Late"');
    await page.waitForTimeout(300);
    for (const f of page.frames()) await f.evaluate(() => { const s = document.getElementById('s'); if (s) s.textContent = 'Paid'; });
    await pb('ensure the "Orders" Frame contains "Paid", and ensure the Page does not contain "Late"');
    await pb('ensure the "Orders" Frame contained "Late" in the last 20 seconds');
    await pb('ensure the Page contained "Late" in the last 20 seconds');
    await pb('in the "Orders" Frame, ensure the "Late" Text was visible in the last 20 seconds');
    for (const no of [
      'ensure the "Menu" Frame contained "Late" in the last 20 seconds',
      'ensure no "Late" Text was visible in the last 20 seconds',
      'in the "Orders" Frame, ensure no "Late" Text was visible in the last 20 seconds',
      'ensure the Page contained "No frames" in the last 20 seconds',
    ])
      expect(await said(no), no).not.toBe('it held');
  });
test('what an object shows out of sight nobody saw', async ({ page }) => {
  await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: PAGES[new URL(r.request().url()).pathname] ?? '' }));
  await page.goto('http://shop.test/object', { waitUntil: 'networkidle' });
  const says = (words) => page.frames().at(-1)!.evaluate((w) => { document.getElementById('s')!.textContent = w; }, words);
  const sight = (how) => page.locator('object').evaluate((o, h) => { o.style.visibility = h; }, how);
  for (const [how, words] of [['hidden', 'Late'], ['hidden', 'Lost'], ['hidden', 'Late'], ['visible', 'Late']]) {
    await sight(how);
    await says(words);
    await page.waitForTimeout(300);
  }
  await pb('ensure the "Late" Text was visible in the last 20 seconds');
  expect(await said('ensure the "Lost" Text was visible in the last 20 seconds')).not.toBe('it held');
});
`;

test('a check of the past looks in a frame of a page of frames, and on the Page', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/past.spec.ts': PAST,
  });
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 6 });
});
