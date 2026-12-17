// The × on a query part (the open gaps, 2026-12-17): while the pointer is over an open query, each
// part shows an ×; a click takes that part off, wherever it stands, and the line is read again.
import assert from 'node:assert/strict';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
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

test('q', async () => {
  await pb('click the "Save" Button that is enabled in the "Main" Section');
});
`;

const lines = (page: Page) =>
  page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_line')
      .map((b: any) => b.sentence_()),
  );

test('a query part is taken off with its ×, the first of two', async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'q.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=q.spec.ts`);
  await page.waitForSelector('body[data-opened="q.spec.ts"]');
  assert.deepEqual(await lines(page), [
    'click the "Save" Button that is enabled in the "Main" Section',
  ]);
  // Open the query (it is folded to one pill), then point at it.
  const at = await page.evaluate(() => {
    const q = (window as any).pbWorkspace
      .getAllBlocks(true)
      .find((b: any) => b.type === 'sb_query' && b.filters_.length === 2);
    q.setCollapsed(false);
    const r = q.getSvgRoot().getBoundingClientRect();
    return { x: r.x + 8, y: r.y + r.height / 2 };
  });
  await page.mouse.move(at.x, at.y);
  const cross = page.locator('.sb-query .sb-x').first();
  await page.waitForFunction(() => {
    const x = document.querySelector('.sb-query .sb-x');
    return !!x && Number(getComputedStyle(x).opacity) > 0.5;
  });
  const box = (await cross.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some(
        (b: any) => b.type === 'pb_line' && b.sentence_() === 'click the "Save" Button in the "Main" Section',
      ),
  );
  assert.deepEqual(await lines(page), ['click the "Save" Button in the "Main" Section']);
});
