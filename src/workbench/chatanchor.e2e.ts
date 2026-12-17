// A chat message with its own anchor (the open gaps, 2026-12-17): the agent says what a message is
// about (a block); the person's Show points at it in the Workbench.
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

const SPEC = `import { pb, test } from 'playblocks';

test('a', async () => {
  await pb('click the "Save" Button');
});
`;

test("a message's Show points at the block it is about", async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'a.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=a.spec.ts`);
  await page.waitForSelector('body[data-opened="a.spec.ts"]');
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const r = await agent(
    'chat',
    'send',
    'This click may need a wait first.',
    '--anchor',
    'wb:block:click the "Save" Button',
  );
  assert.ok(r.ok, JSON.stringify(r.err));
  const show = page.locator('.msg.agent button.anchor').first();
  await show.waitFor();
  await show.click();
  await page.waitForFunction(() => !!document.querySelector('.wbg-highlight, [class*="wbg-highlight"]'));
});
