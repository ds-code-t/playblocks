// A walkthrough and a demonstration in the Workbench window (the open gaps, 2026-12-17): steps with
// wb: targets are drawn in the window; a walkthrough step ends when the person clicks its target, a
// demonstration clicks it for them. No browser session is needed.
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

test('a walkthrough and a demonstration on wb: targets, in the window', async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'a.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=a.spec.ts`);
  await page.waitForSelector('body[data-opened="a.spec.ts"]');
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const target = 'wb:block:click the "Save" Button';
  const walking = agent(
    'guide',
    'walkthrough',
    '--steps',
    JSON.stringify([{ target, text: 'Look at this step' }]),
    '--wait',
    '--timeout',
    '20000',
  );
  await page.waitForSelector('[class*="wbg-comment"]');
  // The person clicks the step itself.
  const box = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(false).find((x: any) => x.type === 'pb_line');
    const r = b.getSvgRoot().getBoundingClientRect();
    return { x: r.x + 6, y: r.y + r.height / 2 };
  });
  await page.mouse.click(box.x, box.y);
  const walked = await walking;
  assert.ok(walked.ok, JSON.stringify(walked.err));
  assert.deepEqual(walked.items, [{ n: 1, target }]);
  const shown = await agent(
    'demo',
    '--steps',
    JSON.stringify([{ action: 'click', target }]),
    '--pause',
    '100',
  );
  assert.ok(shown.ok, JSON.stringify(shown.err));
  assert.deepEqual(shown.items, [`click ${target}`]);
});
