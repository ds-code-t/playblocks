// Batches 10 and 11 (design.md, locked 2026-12-07 10:12 and 16:08): the build of G129 to G150.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { registerCategory } from '../describe/index.ts';
import { runSentence } from './run.ts';

async function launch(): Promise<Browser> {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

test('G136: a label wrapped round a dropdown names it by its own words, not the options', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <label>Country <select><option>France</option><option>Spain</option></select></label>
      <label>Size <select class="pick"><option>SM</option><option>LG</option></select></label>`);
    const ok = (s: string) => runSentence(page, s, { timeout: 2000 });
    await ok('select "Spain" in the "Country" Dropdown');
    assert.equal(await page.locator('select').first().inputValue(), 'Spain');
    await ok('ensure the "Country" Dropdown is displayed');
    registerCategory('Picker', { query: 'css=select.pick' });
    await ok('select "LG" in the "Size" Picker');
    assert.equal(await page.locator('select.pick').inputValue(), 'LG');
    await ok('ensure the "Size" Picker is displayed');
  } finally {
    await browser.close();
  }
});

test('G139: "x" in a class name is no close sign; the drawn glyph and icon names still are', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <div class="x-panel"><button class="x-btn x-btn-default" onclick="this.dataset.hit=1"><span class="x-btn-inner"></span></button>
      <span class="x-tool x-tool-close" role="button" tabindex="0" style="display:inline-block;width:16px;height:16px" onclick="this.dataset.hit=1"></span></div>
      <button class="bi bi-x" id="b2" onclick="this.dataset.hit=1" style="width:20px;height:20px"></button>
      <button id="b3" onclick="this.dataset.hit=1">×</button>`);
    const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
    await ok('click every Close Button');
    assert.equal(await page.locator('.x-btn').getAttribute('data-hit'), null);
    assert.equal(await page.locator('.x-tool-close').getAttribute('data-hit'), '1');
    assert.equal(await page.locator('#b2').getAttribute('data-hit'), '1');
    assert.equal(await page.locator('#b3').getAttribute('data-hit'), '1');
  } finally {
    await browser.close();
  }
});
