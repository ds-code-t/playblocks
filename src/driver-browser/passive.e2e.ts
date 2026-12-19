// A run locked to the most passive level never reads a page from inside it (Dan, 2026-12-17): where
// the capture would need the in-page reader, it is refused, saying why. A page's size never sends
// it to the in-page reader.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { RECIPES } from '../snapshot/index.ts';
import { BrowserDriver, passiveLock } from './index.ts';

test('locked to passive, the in-page reader is refused; otherwise it is used', async (t) => {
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
  // One capture that may only be taken from outside (quiet diagnosis) refuses it the same way.
  await assert.rejects(
    d.snapshot(walker, { outsideOnly: true }),
    /cannot be read passively: the recipe asks for the walker/,
  );
  assert.ok((await d.snapshot(RECIPES.step, { outsideOnly: true })).html.includes('Save'));
  passiveLock.on = () => true;
  t.after(() => {
    passiveLock.on = () => false;
  });
  await assert.rejects(d.snapshot(walker), /cannot be read passively: the recipe asks for the walker/);
  // From outside it still reads.
  assert.ok((await d.snapshot()).html.includes('Save'));
});

test('a page of over 30,000 nodes is read from outside, locked to passive too', async (t) => {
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
  const read = async () => {
    const file = await d.snapshot();
    assert.equal(d.lastBase?.base, 'domsnapshot');
    assert.equal(file.sources?.[0]?.name, 'domsnapshot');
    assert.ok((file.sources?.[0]?.nodes ?? 0) > 24_000);
    assert.match(file.html, /<input [^>]*id="q7999" data-pb-shown="Row 7999"/);
    assert.match(file.html, />Last of all<\/button>/);
  };
  await read();
  passiveLock.on = () => true;
  t.after(() => {
    passiveLock.on = () => false;
  });
  await read();
});
