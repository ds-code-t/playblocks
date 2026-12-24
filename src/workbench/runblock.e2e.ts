// The run block and nesting under any step: one block runs a flow, a
// test or a service call; steps dragged under any step open it into an L and run after it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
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

const SPEC = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await pb("run \\"Checkout\\" passing the current context using the \\"admin\\" Profile", async () => {
    await pb('save "{{$RETURN}}" as "result"');
  });
  await pb('call the "Get user" Service');
  await pb('click the "Save" Button');
  await pb('User "Bob" runs "Checkout" passing "size" set to "Large"');
});
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const tops = `ws.getAllBlocks(true).find((t) => t.type === 'pb_test')`;
const steps = `(() => { const out = []; for (let b = ${tops}.getInputTargetBlock('BODY'); b; b = b.getNextBlock()) out.push(b); return out; })()`;

test('the run block, and steps nested under a step', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  const opened = (await run(
    page,
    `const [a, b, c] = ${steps};
     const f = (x, n) => x.getFieldValue(n);
     return {
       a: [a.type, f(a, 'KIND'), f(a, 'NAME'), f(a, 'SET'), ...a.options_(), a.getInputTargetBlock('THEN')?.type],
       b: [b.type, f(b, 'KIND'), f(b, 'NAME')],
       c: [c.type, !!c.getInput('THEN')],
     };`,
  )) as Record<string, unknown[]>;
  assert.deepEqual(opened.a, [
    'pb_run',
    'flow',
    'Checkout',
    'admin',
    'passing the current context',
    'pb_line',
  ]);
  assert.deepEqual(opened.b, ['pb_run', 'call', 'Get user']);
  assert.deepEqual(opened.c, ['pb_line', false]);
  // One that says more than the block has a place for (who runs it) is its line, and is saved as it was.
  const more = await run(
    page,
    `const b = ${steps}[3]; return [b.type, window.pbBlocks.getData(b).sentence];`,
  );
  const line = 'User "Bob" runs "Checkout" passing "size" set to "Large"';
  assert.deepEqual(more, ['pb_line', line]);

  // While a block is dragged (with the blocks below it), every other step opens a slot under it;
  // an empty slot closes again when the drag ends.
  const during = await run(
    page,
    `const [a, b, c] = ${steps};
     ws.fireChangeListener(new Blockly.Events.BlockDrag(c, true, []));
     const open = [a, b, c].map((x) => !!x.getInput('THEN'));
     ws.fireChangeListener(new Blockly.Events.BlockDrag(c, false, []));
     return { open, after: [a, b, c].map((x) => !!x.getInput('THEN')) };`,
  );
  assert.deepEqual(during, { open: [true, true, false], after: [true, false, false] });

  // Run the flow in the background, nest a step under the click, and save.
  await run(
    page,
    `const [a, , c] = ${steps};
     a.setFieldValue('TRUE', 'O_' + Object.keys(window.pbSchema.runWords.run.options).indexOf('in the background'));
     const inner = a.getInputTargetBlock('THEN');
     inner.unplug();
     const slot = c.appendStatementInput('THEN');
     slot.connection.connect(inner.previousConnection);`,
  );
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(
    out,
    /await pb\('run "Checkout" passing the current context in the background using the "admin" Profile'\);/,
  );
  assert.match(out, /await pb\('call the "Get user" Service'\);/);
  assert.ok(out.includes(`await pb('${line}');`));
  assert.match(
    out,
    /await pb\('click the "Save" Button', async \(\) => \{\n {4}await pb\('save "\{\{\$RETURN\}\}" as "result"'\);\n {2}\}\);/,
  );
});

const DISABLED = `import { test, pb, repeat } from 'playblocks';

test.skip('off', async ({ page }) => {
  await pb('click the "Save" Button');
});

test('on', async ({ page }) => {
  await pb('click the "Save" Button', { skip: true });
  await repeat(2, async () => {
    await pb('click the "Next" Button');
  });
  if (slow) {
    await pb('click the "Next" Button');
  }
});
`;

