// A drawing is read as any page is: the words in one that stands in the page, wherever in it and however large it
// is drawn, and those of one that a frame, an object or the tab shows as a page of its own. So is a page served as
// XML, whose elements a browser names in small letters. In a test and on a live session, now and in the past.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const SVG = 'http://www.w3.org/2000/svg';
const PLAN = `<svg xmlns="${SVG}" width="300" height="150"><rect width="300" height="150" fill="#eee"/>
<text x="20" y="30">Drawn words</text><a href="#hall"><text x="20" y="130" fill="blue">Open the hall</text></a>
<text x="20" y="80" visibility="hidden">Kept back</text>
<foreignObject x="150" width="150" height="100"><button xmlns="http://www.w3.org/1999/xhtml" onclick="this.textContent = 'Zoomed'">Zoom</button></foreignObject>
<script>
setTimeout(() => {
  const t = document.createElementNS('${SVG}', 'text');
  for (const [k, v] of [['x', 20], ['y', 105]]) t.setAttribute(k, v);
  t.textContent = 'Flash sale';
  document.documentElement.append(t);
  setTimeout(() => t.remove(), 500);
}, 600);
</script></svg>`;
const STRICT = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Strict</title></head><body><p>Strict words</p>
<label>Name <input id="n"/></label><button onclick="this.textContent = 'Sent'">Send</button>
<table><tr><td>Cell one</td></tr></table><svg xmlns="${SVG}" width="100" height="100"><text x="5" y="90">In it</text></svg></body></html>`;

/** A server of the drawing and the strict page, and of any page a test gives: another port's name is another site. */
async function serve(
  t: TestContext,
  pages: Record<string, string> = {},
): Promise<{ at: string; other: string }> {
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname;
    const [type, body] =
      path === '/plan.svg'
        ? ['image/svg+xml', PLAN]
        : path === '/strict'
          ? ['application/xhtml+xml', STRICT]
          : path === '/feed.xml'
            ? ['text/xml', '<orders><order>Order seven</order></orders>']
            : ['text/html; charset=utf-8', pages[path] ?? ''];
    res.setHeader('content-type', type).end(body);
  });
  t.after(() => server.close());
  await new Promise<void>((ok) => server.listen(0, ok));
  const { port } = server.address() as AddressInfo;
  return { at: `http://127.0.0.1:${port}`, other: `http://localhost:${port}` };
}

/** What each line does on a page, drawn anew for it: nothing for one that holds, else how it fails. */
async function lines(t: TestContext, all: [url: string, lines: [line: string, fails?: RegExp][]][]) {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    args: ['--site-per-process'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  for (const [url, said] of all)
    for (const [line, fails] of said)
      for (const [way, run] of [
        ['test', () => runSentence(page, line, { timeout: 1000 })],
        ['session', () => runOnDriver(host, line, { timeout: 1000 })],
      ] as const) {
        if (url.startsWith('http')) await page.goto(url);
        else await page.setContent(url);
        const told = `${way}, ${url.slice(0, 60)}: ${line}`;
        if (fails) await assert.rejects(run(), fails, told);
        else await run().catch((e: Error) => assert.fail(`${told}: ${e.message}`));
      }
}

test('a drawing a frame or an object shows as a page of its own is read as that page', async (t) => {
  const frame = (src: string) => `<iframe src="${src}" width="320" height="170"></iframe>`;
  const pages: Record<string, string> = {};
  const { at, other } = await serve(t, pages);
  Object.assign(pages, {
    '/frame': frame('/plan.svg'),
    '/other': frame(`${other}/plan.svg`),
    '/deep': frame('/frame'),
    '/object': '<object data="/plan.svg" type="image/svg+xml">No drawings here</object>',
    '/embed': '<embed src="/plan.svg" type="image/svg+xml">',
    '/framed-strict': frame('/strict'),
    '/framed-feed': frame('/feed.xml'),
  });
  const drawn: [string, RegExp?][] = [
    ['ensure any Text contains "Drawn words"'],
    ['ensure no Text contains "Drawn"', /it holds for 1 of/],
    ['ensure no "Drawn" Match in the Page', /it holds for 1 of/],
    ['ensure the Page contains "Open the hall"'],
    ['ensure no Text contains "Kept back"'],
    ['click the "Open the hall" Link'],
    ['click the "Zoom" Button, then ensure the "Zoomed" Button is visible'],
  ];
  const strict: [string, RegExp?][] = [
    ['ensure no Text contains "Strict"', /it holds for 1 of/],
    ['ensure the 1st Cell is "Cell one"'],
    ['ensure any Text contains "In it"'],
    ['enter "Ada" into the "Name" Textbox, then ensure the "Name" Textbox is "Ada"'],
    ['in the Page, click the "Send" Button, then ensure the "Sent" Button is visible'],
  ];
  await lines(t, [
    ...['/frame', '/other', '/deep', '/object', '/embed', '/plan.svg'].map((path): [string, typeof drawn] => [
      at + path,
      drawn,
    ]),
    [`${at}/strict`, strict],
    [`${at}/framed-strict`, strict],
    [`${at}/framed-feed`, [['ensure no Text contains "Order seven"', /it holds for 1 of/]]],
  ]);
});

test('words of a drawing are as large as they are drawn, wherever they stand in it', async (t) => {
  const chart = `<svg width="400" height="300">${[20, 80, 140, 200, 290]
    .map((y, i) => `<text x="150" y="${y}">Row ${i + 1}</text>`)
    .join('')}<text x="10" y="150" transform="rotate(-90 60 150)">Axis</text>
    <text x="300" y="150" font-size="12" transform="rotate(-90 300 150)">i</text><text x="350" y="250">1</text></svg>
    <svg width="400" height="100" viewBox="0 0 40 10"><rect width="40" height="4"/><text x="1" y="8" font-size="2">Drawn ten times as large</text>
    <text x="1" y="3" font-size="2" style="color: #fff" fill="#fff">White on dark</text></svg>
    <svg width="40" height="10" viewBox="0 0 400 100"><text x="10" y="50">Drawn small</text></svg>`;
  await lines(t, [
    [
      chart,
      [
        ...[
          'Row 1',
          'Row 2',
          'Row 3',
          'Row 4',
          'Row 5',
          'Axis',
          '1',
          'i',
          'Drawn ten times as large',
          'White on dark',
        ].map((words): [string] => [`ensure the "${words}" Text is visible`]),
        ['ensure no Text contains "Row 5"', /it holds for 1 of/],
        ['ensure the "Drawn small" Text is visible', /too small to read/],
        ['click the "Row 4" Text'],
        ['click the "Drawn ten times as large" Text'],
      ],
    ],
  ]);
});

test('a check of the past looks in such pages, too', async (t) => {
  const { at, other } = await serve(t, { '/shop': '<iframe id="f" width="320" height="170"></iframe>' });
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'past.spec.ts': `import { expect, pb, test } from 'playblocks';
for (const src of ['${at}/plan.svg', '${other}/plan.svg'])
  test('of ' + src, async ({ page }) => {
    await page.goto('${at}/shop');
    await page.evaluate((to) => { document.getElementById('f').src = to; }, src);
    await pb('wait for 2 seconds');
    await pb('ensure no Text contains "Flash"');
    await pb('in the last 5 seconds, ensure the "Flash sale" Text was visible');
    await expect(pb('in the last 5 seconds, ensure no Text contained "Flash"')).rejects.toThrow(/no, it did/);
  });
`,
  });
  const r = await runTests(dir, {});
  assert.deepEqual([r.passed, r.failed], [2, 0], JSON.stringify(r.failures));
});
