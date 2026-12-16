// The master block is global settings, so a test opens on its own (Dan, voice, 2026-12-16): the whole
// project is a view of its own, View ▸ Project overview, with PlayBlocks' defaults above the master
// block and every test inside it, one line each. An untouched file saves byte for byte.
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

test('a test opens on its own; the project overview holds the master block with every test inside it', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'tests/m.spec.ts': SPEC,
    'tests/n.spec.ts': SPEC,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.click('[data-file="tests/m.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/m.spec.ts"]');
  const tops = await page.evaluate(() =>
    (window as any).pbWorkspace.getTopBlocks(true).map((b: any) => b.type),
  );
  assert.deepEqual(tops, ['pb_test']);
  // An untouched file saves byte for byte.
  writeFileSync(join(dir, 'tests', 'm.spec.ts'), SPEC);
  await page.evaluate(() => (window as any).pbApp.save());
  assert.equal(readFileSync(join(dir, 'tests', 'm.spec.ts'), 'utf8'), SPEC);
  // View ▸ Project overview: a document of its own.
  await page.click('#menu-view');
  await page.click('#master');
  await page.waitForFunction(() => (window as any).pbDocs.overviewWs()?.getAllBlocks(false).length > 2);
  const shape = await page.evaluate(() => {
    const ws = (window as any).pbDocs.overviewWs();
    const m = ws.getTopBlocks(false).find((b: any) => b.type === 'pb_master');
    const lines = m
      .getDescendants(false)
      .filter((b: any) => b.type === 'pb_code')
      .map((b: any) => b.getFieldValue('PREVIEW'));
    return { tops: ws.getTopBlocks(true).map((b: any) => b.type), slim: m.slim_, lines };
  });
  assert.deepEqual(shape, {
    tops: ['pb_defaults', 'pb_master'],
    slim: false,
    lines: ['▷ tests/m.spec.ts', '▷ tests/n.spec.ts'],
  });
  // The tab is the overview's; the profile shows the project's Playwright options under its tree.
  assert.match((await page.textContent('#tabs')) ?? '', /Project overview/);
  assert.equal(await page.isVisible('#master-panel'), true);
  assert.equal(await page.evaluate(() => (window as any).pbProfiles.current().kind), 'playwright');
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
  await page.evaluate(() => (window as any).pbOpenMaster());
  await page.waitForFunction(() => (window as any).pbDocs.overviewWs()?.getAllBlocks(false).length > 2);
  const look = await page.evaluate(() => {
    const ws = (window as any).pbDocs.overviewWs();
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
    const ws = (window as any).pbDocs.overviewWs();
    const d = ws.getTopBlocks(false).find((b: any) => b.type === 'pb_defaults');
    const pause = d.getDescendants(false).find((b: any) => b.key_ === 'phrasePause');
    return pause.copy_(pause.key_, pause.value_);
  });
  await page.waitForFunction(() =>
    (window as any).pbDocs
      .overviewWs()
      .getTopBlocks(false)
      .find((b: any) => b.type === 'pb_master')
      .getDescendants(false)
      .some((b: any) => b.type === 'pb_setting' && b.key_ === 'phrasePause' && b.isEditable()),
  );
  assert.match(readFileSync(join(dir, 'profiles', 'default', 'profile.ts'), 'utf8'), /phrasePause: 50/);
  assert.equal(readFileSync(join(dir, 'tests', 'm.spec.ts'), 'utf8'), SPEC);
});
