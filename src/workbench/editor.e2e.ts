// Phase 19: flow-call blocks and the phrase table in the Workbench editor.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { PHRASES } from '../steps/index.ts';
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

export const signIn = flow('Sign in', async ({ user }) => {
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

test('flow calls open as blocks and save back; the phrase editor offers every phrase', async (t) => {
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
  // A flow takes one map: its keys are read from the flow's source, one pill each.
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

  // A built-in sentence opens as a phrase block with valid-word dropdowns.
  const ws = (fn: string) => page.evaluate(fn);
  const fields = await ws(`(() => {
    const b = window.pbWorkspace.getAllBlocks(true).find((x) => x.type === 'pb_phrase');
    return b && [b.getFieldValue('R0_VERB'), window.pbBlocks.pillTextOf(b.getInputTargetBlock('R0_TXT')), b.getFieldValue('R0_CAT')];
  })()`);
  assert.deepEqual(fields, ['click', 'Buy', 'Button']);
  // Change the text and add a "wait" phrase, then save: the sentence is written by the grammar.
  await ws(`(() => {
    const b = window.pbWorkspace.getAllBlocks(true).find((x) => x.type === 'pb_phrase');
    b.getInputTargetBlock('R0_TXT').setPill_('Pay');
    b.addPhrase_();
    b.setVerb_(1, 'waitms');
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
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some((x: any) => x.type === 'pb_phrase' && x.getInputTargetBlock('R0_TXT')?.text_ === 'Pay'),
  );
  // The key block (keys by system): one slot per system, written as one phrase.
  await ws(`(() => {
    const b = window.pbWorkspace.getAllBlocks(true).find((x) => x.type === 'pb_phrase');
    b.addPhrase_();
    b.setVerb_(2, 'presssys');
    document.querySelector('#status').textContent = '';
  })()`);
  await page.waitForTimeout(300);
  await page.click('#save');
  for (let k = 0; k < 50 && !readFileSync(join(dir, 'buy.spec.ts'), 'utf8').includes('Mac:'); k++)
    await new Promise((r) => setTimeout(r, 100));
  assert.match(
    readFileSync(join(dir, 'buy.spec.ts'), 'utf8'),
    // Keys by system in the grammar's wording: one value, each system's keys after its name.
    /press \\'Mac: Meta\+A; Windows, Linux: Control\+A\\'/,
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
  // Pills: a value slot holds a pill coloured by type; a key opens its data, locked.
  await page.click('[data-file="pills.spec.ts"]');
  await page.waitForSelector('body[data-opened="pills.spec.ts"]');
  const pill = await page.evaluate(() => {
    const b = (window as any).pbWorkspace
      .getAllBlocks(true)
      .find((x: any) => x.type === 'pb_pill' && x.text_.includes('{{'));
    return b && [b.kind_, b.getFieldValue('LABEL'), b.text_];
  });
  // A data-file key is an external reference (the value-style dictionary): its label carries ↗.
  assert.deepEqual(pill, ['reference', '↗ users.admin.name', '{{users.admin.name}}']);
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
  // Change the pill to a pinned key with a history pick, save: the sentence carries it.
  await page.evaluate(() => {
    const b = (window as any).pbWorkspace
      .getAllBlocks(true)
      .find((x: any) => x.type === 'pb_pill' && x.text_.includes('{{'));
    b.setPill_('{{$lastNonEmpty(users.admin.name)}}');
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
  // A sentence the grammar does not read stays a text (custom) step; its phrase dialog offers every form.
  await page.evaluate(() => {
    const w = window as any;
    const block = w.pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_step');
    w.Blockly.ContextMenuRegistry.registry.getItem('pb_phrases').callback({ block });
  });
  await page.waitForSelector('#phrase-dialog[open] #phrase-add option:nth-child(2)', { state: 'attached' });
  const offered = await page
    .locator('#phrase-add option')
    .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
  for (const p of PHRASES) assert.ok(offered.includes(p.example), p.example);
  await page.selectOption('#phrase-add', 'wait for 2 seconds');
  await page.click('#phrase-dialog button[value="ok"]');
  await page.waitForFunction(
    () =>
      (window as any).pbWorkspace
        .getAllBlocks(true)
        .find((x: any) => x.type === 'pb_step')
        .getFieldValue('SENTENCE') === 'dance with the "Buy" Button, then wait for 2 seconds',
  );
  // A sentence the grammar does not read stays a text (custom) step.
  const [custom] = await page.evaluate(async () =>
    (window as any).pbApi.call('parse', { sentence: 'dance the "Pay" Button' }).then(
      () => ['parsed'],
      (e: Error) => [e.message],
    ),
  );
  assert.match(custom, /cannot read/);
});
