import assert from 'node:assert/strict';
import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { showConfig } from './index.ts';
import { runTests } from './runner.ts';

const repo = resolve(import.meta.dirname, '../..');

export function freshProject(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'pb-e2e-'));
  symlinkSync(join(repo, 'node_modules'), join(dir, 'node_modules'), 'dir');
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

test('a fresh folder with only one spec file runs green', async () => {
  const dir = freshProject({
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

test('a project setting overrides a default', async () => {
  const dir = freshProject({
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

test('a failing test fails the run with a compact reason', async () => {
  const dir = freshProject({
    'bad.spec.ts': `import { test, expect } from '@playwright/test';
test('bad', async () => { expect(1).toBe(2); });`,
  });
  await assert.rejects(runTests(dir, {}), (e: Error & { code: string }) => {
    assert.equal(e.code, 'E_ASSERT');
    assert.match(e.message, /1 failed, 0 passed: bad\.spec\.ts:2 bad/);
    return true;
  });
});
