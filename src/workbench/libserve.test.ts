import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { LEXICON_DIR, lexiconModule, rewriteImports } from './libserve.ts';

test('imports point at the served names', () => {
  assert.equal(
    rewriteImports(`import { PbError } from '../registry/index.ts';\nexport { a } from './forms.ts';`),
    `import { PbError } from './__registry.js';\nexport { a } from './forms.js';`,
  );
  assert.equal(rewriteImports(`import x from 'node:fs'`), `import x from 'node:fs'`);
});

test('the served lexicon runs as plain ES modules (the same code, no copy)', async (t) => {
  const dir = tempDir(t, 'pb-lexserve-');
  const names = readdirSync(LEXICON_DIR)
    .filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts'))
    .map((n) => n.replace(/\.ts$/, ''));
  for (const n of [...names, '__registry']) {
    const code = await lexiconModule(n);
    assert.ok(code, n);
    assert.doesNotMatch(code, /from '\.\.\//, `${n} imports nothing outside the served folder`);
    writeFileSync(join(dir, `${n}.mjs`), code.replace(/\.js'/g, ".mjs'"));
  }
  const lex = await import(pathToFileURL(join(dir, 'index.mjs')).href);
  const c = lex.parseCheck('the Row #3 containing "Done"');
  assert.equal(c.popped, 'filter');
  assert.equal(lex.writeClaim(c.claim, false), 'contains "Done"');
  assert.throws(() => lex.formFor('nonsense-word', 'filter'), /not a known word/);
  assert.equal(await lexiconModule('lexicon.test'), undefined);
  assert.equal(await lexiconModule('../x'), undefined);
});
