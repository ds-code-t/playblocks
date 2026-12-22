import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freePort, freshProject } from '../../scripts/testkit.ts';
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

test('an ES module project using defineConfig, its web server beside it, runs through playblocks test and plain Playwright', async (t) => {
  const port = await freePort();
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts': `import { defineConfig } from 'playblocks';\nexport default defineConfig({ timeout: 4321, webServer: { command: 'node serve.mjs', port: ${port} } });\n`,
    'serve.mjs': `import { createServer } from 'node:http';
createServer((_, res) => res.end('<button>Go</button>')).listen(${port});\n`,
    'esm.spec.ts': `import { test, expect } from 'playblocks';
test('esm', async ({ page }) => {
  expect(test.info().timeout).toBe(4321);
  await page.goto('http://localhost:${port}/');
  await expect(page.getByRole('button', { name: 'Go' })).toBeVisible();
});`,
  });
  assert.equal((await runTests(dir, {})).passed, 1);
  const r = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--reporter=dot'], {
    cwd: dir,
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

/** The files of a folder that hold a word, a zip's insides aside. */
const holding = (dir: string, word: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && !e.parentPath.includes('node_modules'))
    .map((e) => join(e.parentPath, e.name))
    .filter((f) => !f.endsWith('.spec.ts') && readFileSync(f, 'latin1').includes(word));

test('reporters a project names run beside the records, and without a reporter of ours no password is left', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ reporter: [['./mine.ts'], ['junit', { outputFile: 'out/j.xml' }]] });\n",
    'mine.ts': `import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
export default class Mine {
  onEnd() { writeFileSync(join(import.meta.dirname, 'mine.txt'), 'ran'); }
}
`,
    'typed.spec.ts': `import { data, expect, pb, test } from 'playblocks';
test('typed', async ({ page }) => {
  await page.setContent('<label>Password <input type="password"></label>');
  data.set('word', ['Qz7', 'horse', '41'].join('-'));
  await pb('enter "{{word}}" into the "Password" Textbox');
  await expect(page.locator('input')).toHaveValue(/horse/);
});
`,
  });
  assert.equal((await runTests(dir, {})).passed, 1);
  assert.ok(existsSync(join(dir, 'playblocks-results')));
  assert.ok(existsSync(join(dir, 'mine.txt')));
  assert.ok(existsSync(join(dir, 'out', 'j.xml')));
  assert.deepEqual(holding(dir, 'Qz7-horse-41'), []);
  const cli = ['node_modules/@playwright/test/cli.js', 'test', '--reporter=dot'];
  const r = spawnSync(process.execPath, cli, { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stderr, /PLAYBLOCKS_NO_RECORDS/);
  assert.deepEqual(holding(dir, 'Qz7-horse-41'), []);
});
