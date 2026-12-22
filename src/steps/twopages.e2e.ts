// A line and the page it is on: one that closes its own tab goes on, a page a call is given stays that
// call's page while another runs beside it, one that opens a browser too, and the test's own page is in use
// again once it is closed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';

const SPEC = `import { writeFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

const OPENER = \`<title>Shop</title><button onclick="window.open('https://shop.test/pop')">Open</button><button>Pay</button>\`;
const POPUP = \`<title>Pop</title><input placeholder="Code" onkeydown="if (event.key === 'x') close()"><button onclick="close()">Shut</button>\`;

test.beforeEach(async ({ page }) => {
  await page.context().route('https://shop.test/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html>' + (r.request().url().endsWith('/pop') ? POPUP : OPENER) }));
  await pb('navigate to "https://shop.test/"');
});

test('a click that closes its tab, with more on its line', async () => {
  const told: string[] = [];
  for (const rest of [', then save "after {{x}}" as "y"', ', then switch to the 1st Tab, then save "after {{x}}" as "y"', '; save "after {{x}}" as "y"']) {
    await pb('click the "Open" Button, then switch to the new Tab');
    await pb('click the "Shut" Button as "x"' + rest);
    told.push(resolve('{{y}}') as string);
    await pb('switch to the 1st Tab, then ensure the "Pay" Button is visible');
  }
  await pb('click the "Open" Button, then switch to the new Tab');
  await pb('enter "x" into the "Code" Textbox, then save "typed" as "y"');
  told.push(resolve('{{y}}') as string);
  writeFileSync('told.json', JSON.stringify(told));
});

test('a page a call is given stays its page, and the next line is on the test\\'s own once it closes', async ({ page }) => {
  const second = await page.context().newPage();
  const third = await (await page.context().browser()!.newContext()).newPage();
  await second.setContent('<button>One</button><button>Two</button><button>Three</button>');
  await third.setContent('<button>Only</button>');
  for (let i = 0; i < 3; i++)
    await Promise.all([
      pb('ensure exactly 2 Buttons are visible', { page }),
      pb('ensure exactly 3 Buttons are visible, then click the "Two" Button', { page: second }),
      pb('ensure exactly 1 Button is visible, then click the "Only" Button', { page: third }),
    ]);
  await pb('click the "One" Button', { page: second });
  await second.close();
  await pb('ensure the "Pay" Button is visible');
  await pb('click the "Only" Button', { page: third });
  await third.close();
  await pb('click the "Pay" Button');
  expect(page.url()).toBe('https://shop.test/');
});

test('a browser that a call opens beside another leaves that one on its page', async ({ page }) => {
  const second = await page.context().newPage();
  const html = (name: string) => \`<title>\${name}</title><button onclick="document.title += ' saved'">Save</button>\`;
  await second.setContent(html('Second'));
  const bob = \`data:text/html,\${encodeURIComponent(html('Bob'))}\`;
  await Promise.all([
    pb(\`open a new Browser as "Bob", then navigate to "\${bob}"\`, { page }),
    pb('wait for 2 seconds, then click the "Save" Button', { page: second }),
  ]);
  expect(await second.title()).toBe('Second saved');
  // The test goes on in the browser that was opened.
  await pb('ensure the title is "Bob"');
});
`;

test('a line keeps to its page, and outlives a tab it closes', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1, timeout: 60_000 });\n",
    'pages.spec.ts': SPEC,
  });
  const r = await runTests(dir, {});
  assert.equal(r.failed, 0, JSON.stringify(r).slice(0, 3000));
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'told.json'), 'utf8')), [
    'after Shut',
    'after Shut',
    'after Shut',
    'typed',
  ]);
});

test('a page that closes while it is read fails that read alone', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  // One more failure that nobody waits for would end this test, as it ends a test of the project.
  for (let i = 0; i < 12; i++) {
    const page = await browser.newPage();
    await page.setContent('<button>One</button>'.repeat(2000));
    const read = new BrowserDriver(page).snapshot().then(
      () => 'read',
      () => 'closed',
    );
    await page.waitForTimeout(i * 5);
    await page.close();
    assert.match(await read, /read|closed/);
  }
  await new Promise((r) => setTimeout(r, 200));
});
