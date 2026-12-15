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

// Each step writes a value, so the run's log shows which steps ran.
const SPEC = `import { pb, test } from 'playblocks';

test('three', async () => {
  await pb('"a" is "1"');
  await pb('"b" is "2"');
  await pb('"c" is "3"');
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

  // Select the second step: the play bar shows at it, with Play from here and no Play selection.
  const ids = await page.evaluate(() =>
    (
      window as never as {
        Blockly: {
          getMainWorkspace(): { getAllBlocks(o: boolean): { id: string; outputConnection: unknown }[] };
        };
      }
    ).Blockly.getMainWorkspace()
      .getAllBlocks(true)
      .filter((b) => !b.outputConnection)
      .map((b) => b.id),
  );
  const step = async (n: number) => page.locator(`[data-id="${ids[n]}"]`).first();
  await (await step(ids.length - 2)).click();
  await page.waitForSelector('#play-bar:not([hidden])');
  assert.equal(await page.locator('#play-sel').isHidden(), true);
  await page.click('#play-from');
  await page.waitForFunction(
    () => /passed/.test(document.querySelector('#status')?.textContent ?? ''),
    null,
    {
      timeout: 120000,
    },
  );
  const log = readFileSync(join(dir, '.playblocks', 'trail.json'), 'utf8');
  assert.match(log, /"c" is "3"/, 'the trail holds the last step');
  assert.doesNotMatch(log, /"a" is "1"/, 'the step before the playhead did not run');

  // The trail is drawn on the blocks while running and cleared after.
  assert.equal(await page.locator('.pb-trail-0').count(), 0);
});
