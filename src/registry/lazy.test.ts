// Importing PlayBlocks stays light: every Playwright start loads it through the
// project's config, so the HTML parser and the YAML library load only when a step needs them.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { later, lazyModule } from './lazy.ts';

test('importing playblocks loads neither linkedom nor yaml', () => {
  const index = pathToFileURL(join(import.meta.dirname, '..', 'index.ts')).href;
  const hook = `import { registerHooks } from 'node:module';
const seen = new Set();
registerHooks({ resolve(s, c, next) { const r = next(s, c); seen.add(r.url); return r; } });
process.on('exit', () => console.log(JSON.stringify([...seen].filter((u) => u.includes('/node_modules/')))));`;
  const r = spawnSync(
    process.execPath,
    [
      '--import',
      `data:text/javascript,${encodeURIComponent(hook)}`,
      '-e',
      `await import(${JSON.stringify(index)})`,
    ],
    { encoding: 'utf8', input: '' },
  );
  assert.equal(r.status, 0, r.stderr);
  const loaded: string[] = JSON.parse(r.stdout.trim().split('\n').at(-1) ?? '[]');
  assert.ok(loaded.length > 0, 'the hook saw the dependencies');
  for (const name of ['linkedom', 'yaml'])
    assert.ok(!loaded.some((u) => u.includes(`/node_modules/${name}/`)), `${name} was loaded on import`);
});

test('a lazy module loads on first use and gives its exports', () => {
  const yaml = lazyModule<typeof import('yaml')>('yaml');
  assert.deepEqual(yaml.parse('a: 1'), { a: 1 });
  assert.ok('stringify' in yaml);
});

test('what is loaded later is asked for from outside the test that asks, which goes on as it was', async () => {
  const inTest = new AsyncLocalStorage<string>();
  await inTest.run('a test', async () => {
    let asked: string | undefined = 'nobody';
    const yaml = await later(() => {
      asked = inTest.getStore();
      return import('yaml');
    });
    assert.equal(asked, undefined);
    assert.equal(inTest.getStore(), 'a test');
    assert.deepEqual(yaml.parse('a: 1'), { a: 1 });
  });
});
