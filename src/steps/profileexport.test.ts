// Exporting a profile's resolved view as a standalone profile (the open gaps, 2026-12-17): every
// entry in force that is not PlayBlocks' own is copied, each with where it came from, and the new
// profile reads alone.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { main } from '../cli/index.ts';

const dir = mkdtempSync(join(tmpdir(), 'pb-pexport-'));
after(() => rmSync(dir, { recursive: true, force: true }));
mkdirSync(join(dir, 'profiles', 'Pega', 'Claims'), { recursive: true });
writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
writeFileSync(
  join(dir, 'profiles', 'Pega', 'types.selectors.yaml'),
  'categories:\n  Field: css=.pega-field\n',
);
writeFileSync(
  join(dir, 'profiles', 'Pega', 'profile.ts'),
  "import { profile } from 'playblocks';\n\nexport default profile({ verbs: { select: 'click it' } });\n",
);
writeFileSync(
  join(dir, 'profiles', 'Pega', 'Claims', 'grammar.json'),
  `${JSON.stringify({ words: [{ key: 'archived', kind: 'state', about: 'Moved to the archive.' }] })}\n`,
);
const run = async (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });

test('a profile exported as a standalone profile keeps every entry, each with where it came from', async () => {
  const r = await run('profile.export', 'Pega/Claims', '--to', 'Flat');
  assert.ok(r.ok, JSON.stringify(r));
  const types = readFileSync(join(dir, 'profiles', 'Flat', 'types.selectors.yaml'), 'utf8');
  assert.match(types, /field:[\s\S]*note: from profile Pega/i);
  const pf = readFileSync(join(dir, 'profiles', 'Flat', 'profile.ts'), 'utf8');
  assert.match(pf, /verbs: \{\n {4}\/\/ from profile Pega\n {4}select: 'click it',\n {2}\},/);
  assert.match(pf, /archived from profile Pega\/Claims/);
  const g = JSON.parse(readFileSync(join(dir, 'profiles', 'Flat', 'grammar.json'), 'utf8'));
  assert.deepEqual(
    g.words.map((w: { key: string }) => w.key),
    ['archived'],
  );
  // It reads alone: its own entries are its own.
  const e = await run('profile.effective', 'Flat');
  assert.ok(e.ok, JSON.stringify(e));
  const entries = (e.items![0] as { entries: { section: string; key: string; from: string }[] }).entries;
  assert.equal(entries.find((x) => x.section === 'verbs' && x.key === 'select')?.from, 'Flat');
  assert.equal(entries.find((x) => x.section === 'types' && x.key.toLowerCase() === 'field')?.from, 'Flat');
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
