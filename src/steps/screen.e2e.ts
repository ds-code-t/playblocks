// A screen block's picture: recorded on the first run, compared on a later one, and taken without
// a style written onto the page's fields.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

test('a screen block records its picture, then compares how the page looks, writing no style onto its fields', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    's.spec.ts': `import { pb, screen, test } from 'playblocks';
const PAGE = \`<h1>Open account</h1><label>Account number <input id="acct"></label><button>Open</button>
<script>
  window.styled = 0;
  new MutationObserver((list) => { window.styled += list.length; })
    .observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
</script>\`;
const open = () => screen('Open account', async () => { await pb('click the "Open" Button'); }, { look: 'looks' });
test.describe.serial('a screen block', () => {
  for (const run of ['records', 'compares'])
    test(run, async ({ page }) => {
      await page.setContent(PAGE);
      await page.locator('#acct').focus();
      if (!(await open())) throw new Error('the screen block did not pass');
      const styled = await page.evaluate(() => (window as any).styled);
      if (styled) throw new Error(styled + ' style change(s) were made on the page');
    });
});
`,
  });
  await runTests(dir, {});
  assert.ok(existsSync(join(dir, 'screens', 'Open-account', 'screen.png')), 'the recorded picture');
  assert.ok(existsSync(join(dir, 'screens', 'Open-account', 'elements.json')), 'the recorded elements');
});
