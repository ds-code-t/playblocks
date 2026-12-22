// Flow-call blocks and a sentence's phrase blocks in the Workbench editor.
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

const FLOWS = `import { flow, pb } from 'playblocks';

export const signIn = flow('Sign in', { inputs: { user: { kind: 'text' } } }, async () => {
  await pb('enter "{{user}}" into the "Name" Textbox');
});
`;

const SPEC = `import { test, pb } from 'playblocks';
import { signIn } from './flows.ts';

test('buy', async ({ page }) => {
  await signIn({ user: 'ava' });
  await pb('click the "Buy" Button');
  await pb('dance with the "Buy" Button');
});
`;

test('flow calls open as blocks and save back; a sentence opens as a line of phrase blocks', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'flows.ts': FLOWS,
    'buy.spec.ts': SPEC,
    'data/users.yaml': '# people\nadmin:\n  name: Ada # owner\n',
    'pills.spec.ts': `import { test, pb } from 'playblocks';\ntest('p', async () => {\n  await pb('enter "{{users.admin.name}}" into the "Name" Textbox');\n});\n`,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="buy.spec.ts"]');
  await page.waitForSelector('body[data-opened="buy.spec.ts"]');
  const call = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_call');
    return b && [b.getFieldValue('NAME'), b.args_(), b.getFieldValue('L0'), b.getFieldValue('A0')];
  });
  // A flow takes one map: its keys are the inputs the flow's source declares, one pill each.
  assert.deepEqual(call, ['signIn', "{ user: 'ava' }", 'user:', "'ava'"]);
  // Edit the call's arguments like a person, then save.
  await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_call');
    b.setFieldValue("'bo'", 'A0');
  });
  await page.click('#save');
  await page.waitForFunction(() => document.querySelector('#status')!.textContent!.startsWith('Saved'));
  assert.equal(readFileSync(join(dir, 'buy.spec.ts'), 'utf8'), SPEC.replace("'ava'", "'bo'"));

  // The code view is a CodeMirror editor; typing in it updates the spec text.
  await page.click('#code');
  await page.waitForSelector('#code-view .cm-editor');
  await page.click('#code-view .cm-content');
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('// typed in CodeMirror');
  assert.match(await page.inputValue('#code-text'), /\/\/ typed in CodeMirror$/);
  await page.click('#code');

  // A built-in sentence opens as a line of phrase blocks: the action's verb and its thing by part.
  const ws = (fn: string) => page.evaluate(fn);
  const fields = await ws(`(() => {
    const line = window.pbWorkspace.getAllBlocks(true).find((x) => x.type === 'pb_line');
    const q = line.getDescendants(true).find((x) => x.type === 'sb_query');
    const act = line.getDescendants(true).find((x) => x.type === 'sb_do');
    return [act.getFieldValue('W0').trim(), q.getFieldValue('NAME'), q.getFieldValue('TYPE')];
  })()`);
  assert.deepEqual(fields, ['click', '"Buy"', 'Button']);
  // Change the name and add a "wait" phrase after it, then save: the line is written as its blocks say.
  await ws(`(async () => {
    const line = window.pbWorkspace.getAllBlocks(true).find((x) => x.type === 'pb_line');
    line.getDescendants(true).find((x) => x.type === 'sb_query').setFieldValue('"Pay"', 'NAME');
    await window.pbSentence.appendPhrase(line, 'wait for 1 second');
    document.querySelector('#status').textContent = '';
  })()`);
  await page.click('#save');
  for (let k = 0; k < 50 && !readFileSync(join(dir, 'buy.spec.ts'), 'utf8').includes('Pay'); k++)
    await new Promise((r) => setTimeout(r, 100));
  assert.match(
    readFileSync(join(dir, 'buy.spec.ts'), 'utf8'),
    /await pb\('click the "Pay" Button, then wait for 1 second'\);/,
  );
  await page.waitForFunction(() => document.querySelector('#status')!.textContent!.startsWith('Saved'));
  // The query builder reads a typed query into blocks and writes the same text back.
  await page.evaluate(() =>
    (window as any).pbEditQuery('(role=button OR role=link) AND NOT text=Buy >> css=span'),
  );
  await page.waitForFunction(
    () =>
      document.querySelector('#query-text')!.textContent ===
      '(role=button OR role=link) AND NOT text=Buy >> css=span',
  );
  const kinds = await page.evaluate(
    () =>
      (window as any).Blockly.getMainWorkspace() &&
      // Every block drawn (a part inside another part is not draggable any more, so it has no
      // blocklyDraggable class: count the drawn blocks themselves).
      document.querySelectorAll('#query-ws .blocklyBlockCanvas g[data-id]').length,
  );
  assert.ok(kinds >= 6, `query blocks drawn: ${kinds}`);
  await page.click('#query-dialog button[value="cancel"]');
  // A value in a step is its own block, written as the sentence has it; a key opens its data, locked.
  await page.click('[data-file="pills.spec.ts"]');
  await page.waitForSelector('body[data-opened="pills.spec.ts"]');
  const value = await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .find((x: any) => x.type === 'sb_value' && x.value_().includes('{{'))
      ?.value_(),
  );
  assert.equal(value, '"{{users.admin.name}}"');
  await page.evaluate(() => (window as any).pbOpenData('users'));
  await page.waitForSelector('#data-dialog[open]');
  assert.equal(await page.locator('#data-text').getAttribute('readonly'), '');
  assert.match((await page.textContent('#data-note')) ?? '', /data\/users.yaml.*Used in 1 place/);
  // Unlocking warns first: every test using the data is affected.
  await page.click('#data-unlock');
  assert.match((await page.textContent('#data-warn')) ?? '', /every test that uses it \(1 place/);
  await page.click('#data-unlock');
  // The data opens as blocks; the text view edits the whole value.
  await page.click('#data-view');
  await page.fill('#data-text', '{ "admin": { "name": "Bo" } }');
  await page.click('#data-save');
  for (let k = 0; k < 50 && !readFileSync(join(dir, 'data', 'users.yaml'), 'utf8').includes('Bo'); k++)
    await new Promise((r) => setTimeout(r, 100));
  assert.equal(
    readFileSync(join(dir, 'data', 'users.yaml'), 'utf8'),
    '# people\nadmin:\n  name: Bo # owner\n',
  );
  // Change the value to a pinned key with a history pick, save: the sentence carries it.
  await page.evaluate(() => {
    const b = (window as any).pbWorkspace
      .getAllBlocks(true)
      .find((x: any) => x.type === 'sb_value' && x.value_().includes('{{'));
    b.setValue_('"{{$lastNonEmpty(users.admin.name)}}"');
    document.querySelector('#status')!.textContent = '';
  });
  await page.click('#save');
  await page.waitForFunction(() => document.querySelector('#status')!.textContent!.startsWith('Saved'));
  assert.match(
    readFileSync(join(dir, 'pills.spec.ts'), 'utf8'),
    /await pb\('enter "\{\{\$lastNonEmpty\(users\.admin\.name\)\}\}" into the "Name" Textbox'\);/,
  );
  await page.click('[data-file="buy.spec.ts"]');
  await page.waitForSelector('body[data-opened="buy.spec.ts"]');
  // A sentence the grammar does not read stays a text (custom) step.
  const [custom] = await page.evaluate(async () =>
    (window as any).pbApi.call('parse', { sentence: 'dance the "Pay" Button' }).then(
      () => ['parsed'],
      (e: Error) => [e.message],
    ),
  );
  assert.match(custom, /cannot read/);
});
