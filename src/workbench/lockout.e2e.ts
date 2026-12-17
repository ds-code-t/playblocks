// The lock-out of the Workbench window (the open gaps, 2026-12-17): while the agent drives, the
// person's clicks on the work area are held; Take control lifts it, and so does the agent's release.
import assert from 'node:assert/strict';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('while the agent drives, the window holds the person off; release lifts it', async (t: TestContext) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'a.spec.ts':
      "import { pb, test } from 'playblocks';\n\ntest('a', async () => {\n  await pb('click the \"Save\" Button');\n});\n",
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=a.spec.ts`);
  await page.waitForSelector('body[data-opened="a.spec.ts"]');
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  assert.ok((await agent('control', 'take', '--who', 'agent')).ok);
  await page.waitForSelector('#agent-shield');
  // A click on a step does not reach it.
  const box = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(false).find((x: any) => x.type === 'pb_line');
    const r = b.getSvgRoot().getBoundingClientRect();
    return { x: r.x + 6, y: r.y + r.height / 2 };
  });
  await page.mouse.click(box.x, box.y);
  assert.equal(await page.evaluate(() => (window as any).Blockly.getSelected?.()?.type ?? null), null);
  assert.ok((await agent('control', 'release')).ok);
  await page.waitForFunction(() => !document.querySelector('#agent-shield'));
});
