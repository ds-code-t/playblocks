// Importing PlayBlocks stays light: every Playwright start loads it through the
// project's config, so the HTML parser and the YAML library load only when a step needs them.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawnSync } from 'node:child_process';
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { defaultOf, importFile, later, lazyModule, requireFile, writtenSince } from './lazy.ts';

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

/** A file written later than any before it, however fast they are written. */
let clock = 1_700_000_000;
function written(dir: string, name: string, text: string): string {
  const file = join(dir, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  clock += 10;
  utimesSync(file, clock, clock);
  return file;
}
const KINDS = ['{ "type": "module" }', '{ "type": "commonjs" }', '{}'];

test('a tool runs a file anew once it, or one it imports, was written again, and not before', async (t) => {
  for (const pkg of KINDS)
    for (const [how, read] of [
      ['at once', async (file: string) => requireFile(file)],
      ['imported', (file: string) => importFile(file, { anew: true })],
    ] as const) {
      const said = `${how}, ${pkg}`;
      const dir = tempDir(t, 'pb-lazy-');
      const at = (name: string, text: string) => written(dir, name, text);
      at('package.json', pkg);
      at('deep.ts', 'export const deep = 1;\n');
      at('helper.ts', "export { deep } from './deep';\n");
      at('script.cjs', 'module.exports = { c: 1 };\n');
      const file = at(
        'main.ts',
        "import { deep } from './helper';\nimport script from './script.cjs';\nexport default { at: 1, deep, c: script.c };\n",
      );
      const first = await read(file);
      assert.deepEqual(first, { at: 1, deep: 1, c: 1 }, said);
      assert.equal(await read(file), first, `${said}: nothing was written`);
      let stamp = writtenSince(file);
      const now = async (is: unknown, what: string) => {
        assert.notEqual(writtenSince(file), stamp, `${said}: ${what}`);
        assert.deepEqual(await read(file), is, `${said}: ${what}`);
        stamp = writtenSince(file);
      };
      at('deep.ts', 'export const deep = 2;\n');
      await now({ at: 1, deep: 2, c: 1 }, 'what its import imports');
      at('script.cjs', 'module.exports = { c: 2 };\n');
      await now({ at: 1, deep: 2, c: 2 }, 'a script');
      at('main.ts', "import { late } from './late';\nexport default late;\n");
      await assert.rejects(async () => read(file), /late/, said);
      // What it lacked is there now, and it was not written itself.
      at('late.ts', 'export const late = 3;\n');
      assert.equal(await read(file), 3, said);
      at('main.ts', 'export default = 4;\n');
      await assert.rejects(async () => read(file), said);
      at('main.ts', 'export default 4;\n');
      assert.equal(await read(file), 4, said);
    }
  // One that says something as it runs (a flow) is run once, whoever asks.
  const dir = tempDir(t, 'pb-lazy-');
  const once = written(dir, 'once.mjs', 'export default {};\n');
  const first = await importFile(once);
  written(dir, 'once.mjs', 'export default [];\n');
  assert.equal(await importFile(once), first);
  // What fails in a file names it.
  assert.match(
    String(await importFile(written(dir, 'says.mjs', 'export default new Error().stack;\n'))),
    /says\.mjs:1:/,
  );
});

/** Files as a run reads them, each with what it gives: in every project, or in one that is no module alone. `~` is the folder above. */
const READS: [name: string, text: string, gives: unknown, script?: true][] = [
  ['ending.ts', "import { word } from '~/help/word';\nexport default word;\n", 'helped'],
  ['index.ts', "import { again } from '~/help/more';\nexport default again;\n", 'helped'],
  ['compiled.ts', "import { word } from '~/help/word.js';\nexport default word;\n", 'helped'],
  ['alias.ts', "import { word } from '@help/word';\nexport default word;\n", 'helped'],
  ['longest.ts', "import { word } from '@help/special/word';\nexport default word;\n", 'special'],
  ['whole.ts', "import { word } from 'the-word';\nexport default word;\n", 'helped'],
  ['base.ts', "import { word } from 'help/word';\nexport default word;\n", 'helped'],
  ['enum.ts', 'enum Pace {\n  Slow = 1,\n  Fast,\n}\nexport default { pace: Pace.Fast };\n', { pace: 2 }],
  [
    'property.ts',
    'class Pay {\n  constructor(readonly due: number) {}\n}\nexport default new Pay(3).due;\n',
    3,
  ],
  // Taken in, and used as a type alone.
  [
    'types.ts',
    "import { Shape, Two as T, word } from '~/help/word';\nimport { None } from '~/help/nowhere';\nexport default { shape: { a: word } as Shape, two: 2 as T, none: 0 as unknown as None };\n",
    { shape: { a: 'helped' }, two: 2, none: 0 },
  ],
  [
    'own.ts',
    "import { basename } from 'node:path';\nconst __dirname = basename(import.meta.dirname);\nexport default __dirname;\n",
    'data',
  ],
  // What a script is given, in one that is written as a module.
  [
    'given.ts',
    "import { word } from '~/help/word';\nexport default [word, require('node:path').basename(__dirname), typeof __filename];\n",
    ['helped', 'data', 'string'],
    true,
  ],
  ['gives.js', "import { word } from '~/help/word';\nmodule.exports = { word };\n", { word: 'helped' }, true],
  ['json.ts', "import rates from '~/help/rates.json';\nexport default rates;\n", { us: 5 }, true],
  // A script is one, though a line of it looks like a module's.
  ['exports.js', "exports.us = '5';\n", { us: '5' }, true],
  [
    'looks.js',
    "function exportsAll() {\n  module.exports = { a: 1 };\n}\n/*\nexport of the bank's list\nimport x from 'y'\n*/\nexportsAll();\n",
    { a: 1 },
    true,
  ],
  ['looksso.js', "/*\nexport of the bank's list\n*/\nexports.a = 1;\n", { a: 1 }, true],
  ['takenso.ts', "import { a } from './looksso.js';\nexport default a;\n", 1, true],
  ['taken.ts', "import { us } from './exports.js';\nexport default us;\n", '5', true],
];

test('a tool reads a file of the project as a run does, whatever package.json says a file is', async (t) => {
  for (const pkg of KINDS) {
    const dir = tempDir(t, 'pb-lazy-');
    const at = (name: string, text: string) => written(dir, name, text);
    at('package.json', pkg);
    // The aliases stand in what is extended, with comments and a last comma, as TypeScript takes them.
    at(
      'tsconfig.base.json',
      '{ "compilerOptions": { "baseUrl": ".", "paths": { "@help/*": ["./nowhere/*", "./help/*"], "@help/special/*": ["./special/*"], "the-word": ["./help/word.ts"] } } }',
    );
    at(
      'tsconfig.json',
      '// The project\'s own.\n{ "extends": "./tsconfig.base", /* "paths": {} */ "compilerOptions": { "strict": true, }, }\n',
    );
    at(
      'help/word.ts',
      "export const word: string = 'helped';\nexport interface Shape { a: string }\nexport type Two = 2;\n",
    );
    at('help/more/index.ts', "export { again } from './again';\n");
    at('help/more/again.ts', "export const again = 'helped';\n");
    at('help/rates.json', '{ "us": 5 }');
    at('special/word.ts', "export const word = 'special';\n");
    at('help/special/word.ts', "export const word = 'by the shorter one';\n");
    const reads = READS.filter(([, , , script]) => !script || !pkg.includes('"module"'));
    for (const [name, text] of reads) at(`data/${name}`, text.replaceAll('~', '..'));
    for (const [name, , gives] of reads) {
      const file = join(dir, 'data', name);
      assert.deepEqual(requireFile(file), gives, `${name}, at once, ${pkg}`);
      assert.deepEqual(await importFile(file), gives, `${name}, ${pkg}`);
    }
    assert.deepEqual(requireFile(at('named.ts', 'export const b = 2;\n')), { b: 2 });
    assert.throws(() => requireFile(at('lost.ts', "import './nowhere';\n")), /nowhere/);
  }
});
