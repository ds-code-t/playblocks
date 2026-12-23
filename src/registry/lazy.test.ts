// Importing PlayBlocks stays light: every Playwright start loads it through the
// project's config, so the HTML parser and the YAML library load only when a step needs them.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { defaultOf, importFile, later, lazyModule, requireFile } from './lazy.ts';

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

test('a file of the project gives its default export, however the project is compiled, else all it exports', async (t) => {
  const dir = tempDir(t, 'pb-lazy-');
  const at = (name: string, text: string) => {
    writeFileSync(join(dir, name), text);
    return join(dir, name);
  };
  const compiled =
    "Object.defineProperty(exports, '__esModule', { value: true });\nexports.default = { a: 1 };\nexports.b = 2;\n";
  assert.deepEqual(await importFile(at('module.mjs', 'export default { a: 1 };\nexport const b = 2;\n')), {
    a: 1,
  });
  assert.deepEqual(await importFile(at('compiled.cjs', compiled)), { a: 1 });
  assert.deepEqual(await importFile(at('script.cjs', 'module.exports = { a: 1 };\n')), { a: 1 });
  // A key called default in what a file gives is its own.
  assert.deepEqual(await importFile(at('key.mjs', 'export default { default: 1 };\n')), { default: 1 });
  const none = await importFile(at('none.mjs', 'export const b = 2;\n'));
  assert.equal((none as { b: number }).b, 2);
  // As `require` gives them, and what is no module at all.
  assert.deepEqual(defaultOf({ __esModule: true, default: { a: 1 } }), { a: 1 });
  for (const x of [{ a: 1 }, undefined, null, 'text']) assert.equal(defaultOf(x), x);
});

test('a file of the project written again is run again where its stamp says so', async (t) => {
  const file = join(tempDir(t, 'pb-lazy-'), 'again.mjs');
  writeFileSync(file, 'export default 1;\n');
  assert.equal(await importFile(file, 1), 1);
  writeFileSync(file, 'export default 2;\n');
  assert.equal(await importFile(file, 1), 1);
  assert.equal(await importFile(file, 2), 2);
  // What fails in one names the file, and no stamp.
  const says = join(dirname(file), 'says.mjs');
  writeFileSync(says, 'export default new Error().stack;\n');
  assert.match(String(await importFile(says, 1)), /says\.mjs:1:/);
});

test('a tool reads a file of the project as a run does, whatever package.json says a file is', async (t) => {
  for (const type of ['"module"', '"commonjs"', undefined]) {
    const dir = tempDir(t, 'pb-lazy-');
    const at = (name: string, text: string) => {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
      return join(dir, name);
    };
    at('package.json', type ? `{ "type": ${type} }` : '{}');
    // An import may leave out the ending, of a file and of a folder's index.
    at('help/word.ts', "export const word: string = 'helped';\n");
    at('help/more/index.ts', "export { again } from './again';\n");
    at('help/more/again.ts', "export const again = 'helped';\n");
    const text = "import { word } from './help/word';\nimport { again } from './help/more';\n";
    const file = (name: string) => at(name, `${text}\nexport default { name: word + again };\n`);
    assert.deepEqual(await importFile(file('imported.ts')), { name: 'helpedhelped' }, type);
    assert.deepEqual(requireFile(file('required.ts')), { name: 'helpedhelped' }, type);
    assert.deepEqual(requireFile(at('named.ts', 'export const b = 2;\n')), { b: 2 });
    if (type !== '"module"')
      assert.deepEqual(
        requireFile(at('script.js', "// import x from 'y' is no line of it\nmodule.exports = { a: 1 };\n")),
        { a: 1 },
      );
    assert.throws(() => requireFile(at('lost.ts', "import './nowhere';\n")), /nowhere/);
  }
});
