// Hints on the canvas (the open gaps, 2026-12-17): a name saved with "as" that nothing uses gets a
// hint; steps that can never run are shaded, the reason on the hint.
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

test('h', async () => {
  await pb('save "12" as "total"');
  await pb('for no Row, log "never"');
  await pb('log "the end"');
});
`;

test('an unused name gets a hint, a step that can never run is shaded', async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'h.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=h.spec.ts`);
  await page.waitForSelector('body[data-opened="h.spec.ts"]');
  await page.evaluate(() => (window as any).pbHints.refresh());
  const got = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    return ws
      .getTopBlocks(true)
      .flatMap((t: any) => t.getDescendants(true))
      .filter((b: any) => b.hints_?.length)
      .map((b: any) => ({
        ids: b.hints_.map((h: any) => h.id).join(','),
        dead: b.getSvgRoot().classList.contains('pb-dead'),
      }));
  });
  assert.deepEqual(got, [
    { ids: 'unused-name', dead: false },
    { ids: 'dead-code', dead: true },
  ]);
});
