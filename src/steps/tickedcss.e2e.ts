// A CSS selector and an XPath of a definition or a line, in a plain run: a switch styled by its hidden box
// is told by what is ticked now, whoever ticked it, and a row by its place in its own table's body, as a
// browser finds both. What a page as it is kept cannot say stops the line, and `check` says it before.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const said = (line: string) => pb(line, { timeout: 400 }).then(() => 'it held', (e: Error) => e.message);

test('a switch told by its box is lit when the box is ticked now', async ({ page }) => {
  await page.setContent(\`<label class="toggle"><input type="checkbox" checked>Mail</label>
    <label class="toggle"><input type="checkbox">Post</label>
    <fieldset disabled><button class="go">Pay</button></fieldset>\`);
  await pb('ensure the 1st Toggle is lit, and ensure the 2nd Toggle is not lit');
  await page.getByLabel('Mail').click();
  await page.getByLabel('Post').click();
  await pb('ensure the 1st Toggle is not lit, and ensure the 2nd Toggle is lit');
  await pb('ensure the "Post" Lit Toggle exists, and ensure no "Mail" Lit Toggle exists');
  for (const line of ['ensure the 1st Toggle is lit', 'ensure the 2nd Toggle is not lit', 'ensure the "Mail" Lit Toggle exists'])
    expect(await said(line), line).not.toBe('it held');
  await pb('click the 1st Lit Toggle');
  await expect(page.getByLabel('Post')).not.toBeChecked();
  await pb('ensure no Lit Toggle exists, and ensure the "Pay" Button is shut');
  expect(await said('ensure the "Pay" Button is not hot')).toMatch(/:hover cannot be asked of a page as it is kept/);
});

test('a row by its place in an XPath is the row a browser finds', async ({ page }) => {
  await page.setContent(\`<table><thead><tr><th>Name</th><th></th></tr></thead><tbody>\${['Ada', 'Bo']
    .map((n) => \`<tr><td>\${n}</td><td><button onclick="document.title += '\${n}'">Pay</button></td></tr>\`)
    .join('')}</tbody></table>\`);
  await pb('click the @bos.pay');
  await expect(page).toHaveTitle('Bo');
  await pb('click the @first.pay');
  await expect(page).toHaveTitle('BoAda');
});
`;

test('selectors ask the page as it is now, in a plain run', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/ticked.spec.ts': SPEC,
  });
  const state = (name: string, shows: string) =>
    defineIn(dir, 'state', name, { about: 'It is so.', meaning: { shows } });
  state('lit', '.toggle:has(input:checked)');
  state('shut', '.go:disabled');
  state('hot', '.go:hover');
  defineIn(dir, 'element type', 'Toggle', { css: '.toggle', formsConfirmed: true });
  defineIn(dir, 'element type', 'Lit Toggle', {
    css: '.toggle:has(input:checked)',
    routes: ['on it'],
    formsConfirmed: true,
  });
  defineIn(dir, 'named selector', 'bos.pay', { query: '//table//tr[2]//button' });
  defineIn(dir, 'named selector', 'first.pay', { query: 'xpath=(//tbody//tr[1]//button)[1]' });
  const { passed } = await runTests(dir, {});
  assert.equal(passed, 2);
  const out = await main(['check'], { out: () => {}, cwd: dir, env: {} });
  assert.match(JSON.stringify(out), /hot.*:hover cannot be asked of a page as it is kept/);
});
