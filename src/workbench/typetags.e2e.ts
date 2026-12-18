// A type's tags as a checklist (Dan, 2026-12-17 night review): the part opens a check box per tag of
// the library in force, a profile's own tags among them; ticking one writes it into the type's tags.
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

const TYPES = 'categories:\n  Promo Card:\n    query: css=.promo\n    tags:\n      - draggable\n';

test("a type's tags are a checklist of the tag library in force", async (t: TestContext) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'categories.selectors.yaml': TYPES,
    // The project's own tag, added in its grammar.
    'grammar.json': `${JSON.stringify({ tags: { pinnable: { about: 'It can be pinned to the top.' } } })}\n`,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.evaluate(() => (window as any).pbDefEditor.open('Promo Card'));
  await page.waitForFunction(() => (window as any).pbDefEditor.state()?.parts?.includes('tags'));
  const at = await page.evaluate(() => {
    const ws = (window as any).pbSelection.editors.get('definition').ws;
    const part = ws.getAllBlocks(false).find((b: any) => b.getField('V')?.pick_ === 'tags');
    const r = part.getField('V').getSvgRoot().getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.click(at.x, at.y);
  await page.waitForSelector('.pb-checklist input[value="pinnable"]');
  assert.equal(await page.isChecked('.pb-checklist input[value="draggable"]'), true);
  // Each tag says what it means on hover; the grammar's hidden and locked tags are not offered.
  assert.match(
    (await page.getAttribute('.pb-checklist label:has(input[value="pinnable"])', 'title')) ?? '',
    /pinned/,
  );
  assert.equal(await page.locator('.pb-checklist input[value="reserved"]').count(), 0);
  await page.check('.pb-checklist input[value="pinnable"]');
  await page.mouse.click(5, 5);
  await page.click('#def-save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#def-note')?.textContent ?? ''));
  const text = readFileSync(join(dir, 'categories.selectors.yaml'), 'utf8');
  assert.match(text, /tags:\n\s+- draggable\n\s+- pinnable/);
});
