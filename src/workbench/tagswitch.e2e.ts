// The word tags' "shown in menus" switch: in the profile's tree, each tag has a check box; off, the
// step menus leave out the words carrying it.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';
import { openKind } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('a tag switched out of the menus in the tree: its words leave the menus', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
  });
  defineIn(dir, 'tag', 'mouse', { above: true, about: 'Done with the mouse.', words: ['hover over'] });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  const offered = () =>
    page.evaluate(() => (window as any).pbSchema.grammar.verb.includes('hover over') as boolean);
  assert.equal(await offered(), true);
  await openKind(page, 'tag');
  const box = page.locator('.pf-entry:has(.name:text-is("mouse")) .pf-menus input');
  await box.waitFor();
  assert.equal(await box.isChecked(), true);
  await box.uncheck();
  await page.waitForFunction(() => !(window as any).pbSchema.grammar.verb.includes('hover over'));
  assert.deepEqual(readDefinitionFile(join(dir, 'profiles/default/tags/mouse.ts'))?.parts, {
    above: true,
    about: 'Done with the mouse.',
    words: ['hover over'],
    menus: false,
  });
  await page.locator('.pf-entry:has(.name:text-is("mouse")) .pf-menus input:not(:checked)').waitFor();
});