test('disabling: skip: true and test.skip open faded, and the switch saves back', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'd.spec.ts': DISABLED });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="d.spec.ts"]');
  await page.waitForSelector('body[data-opened="d.spec.ts"]');
  // One test per work area: each test is opened from the test bar.
  const testBlock = `ws.getAllBlocks(true).find((x) => x.type === 'pb_test')`;
  const offOn = (await run(page, `return ${testBlock}.isEnabled();`)) as boolean;
  await page.evaluate(() => (window as any).pbSwitchTest('on'));
  const state = (await run(
    page,
    `const on = ${testBlock};
     const [click, rep] = [on.getInputTargetBlock('BODY'), on.getInputTargetBlock('BODY').getNextBlock()];
     return [on.isEnabled(), click.isEnabled(), rep.isEnabled()];`,
  )) as boolean[];
  assert.deepEqual([offOn, ...state], [false, true, false, true]);
  // Switch them round from their menus: the click on, the repeat off, and the first test on.
  const flip = (...found: string[]) =>
    run(
      page,
      `const item = Blockly.ContextMenuRegistry.registry.getItem('pb_switch');
       for (const block of [${found.join(', ')}])
         if (item.preconditionFn({ block }) === 'enabled') item.callback({ block });`,
    );
  const click = `${testBlock}.getInputTargetBlock('BODY')`;
  // Shown as text, and as blocks again, a step is still off.
  for (const type of ['pb_step', 'pb_line']) {
    await page.evaluate(
      `(async () => { const ws = window.pbWorkspace; await window.pbToggleText(${click}); })()`,
    );
    assert.deepEqual(await run(page, `const b = ${click}; return [b.type, b.isEnabled()];`), [type, false]);
  }
  // An if holds no switch in the file, so its menu offers none.
  assert.equal(
    await run(
      page,
      `const block = ${click}.getNextBlock().getNextBlock();
       return Blockly.ContextMenuRegistry.registry.getItem('pb_switch').preconditionFn({ block });`,
    ),
    'hidden',
  );
  await flip(click, `${click}.getNextBlock()`);
  await page.evaluate(() => (window as any).pbSwitchTest('off'));
  await flip(testBlock);
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'd.spec.ts'), 'utf8');
  assert.match(out, /^test\('off', async/m);
  assert.match(
    out,
    /await pb\('click the "Save" Button'\);\n {2}await repeat\(\{ times: 2, skip: true \}, async/,
  );
  // Saved, the canvas shows the file: the repeat is off, and on again it is written as it was.
  await page.evaluate(() => (window as any).pbSwitchTest('on'));
  assert.equal(await run(page, `return ${click}.getNextBlock().isEnabled();`), false);
  await flip(`${click}.getNextBlock()`);
  await page.evaluate(() => (window as any).pbApp.save());
  assert.match(readFileSync(join(dir, 'd.spec.ts'), 'utf8'), /\n {2}await repeat\(2, async/);
});

const RECORDED = `import { test, pb } from 'playblocks';

test('recorded', async ({ page }) => {
  await pb('navigate to "about:blank"');
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('click the "Submit" Button');
});
`;

test('make steps into a flow: values become inputs, the steps become a run of it', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'r.spec.ts': RECORDED });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="r.spec.ts"]');
  await page.waitForSelector('body[data-opened="r.spec.ts"]');
  await run(page, `const [, second] = ${steps}; window.pbMakeInto(second);`);
  await page.waitForSelector('#make-values li');
  await page.fill('#make-name', 'Fill and submit');
  await page.click('#make-ok');
  await page.waitForFunction(() =>
    /^Made flows\/fill-and-submit\.ts/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  const flow = readFileSync(join(dir, 'flows/fill-and-submit.ts'), 'utf8');
  assert.match(flow, /inputs: \{\n {6}fullName: \{ kind: 'text', default: 'Ada' \},\n {4}\},/);
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')!.textContent ?? ''));
  const out = readFileSync(join(dir, 'r.spec.ts'), 'utf8');
  assert.match(
    out,
    /await pb\('navigate to "about:blank"'\);\n {2}await pb\('run "Fill and submit"'\);\n\}\);/,
  );
});
