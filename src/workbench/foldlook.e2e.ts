// The look of nesting and folding (the open gaps, 2026-12-17): thin walls at rest, a click thickens
// a piece and the pieces holding it, a double-click folds a piece into a pill, and a line's nested
// steps fold behind an arrow ("2 steps"); folding is a view, the file stays the same.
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

const SPEC = `import { pb, test } from 'playblocks';

test('n', async () => {
  await pb('if the "Extra" Text is visible then:', async () => {
    await pb('click the "View" Button');
    await pb('log "seen"');
  });
});
`;

test('walls thicken on a click; a double-click folds; nested steps fold behind an arrow', async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'n.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=n.spec.ts`);
  await page.waitForSelector('body[data-opened="n.spec.ts"]');
  // A click on a phrase thickens it and the line holding it.
  await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .find((b: any) => b.type === 'sb_do')
      .select(),
  );
  await page.waitForFunction(() => document.querySelectorAll('g.sb-held').length >= 2);
  const held = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    return [...document.querySelectorAll('g.sb-held')].map(
      (g) => ws.getBlockById(g.getAttribute('data-id')).type,
    );
  });
  assert.ok(held.includes('sb_do') && held.includes('pb_line'), JSON.stringify(held));
  // The if line's nested steps fold behind its arrow: "2 steps".
  const folded = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const line = ws.getAllBlocks(true).find((b: any) => b.type === 'pb_line' && /^if/.test(b.sentence_()));
    line.foldNested_(true);
    return [line.getFieldValue('FOLD_COUNT'), line.getInput('THEN').isVisible()];
  });
  assert.deepEqual(folded, ['2 steps', false]);
  // A double-click folds a phrase into a pill.
  const box = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const ph = ws.getAllBlocks(true).find((b: any) => b.type === 'sb_if');
    // On the phrase's own word, not on the line around it.
    const r = ph.getField('W0').getSvgRoot().getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.dblclick(box.x, box.y);
  await page.waitForFunction(() =>
    (window as any).pbWorkspace.getAllBlocks(true).some((b: any) => b.type === 'sb_if' && b.isCollapsed()),
  );
  // A view only: the file is saved unchanged.
  await page.click('#save');
  await page.waitForFunction(() => /No changes|Saved/.test(document.querySelector('#status')!.textContent!));
  assert.equal(readFileSync(join(dir, 'n.spec.ts'), 'utf8'), SPEC);
});
