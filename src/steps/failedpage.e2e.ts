// A failed test keeps the page its failure was on: the browser and the tab the failing step was in,
// also where the line that led there has gone back since, and in a test that opened its own browser. A
// failure that was tried and passed over names no page; one outside every step is on the page in focus.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

/** Each test's title says the heading of the page that must be kept. */
const SPEC = `import { expect } from '@playwright/test';
import { flow, pb, profile, test } from 'playblocks';

// The page kept is asked for alone, without the recording beside it.
profile({ timeline: { diagnosis: 'off' } });

flow('Look', () => pb('click the "Nope" Button', { timeout: 300 }));
flow('Look there', () => pb('in the "Alice" Browser, click the "Nope" Button', { timeout: 300 }));

const at = (t: string) => \`navigate to "\${process.env.PAGES}/\${t}"\`;
const three = async () => {
  await pb(at('Own'));
  await pb('open a new Browser as "Alice"');
  await pb(at('First'));
  await pb('click the "Second" Link, then switch to the new Tab');
  await pb('switch to the 1st Browser');
};
test('Second: a step in another browser, the line back where it was', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
});
test('First: a tab the line led to', async ({ page }) => {
  void page;
  await three();
  await pb('switch to the "Alice" Browser, then in the "First" Tab, ensure the "Nope" Button is visible', { timeout: 300 });
});
test('Second: a phrase with a browser of its own', async ({ page }) => {
  void page;
  await three();
  await pb('click the "Go" Button, then click the "Nope" Button in the "Alice" Browser', { timeout: 300 });
});
test('Second: the browser in focus, a failure outside every step', async ({ page }) => {
  void page;
  await three();
  await pb('switch to the "Alice" Browser');
  expect(1).toBe(2);
});
test('Own: a failure passed over names no page', async ({ page }) => {
  void page;
  await three();
  await pb('try: in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
  await pb('click the "Nope" Button', { timeout: 300 });
});
test('Own: nor does one before a failure outside every step', async ({ page }) => {
  void page;
  await three();
  await pb('try: in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
  expect(1).toBe(2);
});
test('Second: a step under a colon', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser:', async () => {
    await pb('click the "Nope" Button', { timeout: 300 });
  });
});
test('Second: a step on a page handed to it', async ({ page, context }) => {
  void page;
  const other = await context.newPage();
  await other.goto(\`\${process.env.PAGES}/Second\`);
  await pb('click the "Nope" Button', { page: other, timeout: 300 });
});
test('Second: nothing there to go through', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser, for every Row, click it', { timeout: 300 });
});
test('Second: a flow run there', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser, run "Look"');
});
test('Second: a flow that goes there itself', async ({ page }) => {
  void page;
  await three();
  await pb('run "Look there"');
});
test('Second: a soft failure on the way to a hard one', async ({ page }) => {
  void page;
  await three();
  await pb('verify the "Nope" Button is visible', { timeout: 300 });
  await pb('in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
});
test.describe('a clean-up that goes elsewhere', () => {
  test.afterEach(async () => void (await pb('switch to the 1st Browser')));
  test('Second: the failure was before it', async ({ page }) => {
    void page;
    await three();
    await pb('switch to the "Alice" Browser, then click the "Nope" Button', { timeout: 300 });
  });
});
test('Own: the tab it failed in is closed', async ({ page, context }) => {
  await page.goto(\`\${process.env.PAGES}/Own\`);
  const other = await context.newPage();
  await other.goto(\`\${process.env.PAGES}/Gone\`);
  await pb('click the "Nope" Button', { page: other, timeout: 300 }).finally(() => other.close());
});
test('First: a test that opens its own browser', async () => {
  await pb(at('First'));
  await pb('click the "Nope" Button', { timeout: 300 });
});
test('Second: the last browser of a test that opens its own', async () => {
  await pb(at('First'));
  await pb('open a new Browser as "Alice"');
  await pb(at('Second'));
  await pb('switch to the 1st Browser');
  await pb('in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
});
test('Second: a check that failed softly there', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser, verify the "Nope" Button is visible', { timeout: 300 });
});
`;

test('a failed test keeps the page its failure was on', async (t) => {
  const pages = createServer((req, res) => {
    const name = (req.url ?? '').slice(1);
    res.setHeader('content-type', 'text/html');
    res.end(
      `<!doctype html><title>${name}</title><h1>${name}</h1><button>Go</button><a href="/Second" target="_blank">Second</a>`,
    );
  });
  await new Promise<void>((done) => pages.listen(0, '127.0.0.1', done));
  t.after(() => pages.close());
  const { port } = pages.address() as AddressInfo;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PAGES: `http://127.0.0.1:${port}` }));
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => existsSync(join(res, x, 'launch.json')))!;
  const wrong: string[] = [];
  let seen = 0;
  for (const d of readdirSync(join(res, launch))) {
    const file = join(res, launch, d, 'record.json');
    if (!existsSync(file)) continue;
    seen++;
    const record = JSON.parse(readFileSync(file, 'utf8'));
    const title = record.test.title as string;
    const snap = join(res, launch, d, 'diagnosis', 'snapshot.json');
    const kept = existsSync(snap)
      ? /"(Own|First|Second|Gone)"/.exec(readFileSync(snap, 'utf8'))?.[1]
      : 'no page';
    if (kept !== title.split(':')[0]) wrong.push(`${title}: kept ${kept}`);
  }
  assert.equal(seen, SPEC.match(/^ *test\('/gm)!.length);
  assert.deepEqual(wrong, []);
});
