// The master block frames the open file in the main canvas (Dan, t223u, 3:03 PM): the file's
// blocks are its body, it is slim by default, and an untouched file saves byte for byte without it.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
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

const SPEC = `import { pb, test } from 'playblocks';

// A comment the file keeps.
test('one', async () => {
  await pb('click the "Save" Button');
  await pb('click the "Next" Button');
});
`;

test('the master block frames the open file, slim, and is never saved with it', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/m.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.click('[data-file="tests/m.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/m.spec.ts"]');
  const shape = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const tops = ws.getTopBlocks(true).map((b: any) => b.type);
    const m = ws.getTopBlocks(false).find((b: any) => b.type === 'pb_master');
    return {
      tops,
      slim: m.slim_,
      body: m.getInputTargetBlock('BODY')?.type,
      undo: ws.getUndoStack?.().length ?? 0,
      dialogs: document.querySelectorAll('#master-dialog').length,
    };
  });
  assert.deepEqual(shape, {
    tops: ['pb_defaults', 'pb_master'],
    slim: true,
    body: 'pb_test',
    undo: 0,
    dialogs: 0,
  });
  // An untouched file saves byte for byte: the frame is not part of it.
  writeFileSync(join(dir, 'tests', 'm.spec.ts'), SPEC);
  await page.evaluate(() => (window as any).pbApp.save());
  assert.equal(readFileSync(join(dir, 'tests', 'm.spec.ts'), 'utf8'), SPEC);
  // Settings ▸ Master block opens it in place.
  await page.evaluate(() => (window as any).pbOpenMaster());
  await page.waitForFunction(
    () =>
      (window as any).pbWorkspace.getTopBlocks(false).find((b: any) => b.type === 'pb_master').slim_ ===
      false,
  );
  assert.equal(await page.isVisible('#master-panel'), true);
});

test("PlayBlocks' defaults sit above the master block, locked and view only; copying one puts it on the root profile as a one-field block", async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'tests/m.spec.ts': SPEC,
    'profiles/default/profile.ts':
      "import { pb, profile } from 'playblocks';\nexport default profile({}, async () => {\n  await pb('whenever the page loads, log \"loaded\"');\n});\n",
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.click('[data-file="tests/m.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/m.spec.ts"]');
  const look = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const d = ws.getTopBlocks(false).find((b: any) => b.type === 'pb_defaults');
    const m = ws.getTopBlocks(false).find((b: any) => b.type === 'pb_master');
    // Collapsed, it is one line and holds no blocks; opening it shows its rows.
    const empty = d.slim_ && !d.getDescendants(false).some((b: any) => b !== d);
    d.setSlim_(false);
    const rows = d.getDescendants(false).filter((b: any) => b.type === 'pb_setting');
    const pause = rows.find((b: any) => b.key_ === 'phrasePause');
    const trig = m.getDescendants(false).find((b: any) => b.type === 'pb_trigger');
    return {
      slim: empty,
      // View only: no row inside it can be changed (its caret only opens it).
      editable: d.getDescendants(false).some((b: any) => b !== d && b.isEditable()),
      above: d.getRelativeToSurfaceXY().y < m.getRelativeToSurfaceXY().y,
      pause: pause?.getFieldValue('VALUE'),
      playwright: rows.some((b: any) => b.key_ === 'use.headless'),
      trigger: trig
        ? [trig.getFieldValue('NAME'), trig.getInputTargetBlock('DO')?.getFieldValue('SENTENCE')]
        : null,
    };
  });
  assert.deepEqual(look, {
    slim: true,
    editable: false,
    above: true,
    pause: 50,
    playwright: true,
    trigger: ['whenever the page loads, log "loaded"', 'log "loaded"'],
  });
  // Copy to change: the default lands on the root profile and shows as the master's own block.
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const d = ws.getTopBlocks(false).find((b: any) => b.type === 'pb_defaults');
    const pause = d.getDescendants(false).find((b: any) => b.key_ === 'phrasePause');
    return pause.copy_(pause.key_, pause.value_);
  });
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getTopBlocks(false)
      .find((b: any) => b.type === 'pb_master')
      .getDescendants(false)
      .some((b: any) => b.type === 'pb_setting' && b.key_ === 'phrasePause' && b.isEditable()),
  );
  assert.match(readFileSync(join(dir, 'profiles', 'default', 'profile.ts'), 'utf8'), /phrasePause: 50/);
  // The file is still saved byte for byte: neither block is part of it.
  await page.evaluate(() => (window as any).pbApp.save());
  assert.equal(readFileSync(join(dir, 'tests', 'm.spec.ts'), 'utf8'), SPEC);
});
