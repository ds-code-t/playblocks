// Below the level page a capture never reads a page from inside it: where it would need the reader
// in the page, it is refused by the one rule, saying why. A page's size never sends it to the reader
// in the page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { RECIPES } from '../snapshot/index.ts';
import type { Reach } from '../registry/index.ts';
import { BrowserDriver } from './index.ts';

const at = (level: Reach['level']): Reach => ({ level, part: 'steps', from: 'master' });

test('below the level page the reader in the page is refused; at page it is used', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<button>Save</button>');
  const d = new BrowserDriver(page);
  const walker = { ...RECIPES.step, base: 'walker' as const };
  assert.ok((await d.snapshot(walker)).html.includes('Save'));
  assert.ok((await d.snapshot(walker, { reach: at('page') })).html.includes('Save'));
  for (const level of ['outside', 'isolated'] as const)
    await assert.rejects(
      d.snapshot(walker, { reach: at(level) }),
      new RegExp(
        `reading this page in the page \\(the recipe asks for the walker\\) needs the level page, and the level in force here is ${level} \\(intrusiveness.steps, from master\\)`,
      ),
    );
  // From outside it still reads.
  assert.ok((await d.snapshot(RECIPES.step, { reach: at('outside') })).html.includes('Save'));
});

test('a page of over 30,000 nodes is read from outside, at the level outside too', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<h1>Rows</h1><div id="rows"></div><button>Last of all</button>');
  const nodes = await page.evaluate(() => {
    const rows = document.getElementById('rows')!;
    const parts: string[] = [];
    for (let i = 0; i < 8000; i++)
      parts.push(`<p><label for="q${i}">Row ${i}</label> <input id="q${i}"></p>`);
    rows.innerHTML = parts.join('');
    const all = document.createTreeWalker(document, NodeFilter.SHOW_ALL);
    let n = 1;
    while (all.nextNode()) n++;
    return n;
  });
  assert.ok(nodes > 30_000, `${nodes} nodes`);
  const d = new BrowserDriver(page);
  const read = async (reach?: Reach) => {
    const file = await d.snapshot(RECIPES.step, { reach });
    assert.equal(d.lastBase?.base, 'domsnapshot');
    assert.equal(file.sources?.[0]?.name, 'domsnapshot');
    assert.ok((file.sources?.[0]?.nodes ?? 0) > 24_000);
    assert.match(file.html, /<input [^>]*id="q7999" data-pb-shown="Row 7999"/);
    assert.match(file.html, />Last of all<\/button>/);
  };
  await read();
  await read(at('outside'));
});
