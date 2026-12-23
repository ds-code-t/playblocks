// Exporting a profile's resolved view as a standalone profile: every entry in force that is not
// PlayBlocks' own is copied, each with where it came from, and the new profile reads alone.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { defineIn } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { readDefinitionFile } from '../data/index.ts';
import { codeText } from '../registry/index.ts';

const dir = mkdtempSync(join(tmpdir(), 'pb-pexport-'));
after(() => rmSync(dir, { recursive: true, force: true }));
writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
defineIn(dir, 'verb way', 'select', { way: 'click it' }, 'Pega');
defineIn(dir, 'shortcut', 'Paste', 'off', 'Pega');
defineIn(dir, 'element type', 'Field', { query: 'css=.pega-field' }, 'Pega');
// A variant is read by its parent, and a type of PlayBlocks' with another tolerance by PlayBlocks' code.
defineIn(dir, 'value type', 'case-id', { writings: ['C-\\d+'], reads: { 'C-1': 'C-1' } }, 'Pega');
defineIn(dir, 'value type', 'big-case-id', { of: 'case-id', writings: ['C-\\d{4}'] }, 'Pega/Claims');
defineIn(dir, 'value type', 'money', { above: true, tolerance: 2 }, 'Pega');
// A word that carries a tag the profile above it defines, and one that says what it means in code.
defineIn(dir, 'tag', 'filed', { about: 'What the archive holds.' }, 'Pega');
const about = 'Moved to the archive.';
defineIn(dir, 'state', 'archived', { about, tags: ['filed'] }, 'Pega/Claims');
const code = defineIn(
  dir,
  'adverb',
  'blindly',
  { appliesTo: { comparison: '' }, meaning: { compare: codeText('(have, want) => bare(have) === want') } },
  'Pega/Claims',
);
writeFileSync(
  code,
  readFileSync(code, 'utf8').replace(
    "from 'playblocks';\n",
    "from 'playblocks';\nimport { bare } from '../../../../bare.ts';\n",
  ),
);
const run = async (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });

test('a profile exported as a standalone profile keeps every entry, each with where it came from', async () => {
  const r = await run('profile.export', 'Pega/Claims', '--to', 'Flat');
  assert.ok(r.ok, JSON.stringify(r));
  const flat = (f: string) => readDefinitionFile(join(dir, 'profiles', 'Flat', f))!;
  assert.equal(flat('element-types/field.ts').parts.query, 'css=.pega-field');
  assert.equal((flat('element-types/field.ts').parts.copied as { from: string }).from, 'Pega');
  assert.equal(flat('value-types/big-case-id.ts').parts.of, 'case-id');
  const { copied: _c, ...money } = flat('value-types/money.ts').parts;
  assert.deepEqual(money, { above: 'PlayBlocks', tolerance: 2 });
  assert.equal(flat('verb-ways/select.ts').parts.way, 'click it');
  assert.equal((flat('verb-ways/select.ts').parts.copied as { from: string }).from, 'Pega');
  assert.equal((flat('states/archived.ts').parts.copied as { from: string }).from, 'Pega/Claims');
  assert.equal(flat('shortcuts/paste.ts').off, true);
  assert.ok(existsSync(join(dir, 'profiles', 'Flat', 'tags', 'filed.ts')));
  // Code goes with what it needs, named from its new place.
  assert.match(
    readFileSync(join(dir, 'profiles', 'Flat', 'adverbs', 'blindly.ts'), 'utf8'),
    /import \{ bare \} from '\.\.\/\.\.\/\.\.\/bare\.ts';[\s\S]*compare: \(have, want\) => bare\(have\) === want,/,
  );
  // It reads alone: its own entries are its own.
  const e = await run('profile.effective', 'Flat');
  assert.ok(e.ok, JSON.stringify(e));
  const entries = (e.items![0] as { entries: { kind: string; key: string; from: string }[] }).entries;
  assert.equal(entries.find((x) => x.kind === 'verb way' && x.key === 'select')?.from, 'Flat');
  assert.equal(entries.find((x) => x.kind === 'type' && x.key.toLowerCase() === 'field')?.from, 'Flat');
  // A second export to the same name is refused.
  assert.equal((await run('profile.export', 'Pega', '--to', 'Flat')).ok, false);
});

test("a block's resolved view exports its settings too, each with where it came from", async () => {
  const r = await run(
    'profile.export',
    'Pega',
    '--to',
    'Checkout view',
    '--settings',
    JSON.stringify({ waitTime: 9000, visual: { bigChange: 0.2 } }),
    '--origin',
    JSON.stringify({ waitTime: 'Checkout', visual: 'master' }),
  );
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal((r.items![0] as { settings: number }).settings, 2);
  const pf = readFileSync(join(dir, 'profiles', 'Checkout view', 'profile.ts'), 'utf8');
  assert.match(pf, /\/\/ from Checkout\n {2}waitTime: 9000,/);
  assert.match(pf, /\/\/ from master\n {2}visual: \{/);
  // Settings that are not PlayBlocks' are refused before anything is written.
  const bad = await run('profile.export', 'Pega', '--to', 'Bad', '--settings', '{"nope":1}');
  assert.equal(bad.ok, false);
});
