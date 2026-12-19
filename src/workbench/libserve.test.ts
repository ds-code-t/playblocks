import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { pageModule, rewriteImports, TEMPLATE_DIR } from './libserve.ts';

test('imports point at the served names', () => {
  assert.equal(
    rewriteImports(`import { PbError } from '../registry/index.ts';\nexport { a } from './expr.ts';`),
    `import { PbError } from './__registry.js';\nexport { a } from './expr.js';`,
  );
  assert.equal(rewriteImports(`import x from 'node:fs'`), `import x from 'node:fs'`);
});

test('the served reference reader runs as plain ES modules (the same code, no copy)', async (t) => {
  const dir = tempDir(t, 'pb-refserve-');
  // The reader and every file of its module it imports, each served by name.
  const names = ['reference'];
  for (const n of names) {
    const code = await pageModule(n);
    assert.ok(code, n);
    assert.doesNotMatch(code, /from '\.\.\//, `${n} imports nothing outside the served folder`);
    for (const m of code.matchAll(/from '\.\/([\w-]+)\.js'/g)) if (!names.includes(m[1])) names.push(m[1]);
    writeFileSync(join(dir, `${n}.mjs`), code.replace(/\.js'/g, ".mjs'"));
  }
  assert.ok(names.includes('__registry'), 'the registry is the stand-in');
  for (const n of names.filter((x) => !x.startsWith('__')))
    assert.ok(readdirSync(TEMPLATE_DIR).includes(`${n}.ts`), `${n} is a file of the template module`);
  const ref = await import(pathToFileURL(join(dir, 'reference.mjs')).href);
  const parts = ref.parse('{{users.alice.name}}');
  assert.equal(ref.write(parts), '{{users.alice.name}}');
  assert.equal(await pageModule('template.test'), undefined);
  assert.equal(await pageModule('../x'), undefined);
});
