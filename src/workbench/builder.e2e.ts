// The add-step picker, the function builder, the project's own code (definitions, argument pills), text and
// blocks toggles, and the data view (unlock warning, copy key handling, rename everywhere).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { codeText } from '../registry/index.ts';
import { startWorkbench } from './index.ts';
import { clickMoved } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { test, pb } from 'playblocks';

test('b', async ({ page }) => {
  await pb('click the "Save" Button');
  await pb('navigate to "{{admin.url}}"');
});
`;

test('the picker, the builder, definitions, text toggles and the data view', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'b.spec.ts': SPEC,
    'data/admin.yaml': '$key: adminUser\nurl: https://example.com\n',
  });
  defineIn(dir, 'template function', 'shout', {
    about: 'Capitals and an exclamation mark.',
    inputs: { text: { kind: 'text' } },
    run: codeText('({ text }) => `${text.toUpperCase()}!`'),
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="b.spec.ts"]');
  await page.waitForSelector('body[data-opened="b.spec.ts"]');
  const save = async (has: string) => {
    await page.evaluate(() => {
      document.querySelector('#status')!.textContent = '';
    });
    await page.click('#save');
    await page.waitForFunction(() => document.querySelector('#status')!.textContent!.startsWith('Saved'));
    const text = readFileSync(join(dir, 'b.spec.ts'), 'utf8');
    assert.ok(text.includes(has), `${has}\n---\n${text}`);
  };

  // Select the first step and press "/": the picker. A typed sentence is read live.
  await page.evaluate(() => {
    const w = window as any;
    w.Blockly.getFocusManager().focusNode(
      w.pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_line'),
    );
  });
  await page.keyboard.press('/');
  await page.waitForSelector('#picker[open]');
  // The grammar's phrases, the project's own functions (read from source, with help) and control blocks.
  const groups = await page.locator('#picker-list .group').allTextContents();
  for (const g of ['Phrase', 'Function', 'Control']) assert.ok(groups.includes(g), g);
  assert.match(
    (await page.textContent('#picker-list')) ?? '',
    /\$shout\(text\)[\s\S]*Capitals and an exclamation mark/,
  );
  await page.fill('#picker-q', 'click the "Agree" Checkbox');
  await page.waitForSelector('#picker-list li .group:text("Sentence")');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Added/.test(document.querySelector('#status')!.textContent!));
  await save(`await pb('click the "Save" Button');\n  await pb('click the "Agree" Checkbox');`);

  // A phrase row's + adds a phrase after that row.
  await page.evaluate(() => {
    const w = window as any;
    const b = w.pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_line');
    w.pbOpenPicker({ phrase: b, row: 0 });
  });
  await page.waitForSelector('#picker[open]');
  await page.fill('#picker-q', 'wait for 2 seconds');
  await page.waitForSelector('#picker-list li .group:text("Sentence")');
  await page.keyboard.press('Enter');
  await save(`click the "Save" Button, then wait for 2 seconds`);

  // Show as text, then as blocks again.
  await page.evaluate(async () => {
    const w = window as any;
    await w.pbToggleText(w.pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_line'));
  });
  const asText = await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((x: any) => x.type === 'pb_step')
      .map((x: any) => x.getFieldValue('SENTENCE')),
  );
  assert.ok(asText.includes('click the "Save" Button, then wait for 2 seconds'), String(asText));

  // The builder: a function with a typed input and its code, a definition of the project's.
  await clickMoved(page, '#build');
  await page.waitForSelector('#builder[open]');
  await page.fill('#builder-name', 'initials');
  await page.fill('#builder-help', 'The first letters of a name.');
  await page.fill('#builder-code', "return text.split(' ').map((w) => w[0]).join('');");
  // A kind the grammar has not is refused, and nothing is written.
  await page.fill('#builder-gives', '@typable');
  await page.click('#builder-save');
  await page.waitForFunction(() =>
    /no tag is called @typable/.test(document.querySelector('#status')!.textContent!),
  );
  await page.fill('#builder-gives', 'text');
  await page.click('#builder-save');
  await page.waitForFunction(() =>
    /Saved profiles\/default\/template-functions\//.test(document.querySelector('#status')!.textContent!),
  );
  const built = readFileSync(join(dir, 'profiles/default/template-functions/initials.ts'), 'utf8');
  assert.match(built, /export default define\('template function', 'initials', \{/);
  assert.match(built, /about: 'The first letters of a name\.',/);
  assert.match(built, /inputs: \{\n\s+text: \{\n\s+kind: 'text',/);
  assert.match(built, /gives: 'text',/);
  assert.match(built, /run: \(\{ text \}\) => \{\n {4}return text\.split/);
  // It is in the picker now.
  await page.keyboard.press('/');
  await page.waitForSelector('#picker[open]');
  await page.fill('#picker-q', 'initials');
  await page.waitForSelector('#picker-list li:has-text("$initials(text)")');
  await page.click('#picker button[value="cancel"]');

  // The project's own function opens its real TypeScript.
  await page.evaluate(() => (window as any).pbOpenDefinition('shout'));
  await page.waitForSelector('#editor[open]');
  assert.match(
    (await page.textContent('#editor-title')) ?? '',
    /profiles\/default\/template-functions\/shout\.ts:3/,
  );
  await page.click('#editor button[value="cancel"]');

  // The data view: a copy can't keep a $key: remove it, or a new key (red until unique).
  let copied: unknown;
  await page.exposeFunction('pbCopied', (v: unknown) => {
    copied = v;
  });
  await page.evaluate(() => (window as any).pbOpenData('admin', (v: unknown) => (window as any).pbCopied(v)));
  await page.waitForSelector('#data-dialog[open]');
  await page.click('#data-copy');
  await page.waitForSelector('#data-copykey:not([hidden])');
  await page.locator('#data-copykey input[type="radio"]').nth(1).check();
  await page.fill('#data-newkey', 'adminUser');
  assert.ok(await page.locator('#data-copy-ok').isDisabled(), 'a used key is refused');
  await page.fill('#data-newkey', 'adminCopy');
  await page.click('#data-copy-ok');
  await page.waitForFunction(() => !document.querySelector('#data-dialog')!.hasAttribute('open'));
  for (let k = 0; k < 20 && !copied; k++) await page.waitForTimeout(50);
  assert.deepEqual(copied, { $key: 'adminCopy', url: 'https://example.com' });

  // Rename everywhere: every place is listed first, then changed.
  await page.evaluate(() => (window as any).pbOpenData('admin'));
  await page.waitForSelector('#data-dialog[open]');
  await page.click('#data-rename-open');
  await page.fill('#data-rename-to', 'boss');
  await page.click('#data-rename-preview');
  await page.waitForSelector('#data-rename ul.places li');
  assert.match((await page.textContent('#data-rename')) ?? '', /b\.spec\.ts:\d+/);
  await page.click('#data-rename-apply');
  for (let k = 0; k < 50 && !readFileSync(join(dir, 'b.spec.ts'), 'utf8').includes('boss'); k++)
    await page.waitForTimeout(100);
  assert.match(readFileSync(join(dir, 'b.spec.ts'), 'utf8'), /navigate to "\{\{boss\.url\}\}"/);
  // The data file itself is renamed (a path of the tree), so the reference still finds it.
  assert.match(readFileSync(join(dir, 'data', 'boss.yaml'), 'utf8'), /url: https/);
});
