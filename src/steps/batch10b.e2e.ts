// Batches 10 and 11, the restarted build (2026-12-08): G132 (reference icons from eight libraries),
// G141 (pseudo-elements read as drawn content), G144 (colour decides severity once identified).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, firefox } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { ICON_REFS } from '../snapshot/iconrefs.ts';
import { runSentence } from './run.ts';

async function launch(which: 'chromium' | 'firefox' = 'chromium'): Promise<Browser> {
  if (which === 'firefox') return firefox.launch();
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

const hit = async (page: import('@playwright/test').Page, s: string) => {
  await page.evaluate(() => {
    for (const e of document.querySelectorAll('[data-hit]')) e.removeAttribute('data-hit');
  });
  await runSentence(page, s, { timeout: 1500 });
  return page.evaluate(() => [...document.querySelectorAll('[data-hit]')].map((e) => e.id).join(','));
};

test('G132: reference pictures from all eight permissive libraries, each matched as a last resort', async (t) => {
  const libs = new Set(Object.values(ICON_REFS).flatMap((r) => r.map(([l]) => l)));
  assert.deepEqual([...libs].sort(), [
    'bootstrap',
    'carbon',
    'fluent',
    'heroicons',
    'lucide',
    'material',
    'phosphor',
    'tabler',
  ]);
  for (const [meaning, refs] of Object.entries(ICON_REFS)) assert.equal(refs.length, 8, meaning);
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const svgOf = (lib: string, meaning: string) =>
    ICON_REFS[meaning].find(([l]) => l === lib)![1].replace('<svg ', '<svg width="24" height="24" ');
  await page.setContent(`
    <button id="a" onclick="this.dataset.hit=1">${svgOf('phosphor', 'settings')}</button>
    <button id="b" onclick="this.dataset.hit=1">${svgOf('carbon', 'search')}</button>
    <button id="c" onclick="this.dataset.hit=1">${svgOf('heroicons', 'delete')}</button>`);
  assert.equal(await hit(page, 'click the Settings Button'), 'a');
  assert.equal(await hit(page, 'click the Search Button'), 'b');
  assert.equal(await hit(page, 'click the Delete Button'), 'c');
});
