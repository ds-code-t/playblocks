// Deltas on references (the open gaps, 2026-12-17): the value picker on a reference asks "change
// just here / make my own copy / edit the original"; a change just here is kept as changes on the
// reference (a delta), shown as a tree, and the chip keeps the reference's own style.
import assert from 'node:assert/strict';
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

const SPEC = `import { pb, test } from 'playblocks';

test('d', async () => {
  await pb('log "{{ada}}"');
});
`;

test('a change just here on a reference is a delta, shown as a tree', async (t: TestContext) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'd.spec.ts': SPEC,
    'data/ada.yaml': 'name: Ada\nrole: admin\n',
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=d.spec.ts`);
  await page.waitForSelector('body[data-opened="d.spec.ts"]');
  await page.evaluate(() => {
    const v = (window as any).pbWorkspace
      .getAllBlocks(false)
      .find((b: any) => b.type === 'sb_value' && /ada/.test(b.value_()));
    v.pickRef_(v.cut_.segs.findIndex((x: any) => x.t === 'ref'));
  });
  await page.waitForSelector('#pill-magnifier:not([hidden]) #pill-delta:not([disabled])');
  await page.click('#pill-delta');
  await page.waitForSelector('#data-dialog[open]');
  await page.evaluate(() => {
    const ta = document.querySelector('#data-text') as HTMLTextAreaElement;
    ta.readOnly = false;
    ta.value = JSON.stringify({ name: 'Ada', role: 'guest' });
  });
  await page.click('#data-copy');
  await page.waitForSelector('#pill-delta-tree');
  assert.match((await page.textContent('#pill-delta-tree')) ?? '', /role\s*set to "guest"/);
  const value = await page.evaluate(
    () =>
      (window as any).pbWorkspace
        .getAllBlocks(false)
        .find((b: any) => b.type === 'sb_value' && /\$delta/.test(b.value_()))
        ?.value_() as string,
  );
  assert.match(value, /"\$delta": "ada"/);
  assert.match(value, /"op": "set", "path": "role", "value": "guest"/);
});
