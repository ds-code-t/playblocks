// A type's accepts as a checklist (the open gaps, 2026-12-17): the part opens a check box per state
// the menus offer; ticking one writes it into the type's accepts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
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

const TYPES =
  'categories:\n  Promo Card:\n    query: css=.promo\n    accepts:\n      states:\n        - visible\n';

test("a type's accepts is a checklist of the menus' states", async (t: TestContext) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'categories.selectors.yaml': TYPES,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.evaluate(() => (window as any).pbDefEditor.open('Promo Card'));
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.parts?.includes('acceptsStates'));
  const at = await page.evaluate(() => {
    const ws = (window as any).pbSelection.editors.get('definition').ws;
    const part = ws.getAllBlocks(false).find((b: any) => b.getField('V')?.pick_ === 'states');
    const r = part.getField('V').getSvgRoot().getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.click(at.x, at.y);
  await page.waitForSelector('.pb-checklist input[value="checked"]');
  assert.equal(await page.isChecked('.pb-checklist input[value="visible"]'), true);
  await page.check('.pb-checklist input[value="checked"]');
  await page.mouse.click(5, 5);
  await page.click('#def-save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#def-note')?.textContent ?? ''));
  const text = readFileSync(join(dir, 'categories.selectors.yaml'), 'utf8');
  assert.match(text, /accepts:\n\s+states:\n\s+- visible\n\s+- checked/);
});
