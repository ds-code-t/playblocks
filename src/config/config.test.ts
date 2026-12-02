import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { buildConfig, deepMerge, defineConfig, mergeLayers, summarize } from './index.ts';

test('deep merge: objects merge, arrays replace', () => {
  const a = { use: { headless: true, trace: 'on' }, reporter: [['list']] };
  const r = deepMerge(a, { use: { headless: false }, reporter: [['dot']] });
  assert.deepEqual(r, { use: { headless: false, trace: 'on' }, reporter: [['dot']] });
  assert.equal(a.use.headless, true);
});

test('sources show where each value came from', () => {
  const { sources } = mergeLayers([
    { source: 'default', values: { timeout: 1, use: { headless: true, trace: 'on' } } },
    { source: 'env', values: { use: { channel: 'msedge' } } },
    { source: 'playwright.config.ts', values: { timeout: 2 } },
  ]);
  const by = Object.fromEntries(sources.map((s) => [s.key, s.source]));
  assert.deepEqual(by, {
    timeout: 'playwright.config.ts',
    'use.headless': 'default',
    'use.trace': 'default',
    'use.channel': 'env',
  });
});

test('defineConfig keeps the raw project values for re-merging', () => {
  const merged = defineConfig({ timeout: 5 }) as Record<string, unknown>;
  assert.equal(merged.timeout, 5);
  assert.equal(merged.fullyParallel, true);
  // An absolute root on this platform (`/x` on POSIX, `C:\x` on Windows); the default testDir `.` resolves to it.
  const root = resolve('/x');
  const summaryFile = join(root, 's.json');
  const built = buildConfig(merged, { rootDir: root, summaryFile });
  assert.equal(built.testDir, root);
  assert.equal(built.timeout, 5);
  assert.deepEqual((built.reporter as unknown[]).at(-1), ['json', { outputFile: summaryFile }]);
});

test('summary from a JSON report', () => {
  const s = summarize({
    stats: { expected: 2, unexpected: 1, flaky: 0, skipped: 0, duration: 10.4 },
    suites: [
      {
        specs: [
          {
            title: 't',
            file: 'a.spec.ts',
            line: 3,
            tests: [{ results: [{ status: 'failed', error: { message: 'boom\nmore' } }] }],
          },
        ],
      },
    ],
  });
  assert.deepEqual(s, {
    passed: 2,
    failed: 1,
    flaky: 0,
    skipped: 0,
    ms: 10,
    failures: ['a.spec.ts:3 t: boom'],
  });
});
