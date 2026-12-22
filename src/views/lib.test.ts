import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { BROWSER_SAFE, browserFile, copyBrowserFiles, rewriteImports } from './lib.ts';

test('imports point at the served names', () => {
  const text = (ext: string) =>
    `import { b } from './tagged.${ext}';\nexport { a } from '${'../records'}/moments.${ext}';`;
  assert.equal(rewriteImports(text('ts')), text('js'));
  assert.equal(rewriteImports(`import x from 'node:fs'`), `import x from 'node:fs'`);
});

test('the served files run as plain ES modules, and import served files alone', async (t) => {
  const dir = tempDir(t, 'pb-lib-');
  await copyBrowserFiles(dir);
  const all = readdirSync(dir, { recursive: true })
    .map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => /\.js$/.test(f));
  for (const [module, files] of Object.entries(BROWSER_SAFE))
    for (const f of files) assert.ok(all.includes(`${module}/${f}.js`), `${module}/${f}`);
  for (const f of all.filter((x) => !x.includes('/vendor/'))) {
    const code = readFileSync(join(dir, f), 'utf8');
    for (const m of code.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      const to = posix.join(posix.dirname(f), m[1]);
      assert.ok(m[1].startsWith('.') && existsSync(join(dir, to)), `${f} imports ${m[1]}`);
    }
  }
  const load = (f: string) => import(pathToFileURL(join(dir, f)).href);
  const ref = await load('template/reference.js');
  assert.equal(ref.write(ref.parse('{{users.alice.name}}')), '{{users.alice.name}}');
  const slot = await load('backbone/slottext.js');
  assert.deepEqual(slot.slotText(slot.writeSlot('x', ['Button', 'Link'])), {
    kinds: ['Button', 'Link'],
    rest: '{{x}}',
  });
  const { momentAt, momentsOf } = await load('records/moments.js');
  const m = momentsOf([{ id: 1, t: 0, k: 'test', msg: 'x', ms: 10 }]);
  assert.deepEqual(momentAt(m, 5), { t: 5, marks: [] });
});

test('nothing but the listed files is served', async () => {
  assert.equal(await browserFile('template/template.js'), undefined);
  assert.equal(await browserFile('template/reference.ts'), undefined);
  assert.equal(await browserFile('constructor/name.js'), undefined);
  assert.equal(await browserFile('views/../lib.ts'), undefined);
  assert.match((await browserFile('views/vendor/lit.js'))!.text, /pbLit/);
});
