import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { pwconfigSet, pwconfigShow } from './ops.ts';

const CONFIG = `import { defineConfig } from '@playwright/test';

// Our runs.
export default defineConfig({
  testDir: './tests', // where the tests live
  workers: 2,
  retries: process.env.CI ? 2 : 0,
  use: {
    headless: true,
    baseURL: 'http://localhost:3000',
  },
});
`;

test("Playwright's config in the master block: plain values as fields, written in place; code stays text", (t) => {
  const dir = tempDir(t, 'pb-pwc-');
  const f = join(dir, 'playwright.config.ts');
  writeFileSync(f, CONFIG);
  const run = (op: { run: (i: never, c: never) => unknown }, i: unknown) =>
    op.run(i as never, { cwd: dir } as never);
  assert.equal(pwconfigShow.name, 'pwconfig.show');
  assert.equal(pwconfigSet.name, 'pwconfig.set');
  const shown = run(pwconfigShow, {}) as {
    values: { path: string; value?: unknown; code?: string; simple: boolean }[];
  };
  assert.deepEqual(
    shown.values.map((v) => [v.path, v.simple ? v.value : v.code]),
    [
      ['testDir', './tests'],
      ['workers', 2],
      ['retries', 'process.env.CI ? 2 : 0'],
      ['use.headless', true],
      ['use.baseURL', 'http://localhost:3000'],
    ],
  );
  run(pwconfigSet, { path: 'workers', value: 4 });
  run(pwconfigSet, { path: 'use.headless', value: false });
  run(pwconfigSet, { path: 'use.baseURL', value: 'http://localhost:4000' });
  assert.equal(
    readFileSync(f, 'utf8'),
    CONFIG.replace('workers: 2', 'workers: 4')
      .replace('headless: true', 'headless: false')
      .replace("'http://localhost:3000'", "'http://localhost:4000'"),
  );
  run(pwconfigSet, { path: 'fullyParallel', value: true });
  run(pwconfigSet, { path: 'use.locale', value: 'en-GB' });
  const text = readFileSync(f, 'utf8');
  assert.match(
    text,
    /baseURL: 'http:\/\/localhost:4000',\n {4}locale: "en-GB",\n {2}\},\n {2}fullyParallel: true,\n\}\);/,
  );
  assert.match(text, /\/\/ where the tests live/);
  assert.throws(() => run(pwconfigSet, { path: 'retries', value: 1 }), /worked out in code/);
});
