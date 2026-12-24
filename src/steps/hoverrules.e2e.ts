// What shows only while the mouse is over something else is there, and a line that wants it says where a person
// would hover first: whichever way the page's sheets write that rule. Held against Chrome, which shows it then. In
// a test and on a live session.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const TAILWIND = 'group-hover:block group-hover:opacity-100';
const row = (css: string, inner = 'x', cls = 'row') =>
  `<style>.x { display: none } .faded { opacity: 0 } ${css}</style>
   <div class="${cls}" id="over" style="width: 300px"><span>Order 7</span> <button class="${inner}">Edit</button></div>`;

/** Pages whose button shows while the mouse is over `#over`. */
const SHOWS = [
  row('.row:hover .x { display: inline }'),
  row(':is(.a, .row):hover .x { display: inline }'),
  row('.row:is(:hover, :focus-within) .x { display: inline }'),
  row('.a:hover .x, .row:where(:hover, :active) > .x { display: inline }'),
  row('.row { &:hover .x { display: inline } }'),
  row('.a, .row { color: red; &:hover { @media (width > 1px) { .x { display: inline } } } }'),
  row('.x { .row:hover & { display: inline } }'),
  row(
    String.raw`@layer utilities { .hidden { display: none } .group-hover\:block { &:is(:where(.group):hover *) { @media (hover: hover) { display: block; } } } }`,
    `hidden ${TAILWIND}`,
    'group',
  ),
  row(
    String.raw`.group-hover\:opacity-100 { &:is(:where(.group):hover *) { @media (hover: hover) { opacity: 100%; } } }`,
    `faded ${TAILWIND}`,
    'group',
  ),
  // One beside what the mouse is over, and one in a component whose own sheet says it.
  `<style>.x { display: none } #over:hover + .x { display: block }</style><p id="over">Order 7</p><div class="x"><button>Edit</button></div>`,
  `<x-row></x-row><script>{ const root = document.querySelector('x-row').attachShadow({ mode: 'open' });
   root.innerHTML = '<style>.x { display: none } .row { &:hover .x { display: inline } }</style><div class="row" id="over">Order 7 <button class="x">Edit</button></div>'; }</script>`,
];
/** And whose button the mouse does not bring, wherever it is. */
const NEVER = [
  row('.open:hover .x { display: inline }'),
  row('.row:hover .x { color: red }'),
  row('.row:hover .x { opacity: 0% }', 'x faded'),
  row('.row:not(:hover) .y { display: inline }'),
];

test('what the mouse brings is told of every way a rule is written', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  const run = {
    test: (line: string) => runSentence(page, line, { timeout: 400 }),
    session: (line: string) => runOnDriver(host, line, { timeout: 400 }),
  };
  const isSeen = () => page.locator('button').evaluate((b) => b.checkVisibility({ opacityProperty: true }));
  for (const [html, shows] of [
    ...SHOWS.map((h) => [h, true] as const),
    ...NEVER.map((h) => [h, false] as const),
  ]) {
    await page.setContent(html);
    await page.mouse.move(700, 500);
    assert.equal(await isSeen(), false, html);
    await page.hover('#over', { position: { x: 5, y: 5 } });
    assert.equal(await isSeen(), shows, `Chrome: ${html}`);
    await page.mouse.move(700, 500);
    for (const [way, on] of Object.entries(run)) {
      const told = `${way}: ${html}`;
      if (!shows) {
        await on('ensure no "Edit" Button exists').catch((e: Error) => assert.fail(`${told}: ${e.message}`));
        continue;
      }
      await assert.rejects(on('ensure no "Edit" Button exists'), /it holds for 1 of 1/, told);
      await assert.rejects(on('click the "Edit" Button'), /a person would first hover over .*Order 7/, told);
    }
  }
});
