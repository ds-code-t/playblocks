// Phase 48: data files as blocks. A data file opens in block style (nested data folding open with
// key and type labels, a list of records as a table, irregular data as JSON), locked until
// unlocked; saving changes only what was edited, so the file's comments and layout stay.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SHOP = `# The demo shop's data
owner:
  name: Ada   # who runs it
  open: true
orders:
  - id: A-1
    qty: 2
  - id: B-2
    qty: 5
odd:
  - 1
  - [2, 3]
  - { four: 4 }
`;

test('data files as blocks: tables, folding blocks with type labels, irregular data as JSON', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'data/shop.yaml': SHOP });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('#data-list li[data-key="shop"] button');
  await page.waitForSelector('#data-dialog[open] #data-blocks .dblock');
  // The owner is a map of simple values, each with its type; orders is a table; odd is JSON.
  assert.equal(await page.textContent('[data-path="owner.name"] .dtype'), 'string');
  assert.equal(await page.textContent('[data-path="owner.open"] .dtype'), 'true/false');
  assert.equal(await page.locator('[data-path="orders"] table.dtable tbody tr').count(), 2);
  assert.match((await page.inputValue('[data-path="odd"] textarea')) ?? '', /"four": 4/);
  // Locked: inputs are read-only until unlocked (two clicks: the warning, then unlock).
  assert.equal(await page.getAttribute('[data-path="owner.name"] input', 'readonly'), '');
  await page.click('#data-unlock');
  await page.click('#data-unlock');
  await page.fill('[data-path="orders"] tbody tr:nth-child(2) td:nth-child(2) input', '7');
  await page.press('[data-path="orders"] tbody tr:nth-child(2) td:nth-child(2) input', 'Tab');
  await page.click('#data-save');
  await page.waitForFunction(() => /^Saved shop/.test(document.querySelector('#status')!.textContent ?? ''));
  assert.equal(readFileSync(join(dir, 'data/shop.yaml'), 'utf8'), SHOP.replace('qty: 5', 'qty: 7'));
});
