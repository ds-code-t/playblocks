// What stays where it was put when a test has two browsers: a mouse held down in one is let go there, and a
// browser that the test's own code closes, or a page closed before it is given, is no browser of the test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

const url = (name: string) => \`data:text/html,\${encodeURIComponent(\`<title>\${name}</title><button>Go</button><button>Stay</button><p id="n"></p>
<script>for (const on of ['mousedown', 'mouseup']) addEventListener(on, (e) => { n.textContent += on.slice(5) + ' ' + e.target.textContent + ';'; });</script>\`)}\`;
const said = (page: Page) => page.locator('#n').textContent();
const fails = (line: string, opts = {}) => pb(line, { timeout: 600, ...opts }).then(() => 'holds', (e: Error) => e.message);

/** The test's own browser in focus, "Alice" beside it. */
async function open(page: Page): Promise<Page> {
  await page.goto(url('Main'));
  await pb(\`open a new Browser as "Alice", then navigate to "\${url('Alice')}"\`);
  await pb('switch to the 1st Browser');
  return page.context().browser()!.contexts().at(-1)!.pages()[0]!;
}

test('the mouse is let go where it is held down', async ({ page }) => {
  const alice = await open(page);
  await pb('press the mouse on the "Go" Button in the "Alice" Browser, then release the mouse');
  expect([await said(page), await said(alice)]).toEqual(['', 'down Go;up Go;']);
  // Over a line of its own, and moved there on the way.
  await pb('press the mouse on the "Go" Button in the "Alice" Browser');
  await pb('move the mouse to the "Stay" Button');
  await pb('release the mouse');
  expect([await said(page), await said(alice)]).toEqual(['', 'down Go;up Go;down Go;up Stay;']);
  // It is up again, and a click there lets go of it too: it moves here.
  const over = () => page.evaluate("document.querySelector('button:hover')?.textContent");
  await pb('move the mouse to the "Stay" Button');
  expect(await over()).toBe('Stay');
  await pb('press the mouse on the "Go" Button in the "Alice" Browser, then click the "Go" Button in the "Alice" Browser');
  await pb('move the mouse to the "Go" Button');
  expect(await over()).toBe('Go');
  // It moves and is pressed here.
  await pb('press the mouse on the "Go" Button, then release the mouse on the "Stay" Button');
  expect(await said(page)).toBe('down Go;up Stay;');
  // Held in both, it is the one here; a click there has let go of it.
  await pb('press the mouse on the "Go" Button in the "Alice" Browser, then press the mouse on the "Go" Button, then release the mouse');
  expect(await said(page)).toBe('down Go;up Stay;down Go;up Go;');
  await page.mouse.move(0, 300);
  await pb('click the "Stay" Button in the "Alice" Browser, then move the mouse to the "Go" Button');
  expect(await over()).toBe('Go');
});

test('a browser the test closes itself is gone, and so is a page closed before it is given', async ({ page, browser }) => {
  const alice = await open(page);
  const context = await browser.newContext();
  const other = await context.newPage();
  await other.close();
  expect(await fails('log "x"', { page: other })).toMatch(/the page this step was given is closed/);
  await pb('ensure the title in the last Browser is "Alice"');
  expect(await fails('in the 3rd Browser, log "x"')).toMatch(/no such Browser/);
  await pb('switch to the "Alice" Browser');
  await alice.context().close();
  await pb('ensure the title is "Main"');
  await pb('ensure "{{$BROWSERS[1]}}" is not resolved');
  expect(await fails('in the "Alice" Browser, log "x"')).toMatch(/no such Browser/);
});
`;

test('a held mouse and a closed browser, with two browsers', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'elsewhere.spec.ts': SPEC,
  });
  const s = await runTests(dir, {});
  assert.deepEqual([s.passed, s.failed], [2, 0], JSON.stringify(s.failures, null, 1));
});
