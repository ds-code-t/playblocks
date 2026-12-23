import assert from 'node:assert/strict';
import { utimesSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { buildConfig, deepMerge, defineConfig, mergeLayers, showConfig, summarize } from './index.ts';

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

test("a tool shows a project's config as it is now, whatever package.json says a file is", async (t) => {
  for (const pkg of ['{ "type": "module" }', '{ "type": "commonjs" }', '{}']) {
    const dir = tempDir(t, 'pb-config-');
    writeFileSync(join(dir, 'package.json'), pkg);
    const file = join(dir, 'playwright.config.ts');
    for (const workers of [3, 4]) {
      writeFileSync(
        file,
        `import { join } from 'node:path';\nexport default { workers: ${workers}, testDir: join('a', 'b') };\n`,
      );
      utimesSync(file, new Date(), new Date(Date.now() + workers * 1000));
      const shown = await showConfig(dir);
      assert.equal(shown.find((x) => x.key === 'workers')?.value, workers, pkg);
    }
  }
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

test("the reporters a project names run beside PlayBlocks' own", () => {
  const root = resolve('/x');
  const names = (project: Record<string, unknown>, built = false) => {
    const { reporter } = (built ? buildConfig(project, { rootDir: root }) : defineConfig(project)) as {
      reporter: [string, Record<string, unknown>?][];
    };
    return reporter.map(([id, o]) => [id.replace(/^.*[\\/]([a-z]+)\.[jt]s$/, '$1'), ...(o ? [o] : [])]);
  };
  const ours = [['reporter'], ['list'], ['reportportal']];
  assert.deepEqual(names({}), ours);
  assert.deepEqual(names({ reporter: [['list']] }), ours);
  assert.deepEqual(names({ reporter: 'dot' }), [['reporter'], ['dot'], ['reportportal']]);
  // Named by the project itself: with its options, and once.
  const named = { reporter: [['html'], ['playblocks/reporter', { quiet: true }]] };
  assert.deepEqual(names(named), [['playblocks/reporter', { quiet: true }], ['html'], ['reportportal']]);
  // Files are of the project's folder, wherever the run's own config stands.
  const files = { reporter: [['./own.ts'], ['junit', { outputFile: 'out/j.xml', suite: 'a/b' }]] };
  assert.deepEqual(names(files, true), [
    ['reporter', { rootDir: root }],
    ['own'],
    ['junit', { outputFile: join(root, 'out', 'j.xml'), suite: 'a/b' }],
    ['reportportal'],
  ]);
});

test("what Playwright reads from the config's folder is read from the project's, where its own config lies", () => {
  const root = resolve('/shop');
  const at = (...p: string[]) => join(root, ...p);
  const given = {
    testDir: 'e2e',
    snapshotDir: 'shots',
    snapshotPathTemplate: 'pictures/{arg}{ext}',
    tsconfig: 'e2e/tsconfig.json',
    globalSetup: './setup.ts',
    expect: { toHaveScreenshot: { stylePath: ['a.css', at('b.css')], pathTemplate: '{testDir}/{arg}' } },
    projects: [{ name: 'p', testDir: 'more', outputDir: 'out', snapshotDir: resolve('/elsewhere') }],
    webServer: [{ command: 'node serve.mjs' }, { command: 'node api.mjs', cwd: 'api' }],
  };
  const before = structuredClone(given);
  const built = buildConfig(given, { rootDir: root });
  assert.deepEqual(
    [built.testDir, built.snapshotDir, built.snapshotPathTemplate, built.tsconfig],
    [at('e2e'), at('shots'), at('pictures', '{arg}{ext}'), at('e2e', 'tsconfig.json')],
  );
  assert.ok((built.globalSetup as string[]).includes(at('setup.ts')));
  assert.deepEqual(built.expect, {
    toHaveScreenshot: { stylePath: [at('a.css'), at('b.css')], pathTemplate: '{testDir}/{arg}' },
  });
  assert.deepEqual(built.projects, [
    { name: 'p', testDir: at('more'), outputDir: at('out'), snapshotDir: resolve('/elsewhere') },
  ]);
  assert.deepEqual(built.webServer, [
    { command: 'node serve.mjs', cwd: root },
    { command: 'node api.mjs', cwd: at('api') },
  ]);
  assert.deepEqual(given, before, "the project's own config stays as it is");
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
