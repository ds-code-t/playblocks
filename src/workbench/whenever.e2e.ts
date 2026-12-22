// The whenever block in the Workbench: whenever lines fuse into one block, one row per trigger, the
// steps nested beneath the last inside it; each row picks its condition from a drop-down and shows
// only the fields that condition needs; collapsed it is one line ("2 triggers"); an untouched file
// saves byte for byte, and an edited or added row is written as its line by the grammar's writer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

const SPEC = `import { pb, test } from 'playblocks';

test('w', async () => {
  await pb('whenever the page loads, log "loaded"');
  await pb('whenever a step takes over 30 seconds, fail the test with "too slow"', async () => {
    await pb('click the "Save" Button');
  });
});
`;

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('whenever lines are one block: rows with their fields, the nested steps inside, collapsed "2 triggers", saved back as lines', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'w.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="w.spec.ts"]');
  await page.waitForSelector('body[data-opened="w.spec.ts"]');
  const look = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const w = ws.getAllBlocks(true).find((b: any) => b.type === 'pb_whenever');
    const vis = (n: string) => w.getField(n).isVisible();
    const out = {
      blocks: ws.getAllBlocks(true).filter((b: any) => b.type === 'pb_whenever').length,
      rows: w.rows_,
      conds: [w.getFieldValue('COND_0'), w.getFieldValue('COND_1')],
      steps: [w.getFieldValue('STEP_0'), w.getFieldValue('STEP_1')],
      span: [w.getFieldValue('N_1'), w.getFieldValue('UNIT_1')],
      units: w
        .getField('UNIT_1')
        .getOptions(false)
        .map((o: string[]) => o[0]),
      fields: { n0: vis('N_0'), sig0: vis('SIG_0'), n1: vis('N_1'), unit1: vis('UNIT_1') },
      inside: w.getInputTargetBlock('BODY')?.type,
      collapsed: '',
    };
    w.setCollapsed(true);
    out.collapsed = w.toString();
    w.setCollapsed(false);
    return out;
  });
  assert.deepEqual(look, {
    blocks: 1,
    rows: 2,
    conds: ['page load', 'step time'],
    steps: ['log "loaded"', 'fail the test with "too slow"'],
    span: [30, '1000'],
    // The units are the grammar's units of time (the schema's timeUnits), shortest first.
    units: ['milliseconds', 'seconds', 'minutes', 'hours', 'days', 'weeks'],
    fields: { n0: false, sig0: false, n1: true, unit1: true },
    inside: 'pb_line',
    collapsed: '2 triggers',
  });
  // Untouched, it saves byte for byte.
  await page.evaluate(() => (window as any).pbApp.save());
  assert.equal(readFileSync(join(dir, 'w.spec.ts'), 'utf8'), SPEC);
  // The first row becomes a timer: its drop-down shows the span fields; an added row is a new line.
  await page.evaluate(() => {
    const w = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'pb_whenever');
    w.setFieldValue('every', 'COND_0');
    w.setFieldValue(5, 'N_0');
    w.addRow_({ on: 'page blocked', step: 'dismiss the Dialog' });
  });
  assert.equal(
    await page.evaluate(() =>
      (window as any).pbWorkspace
        .getAllBlocks(true)
        .find((b: any) => b.type === 'pb_whenever')
        .getField('N_0')
        .isVisible(),
    ),
    true,
  );
  await page.evaluate(() => (window as any).pbApp.save());
  const saved = readFileSync(join(dir, 'w.spec.ts'), 'utf8');
  assert.match(saved, /await pb\('whenever every 5 seconds, log "loaded"'\);/);
  assert.match(saved, /await pb\('whenever a step takes over 30 seconds, fail the test with "too slow"'\);/);
  assert.match(
    saved,
    /await pb\('whenever the page is blocked, dismiss the Dialog', async \(\) => \{\n\s+await pb\('click the "Save" Button'\);/,
  );
  // A span in any unit of time the grammar has is written in that unit, and read back in it.
  await page.evaluate(() => {
    const w = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'pb_whenever');
    w.setFieldValue('3600000', 'UNIT_0');
  });
  await page.evaluate(() => (window as any).pbApp.save());
  assert.match(
    readFileSync(join(dir, 'w.spec.ts'), 'utf8'),
    /await pb\('whenever every 5 hours, log "loaded"'\);/,
  );
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="w.spec.ts"]');
  await page.waitForSelector('body[data-opened="w.spec.ts"]');
  assert.deepEqual(
    await page.evaluate(() => {
      const w = (window as any).pbWorkspace.getAllBlocks(true).find((b: any) => b.type === 'pb_whenever');
      return [w.getFieldValue('N_0'), w.getFieldValue('UNIT_0'), w.getField('UNIT_0').getText()];
    }),
    [5, '3600000', 'hours'],
  );
});
