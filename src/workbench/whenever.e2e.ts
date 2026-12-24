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

const HELD = `import { pb, test } from 'playblocks';

test('w', async () => {
  // Says what has loaded.
  await pb('whenever the page loads, log "loaded"');
  // Watches the steps.
  await pb('whenever a step ends, set the "waitTime" setting to 9000', { profile: { stepPause: 146 } }, async () => {
    await pb('log "in"');
    // And no more.
  });
  await pb('log "after"');
});
`;

test('a whenever block has settings of its own and is switched off as a whole, and both are saved', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'w.spec.ts': HELD });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  const open = async () => {
    await page.goto(`${wb.url}&file=w.spec.ts`);
    await page.waitForSelector('body[data-opened="w.spec.ts"]');
  };
  const saved = async () => {
    await page.evaluate(() => (window as any).pbApp.save());
    return readFileSync(join(dir, 'w.spec.ts'), 'utf8');
  };
  /** Run something on the whenever block. */
  const block = <T>(fn: string): Promise<T> =>
    page.evaluate(
      `((w) => { ${fn} })(window.pbWorkspace.getAllBlocks(true).find((b) => b.type === 'pb_whenever'))`,
    );
  const settings = async (of: string) => {
    await page.evaluate(`window.pbEditSettings(window.pbWorkspace.getAllBlocks(true).find((b) => ${of}))`);
    await page.waitForSelector('#settings-dialog[open]');
  };
  const close = async (how: string) => {
    await page.click(`#settings-dialog button[value="${how}"]`);
    await page.waitForFunction(() => !document.querySelector('#settings-dialog')!.hasAttribute('open'));
  };
  /** What the panel of a line says of the pause and of the wait while it sets neither. */
  const there = async (line: string) => {
    await settings(`b.type === 'pb_line' && b.sentence_() === '${line}'`);
    const shown = [];
    for (const k of ['stepPause', 'waitTime'])
      shown.push(await page.getAttribute(`#settings-dialog [data-setting="${k}"]`, 'placeholder'));
    await close('cancel');
    return shown;
  };
  const MAY = 'may be set to 9000 by the line "set the "waitTime" setting to 9000"';
  await open();
  assert.deepEqual(await there('log "in"'), ['146 (the whenever block)', `unset; ${MAY}`]);
  assert.deepEqual(await there('log "after"'), ['0 (default)', `unset; ${MAY}`]);
  assert.equal(await saved(), HELD);

  /** Pick an item of the block's own menu. */
  const pick = (id: string) =>
    block(
      `const x = Blockly.ContextMenuRegistry.registry.getItem('${id}');
       if (x.preconditionFn({ block: w }) !== 'enabled') throw new Error('${id} is not offered');
       x.callback({ block: w });`,
    );
  // Its own menu has the panel, which shows what the block sets and saves what is set there.
  await pick('pb_settings');
  await page.waitForSelector('#settings-dialog[open]');
  assert.equal(await page.textContent('#settings-title'), 'Settings for the whenever block');
  assert.equal(await page.inputValue('[data-setting="stepPause"]'), '146');
  await page.fill('[data-setting="phrasePause"]', '7');
  await close('ok');
  const set = HELD.replace('stepPause: 146 }', 'stepPause: 146, phrasePause: 7 }');
  assert.equal(await saved(), set);

  // Its code is its lines.
  await pick('pb_view_code');
  await page.waitForFunction(() => (document.querySelector('#editor') as HTMLDialogElement).open);
  assert.equal(
    await page.inputValue('#editor-text'),
    [
      `await pb('whenever the page loads, log "loaded"');`,
      `await pb('whenever a step ends, set the "waitTime" setting to 9000', { profile: { stepPause: 146, phrasePause: 7 } }, async () => {`,
      `  await pb('log "in"');`,
      '  // And no more.',
      '});',
    ].join('\n'),
  );
  await page.evaluate(() => (document.querySelector('#editor') as HTMLDialogElement).close());

  // Switched off, each of its lines is: a trigger left on would still fire. Nothing of it counts then.
  await pick('pb_switch');
  assert.deepEqual(await there('log "after"'), ['0 (default)', 'unset']);
  const off = set
    .replace(`log "loaded"');`, `log "loaded"', { skip: true });`)
    .replace('{ profile: {', '{ skip: true, profile: {');
  assert.equal(await saved(), off);
  await open();
  assert.equal(await block('return w.isEnabled();'), false);
  assert.equal(await saved(), off);
  await pick('pb_switch');
  assert.equal(await saved(), set);

  // A new row stands behind the others: what the last one held for the steps goes to it with them.
  await block(`w.addRow_({ on: 'page blocked', step: 'dismiss the Dialog' });`);
  assert.equal(
    await saved(),
    set
      .replace(/, (\{ profile: \{[^}]*\} \}), async \(\) => \{/, ');')
      .replace(
        `    await pb('log "in"');`,
        `  await pb('whenever the page is blocked, dismiss the Dialog', { profile: { stepPause: 146, phrasePause: 7 } }, async () => {\n    await pb('log "in"');`,
      ),
  );
});
