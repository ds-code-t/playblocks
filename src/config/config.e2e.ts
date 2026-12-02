import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { showConfig } from './index.ts';
import { runTests } from './runner.ts';

test('a fresh folder with only one spec file runs green', async (t) => {
  const dir = freshProject(t, {
    'hello.spec.ts': `import { test, expect } from '@playwright/test';
test('hello', async ({ page }) => {
  await page.setContent('<h1>Hello</h1>');
  await expect(page.getByRole('heading')).toHaveText('Hello');
});`,
  });
  const s = await runTests(dir, {});
  assert.equal(s.passed, 1);
  assert.equal(s.failed, 0);
});

test('a project setting overrides a default', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': 'export default { timeout: 12345, use: { headless: true } };\n',
    'timeout.spec.ts': `import { test, expect } from '@playwright/test';
test('timeout comes from the project', async () => {
  expect(test.info().timeout).toBe(12345);
});`,
  });
  const shown = await showConfig(dir);
  const timeout = shown.find((v) => v.key === 'timeout');
  assert.deepEqual(timeout, { key: 'timeout', value: 12345, source: 'playwright.config.ts' });
  assert.equal(shown.find((v) => v.key === 'fullyParallel')?.source, 'default');
  const s = await runTests(dir, {});
  assert.equal(s.passed, 1);
});

test('a failing test fails the run with a compact reason', async (t) => {
  const dir = freshProject(t, {
    'bad.spec.ts': `import { test, expect } from '@playwright/test';
test('bad', async () => { expect(1).toBe(2); });`,
  });
  await assert.rejects(runTests(dir, {}), (e: Error & { code: string }) => {
    assert.equal(e.code, 'E_ASSERT');
    assert.match(e.message, /1 failed, 0 passed: bad\.spec\.ts:2 bad/);
    return true;
  });
});

test('an ES module project using defineConfig runs through playblocks test and plain Playwright', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ timeout: 4321 });\n",
    'esm.spec.ts': `import { test, expect } from 'playblocks';
test('esm', async ({ page }) => {
  expect(test.info().timeout).toBe(4321);
  await page.setContent('<button>Go</button>');
  await expect(page.getByRole('button', { name: 'Go' })).toBeVisible();
});`,
  });
  assert.equal((await runTests(dir, {})).passed, 1);
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--reporter=dot'], {
    cwd: dir,
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
