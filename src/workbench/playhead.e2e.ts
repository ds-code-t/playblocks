// Q19 (Dan, voice, 2026-12-14, locked 4:44 PM): play from a block (the playhead), play only the
// selected steps, and the play bar at the top selected block. Run on Windows Chrome by Grok.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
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

// Each step saves a value (no page needed), so the trail shows which steps ran. Every line reads
// in the grammar (Grok r2: the first version's lines did not, so no step ever ran).
const SPEC = `import { pb, test } from 'playblocks';

test('three', async () => {
  await pb('save "1" as "a"');
  await pb('save "2" as "b"');
  await pb('save "3" as "c"');
});
`;

test('the play bar plays from the top selected block, and Play selection runs only the selection', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.click('[data-file="tests/p.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/p.spec.ts"]');
  assert.equal(await page.locator('#play-bar').isHidden(), true, 'no selection, no play bar');

  // Select the second step (by its left edge, not a pill inside it): the play bar shows at it,
  // with Play from here and no Play selection.
  const box = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const steps = ws.getAllBlocks(true).filter((b: any) => b.type === 'pb_phrase');
    const r = steps[1].getSvgRoot().getBoundingClientRect();
    return { x: r.left + 12, y: r.top + 8 };
  });
  await page.mouse.click(box.x, box.y);
  await page.waitForSelector('#play-bar:not([hidden])');
  assert.equal(await page.locator('#play-sel').isHidden(), true);
  await page.click('#play-from');
  await page.waitForFunction(
    () => /1 passed, 0 failed/.test(document.querySelector('#status')?.textContent ?? ''),
    null,
    {
      timeout: 120000,
    },
  );
  const log = readFileSync(join(dir, '.playblocks', 'trail.json'), 'utf8');
  assert.match(log, /save \\"3\\" as \\"c\\"/, 'the trail holds the last step');
  assert.doesNotMatch(log, /save \\"1\\" as \\"a\\"/, 'the step before the playhead did not run');

  // Play selection: the first two steps of three play, and the third does not (Grok r3: it sent the
  // steps after the selection too).
  const edge = (n: number) =>
    page.evaluate((k) => {
      const ws = (window as any).pbWorkspace;
      const r = ws
        .getAllBlocks(true)
        .filter((b: any) => b.type === 'pb_phrase')
        [k].getSvgRoot()
        .getBoundingClientRect();
      return { x: r.left + 12, y: r.top + 8 };
    }, n);
  const first = await edge(0);
  await page.mouse.click(first.x, first.y);
  const second = await edge(1);
  await page.keyboard.down('Shift');
  await page.mouse.click(second.x, second.y);
  await page.keyboard.up('Shift');
  await page.waitForSelector('#play-sel:not([hidden])');
  await page.evaluate(() => {
    document.querySelector('#status')!.textContent = '';
  });
  await page.click('#play-sel');
  await page.waitForFunction(
    () => /1 passed, 0 failed/.test(document.querySelector('#status')?.textContent ?? ''),
    null,
    {
      timeout: 120000,
    },
  );
  const sel = readFileSync(join(dir, '.playblocks', 'trail.json'), 'utf8');
  assert.match(sel, /save \\"2\\" as \\"b\\"/, 'the selection ran to its last step');
  assert.doesNotMatch(sel, /save \\"3\\" as \\"c\\"/, 'the step after the selection did not run');

  // The trail is drawn on the blocks while running and cleared after.
  assert.equal(await page.locator('.pb-trail-0').count(), 0);
});
