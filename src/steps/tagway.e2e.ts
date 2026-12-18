// A tag may do a verb its own way (Dan, 2026-12-17 night review): on a thing carrying the tag, the
// verb runs the tag's steps; a type's own way for the verb comes first.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { registerCategory, unregisterCategory } from '../describe/index.ts';
import { useGrammar } from './core.ts';
import { runSentence } from './run.ts';

const PAGE = `
  <div class="promo" style="padding:20px">Promo</div>
  <div class="own" style="padding:20px">Own</div>
  <script>
    window.seen = [];
    for (const k of ['click', 'dblclick', 'contextmenu'])
      document.addEventListener(k, (e) => seen.push(e.target.className + ' ' + k));
  </script>`;

test("a verb on a thing carrying a tag runs the tag's way; the type's own way comes first", async (t: TestContext) => {
  useGrammar({
    tags: { tapped: { about: 'Clicked by a double click.', verbs: { click: 'double-click it' } } },
  });
  registerCategory('Promo Card', { roles: [], css: '.promo', tags: ['tapped'] } as never);
  registerCategory('Own Card', {
    roles: [],
    css: '.own',
    tags: ['tapped'],
    verbs: { click: 'right-click it' },
  } as never);
  t.after(() => {
    unregisterCategory('Promo Card');
    unregisterCategory('Own Card');
    useGrammar(undefined);
  });
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(PAGE);
  await runSentence(page, 'click the Promo Card', { timeout: 3000 });
  const promo = (await page.evaluate(() => (window as any).seen)) as string[];
  assert.ok(promo.includes('promo dblclick'), promo.join(', '));
  await page.evaluate(() => {
    (window as any).seen = [];
  });
  await runSentence(page, 'click the Own Card', { timeout: 3000 });
  const own = (await page.evaluate(() => (window as any).seen)) as string[];
  assert.ok(own.includes('own contextmenu'), own.join(', '));
  assert.ok(!own.includes('own dblclick'), own.join(', '));
});
