// What a gesture does and gives, and what `it` is after a way that did not work: a press on what the scroll
// before it took out of the window, the last thing as what the line gives, a wait that may end by its time,
// and the thing before as `it` where nothing a phrase names is there. In a test and on a live session.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

async function opened(t: TestContext, html: string) {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(html);
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
  return {
    page,
    ways: [
      ['test', (line: string) => runSentence(page, line, { timeout: 1000 })],
      ['session', (line: string) => runOnDriver(host, line, { timeout: 1000 })],
    ] as const,
  };
}

const button = (name: string) => `<button onclick="document.title += this.textContent">${name}</button>`;

test('a press right after a scroll in a gesture finds the page where it is, every time', async (t) => {
  const { page, ways } = await opened(t, `<title>T</title>${button('D')}<div style="height: 5000px">x</div>`);
  const [, run] = ways[0];
  // One in five read the page while it moved, and took that read for the page scrolled back.
  for (let k = 0; k < 40; k++) {
    await page.evaluate(() => scrollTo(0, 0));
    await run('scroll down -> click the "D" Button');
  }
  assert.equal(await page.title(), `T${'D'.repeat(40)}`);
});

test('a wait in a gesture may end by its time, and after a way that found nothing `it` is what it was', async (t) => {
  const { page, ways } = await opened(
    t,
    `<title>T</title>${button('A')}${button('B')}<button disabled>Off</button>`,
  );
  for (const [way, run] of ways)
    for (const [line, title] of [
      ['click the "A" Button -> wait for the "Nope" Button or 1 second -> click the "B" Button', 'TAB'],
      ['click the "A" Button, then click the "Nope" Button or click it', 'TAA'],
      ['click the "A" Button, then try click the "Nope" Button, then click it', 'TAA'],
      ['click the "A" Button, then try enter "x" into the "Nope" Textbox, then ensure it is "A"', 'TA'],
      // One that is there and cannot be pressed is what the phrase was on.
      ['click the "A" Button, then try click the "Off" Button, then ensure it is "Off"', 'TA'],
    ] as const) {
      await page.evaluate(() => {
        document.title = 'T';
      });
      await assert.doesNotReject(run(line), `${way}: ${line}`);
      assert.equal(await page.title(), title, `${way}: ${line}`);
    }
});

test('a gesture gives the thing its last phrase was on', async (t) => {
  const s = await runTests(
    freshProject(t, {
      'playwright.config.ts':
        "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
      'gives.spec.ts': `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
test('gives', async ({ page }) => {
  await page.setContent('<button>A</button><button>B</button>');
  const { element } = await pb('click the "A" Button -> click the "B" Button');
  expect(String(element)).toContain('"B"');
});
`,
    }),
    {},
  );
  assert.equal(s.failed + s.flaky, 0, JSON.stringify(s.failures, null, 1));
  assert.equal(s.passed, 1);
});
