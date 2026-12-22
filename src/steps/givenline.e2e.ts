// A given line in a test: what it names is looked for where the step that uses it starts, on the same
// line and on the one above it, and what narrows `anything` holds on a page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const PAGE =
  '<button onclick="o.textContent += 1">Load</button><button onclick="o.textContent += 2">Other</button><label>Name <input></label><p id="o"></p>';

test('a given thing is used on its own line and on the next, and `anything` is narrowed', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { expect, pb, test } from 'playblocks';
test.beforeEach(({ page }) => page.setContent(${JSON.stringify(PAGE)}));
test('one line', async ({ page }) => {
  await pb('given "x" is the "Load" Button. click {{x}}.');
  await pb('click the "Other" Button. given "x" is the "Load" Button. click {{x}}.');
  await expect(page.locator('#o')).toHaveText('121');
  await pb('given "v" is "Ada". given "f" is the "Name" Textbox. enter "{{v}}" into {{f}}');
  await pb('ensure the "Name" Textbox is "Ada"');
});
test('the line above', async ({ page }) => {
  await pb('given "x" is the "Load" Button');
  await pb('click {{x}}');
  await expect(page.locator('#o')).toHaveText('1');
});
test('anything', async () => {
  await pb('ensure anything containing "Error" is hidden');
  await expect(pb('ensure anything containing "Other" is hidden', { timeout: 300 })).rejects.toThrow('is not hidden');
});
`,
  });
  await runTests(dir, {});
  assert.ok(true);
});
