// One test per work area (Dan, 2026-12-14 8:18 PM: "Only the current test should be in one work area
// anyway, even if there are more tests in same file"): the canvas holds one test, the test bar
// switches, edits survive a switch, and saving writes the rest of the file as it was.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('click the "Home" Link');
});

test('one', async () => {
  await pb('click the "A" Button');
});

test.describe('group', () => {
  test('two', async () => {
    await pb('click the "B" Button');
  });

  test('three', async () => {
    await pb('click the "C" Button');
  });
});
`;

test('the work area holds one test; the test bar switches; saving keeps the rest of the file', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/m.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, any>;
  };
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="tests/m.spec.ts"]');
  await page.waitForSelector('body[data-opened="tests/m.spec.ts"]');

  const canvas = () =>
    page.evaluate(() => {
      const ws = (window as any).pbWorkspace;
      const all = ws.getAllBlocks(true);
      return {
        tests: all.filter((b: any) => b.type === 'pb_test').map((b: any) => b.getFieldValue('TITLE')),
        steps: all.filter((b: any) => b.type === 'pb_phrase').length,
      };
    });
  // The first test only, with its one step.
  assert.deepEqual(await canvas(), { tests: ['one'], steps: 1 });
  const bar = await page.$$eval('#test-bar [data-test]', (bs) =>
    bs.map((b) => [b.textContent, b.getAttribute('aria-selected')]),
  );
  assert.deepEqual(bar, [
    ['one', 'true'],
    ['group › two', 'false'],
    ['group › three', 'false'],
    ['File setup', 'false'],
  ]);
  const st = await agent('wb.state');
  assert.equal(st.test, 'one');
  assert.deepEqual(st.tests, ['one', 'group › two', 'group › three']);

  // The person switches to "three": only it, inside its group.
  await page.click('#test-bar [data-test="group › three"]');
  await page.waitForFunction(() =>
    (window as any).pbWorkspace.getAllBlocks(true).some((b: any) => b.getFieldValue?.('TITLE') === 'three'),
  );
  assert.deepEqual(await canvas(), { tests: ['three'], steps: 1 });
  // An edit here: the step's button becomes "D".
  await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(true).find((x: any) => x.type === 'pb_phrase');
    b.getInputTargetBlock('R0_TXT').setPill_('D');
  });
  // The agent switches back to "one" with wb.open --test; the edit to "three" is kept in the file.
  await agent('wb.open', 'tests/m.spec.ts', '--test', 'one');
  assert.deepEqual(await canvas(), { tests: ['one'], steps: 1 });
  assert.equal((await agent('wb.state')).test, 'one');

  // The file setup: the hook is there, each test is one locked, collapsed line.
  await agent('wb.open', 'tests/m.spec.ts', '--test', 'setup');
  const setup = await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_test')
      .map((b: any) => [b.isCollapsed(), b.isMovable(), b.isDeletable()]),
  );
  assert.deepEqual(setup, [
    [true, false, false],
    [true, false, false],
    [true, false, false],
  ]);

  // Save: "three" carries the edit, and the rest of the file is byte for byte.
  await page.click('#save');
  await page.waitForFunction(() =>
    /Saved|No changes/.test(document.querySelector('#status')?.textContent ?? ''),
  );
  const text = readFileSync(join(dir, 'tests', 'm.spec.ts'), 'utf8');
  assert.equal(text, SPEC.replace('click the "C" Button', 'click the "D" Button'));
  // An unknown test name says which tests there are.
  const bad = await main(['wb.open', 'tests/m.spec.ts', '--test', 'nope'], {
    out: () => {},
    cwd: dir,
    env: {},
  });
  assert.equal(bad.ok, false);
  assert.match(JSON.stringify(bad.err), /group › two/);
});
