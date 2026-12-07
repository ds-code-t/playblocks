// Profiles as folders (batch 5, item 10, G116): profiles/<Name>/ with its types and settings block,
// includes by reference or copy, its own definitions first, a clash between includes a hard failure
// until settled (profile.settle), and the profile in force through the `profile` setting.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { tempDir } from '../../scripts/testkit.ts';
import { catalogKeys, resetCatalog } from '../data/index.ts';
import { getCategory } from '../describe/index.ts';
import { profileIncludeOp, profileListOp, profileSettleOp, profileShowOp } from './ops.ts';
import { ensureProfile } from './profiles.ts';

test('profile.list, profile.show, profile.settle and profile.include; ensureProfile (G116)', async (t) => {
  assert.deepEqual(
    [profileListOp.name, profileShowOp.name, profileSettleOp.name, profileIncludeOp.name],
    ['profile.list', 'profile.show', 'profile.settle', 'profile.include'],
  );
  const cwd = tempDir(t, 'pb-profiles-');
  const ctx = { cwd } as never;
  t.after(() => {
    ensureProfile('', cwd);
    resetCatalog();
  });
  const put = (f: string, text: string) => {
    mkdirSync(join(cwd, f, '..'), { recursive: true });
    writeFileSync(join(cwd, f), text);
  };
  put(
    'profiles/Pega/types.selectors.yaml',
    'categories:\n  Field: css=.pega-field\n  Case card: css=.case\n',
  );
  put('profiles/Common/types.selectors.yaml', 'categories:\n  Field: css=.common-field\n');
  put('profiles/Claims/types.selectors.yaml', 'categories:\n  Claim row: css=tr.claim\n');
  put('profiles/Claims/profile.yaml', 'includes: [Pega, Common]\n');
  // The catalog leaves a profile's types to the profile (two folders may both have types.selectors.yaml).
  assert.ok(!catalogKeys(cwd).some((k) => k.file.startsWith('profiles/')));

  const list = (await profileListOp.run({} as never, ctx)) as { name: string; clashes: unknown[] }[];
  assert.deepEqual(
    list.map((p) => [p.name, p.clashes.length]),
    [
      ['Claims', 1],
      ['Common', 0],
      ['Pega', 0],
    ],
  );
  // A clash fails the profile in force, naming both definitions.
  assert.throws(
    () => ensureProfile('Claims', cwd),
    /"field" is defined by "Pega" \(profiles\/Pega\/types.selectors.yaml\) and "Common" \(profiles\/Common\/types.selectors.yaml\)/,
  );
  // Settled with a winner on the settings block.
  const settled = (await profileSettleOp.run({ name: 'Claims', type: 'Field', winner: 'Common' }, ctx)) as {
    clashes: unknown[];
  };
  assert.equal(settled.clashes.length, 0);
  assert.deepEqual(YAML.parse(readFileSync(join(cwd, 'profiles/Claims/profile.yaml'), 'utf8')).winners, {
    Field: 'Common',
  });
  const shown = (await profileShowOp.run({ name: 'Claims' }, ctx)) as {
    types: { type: string; from: string }[];
  };
  assert.deepEqual(
    shown.types.map((x) => `${x.type} < ${x.from}`),
    ['case card < Claims > Pega', 'claim row < Claims', 'field < Claims > Common'],
  );
  // In force: the profile's types answer, above the built-ins.
  assert.equal(ensureProfile('Claims', cwd), 'Claims');
  assert.equal(getCategory('Field')?.query, 'css=.common-field');
  assert.equal(getCategory('Field')?.pack, 'profile:Claims > Common');
  assert.equal(getCategory('Claim row')?.query, 'css=tr.claim');
  // None in force: back to the built-in.
  ensureProfile('', cwd);
  assert.equal(getCategory('Claim row'), undefined);
  assert.notEqual(getCategory('Field')?.query, 'css=.common-field');

  // Include a shipped pack by reference, pinned; or a folder as a copy, stamped.
  await profileIncludeOp.run({ name: 'Claims', from: 'pack:pega', version: '0.0.1' }, ctx);
  const s = YAML.parse(readFileSync(join(cwd, 'profiles/Claims/profile.yaml'), 'utf8'));
  assert.deepEqual(s.includes, ['Pega', 'Common', { pack: 'pega', version: '0.0.1' }]);
  // The pack's Field now clashes with Common's and Pega's, but the winner line still settles it.
  assert.equal(
    ((await profileShowOp.run({ name: 'Claims' }, ctx)) as { clashes: unknown[] }).clashes.length,
    0,
  );
  const notes = ((await profileShowOp.run({ name: 'Claims' }, ctx)) as { notes: string[] }).notes;
  assert.match(notes[0], /pins the pack "pega" to 0.0.1/);
  const c = (await profileIncludeOp.run({ name: 'Mine', from: 'Pega', copy: true }, ctx)) as {
    file: string;
    copied: number;
  };
  assert.equal(c.copied, 2);
  const copied = YAML.parse(readFileSync(join(cwd, c.file), 'utf8')).categories;
  assert.equal(copied.field.copied.from, 'Pega');
});

test('profile.map: the catalog mapped onto an app, overrides with evidence, proposed types, rerun (G118)', async (t) => {
  const { profileMapOp } = await import('./ops.ts');
  assert.equal(profileMapOp.name, 'profile.map');
  const cwd = tempDir(t, 'pb-map-');
  const ctx = { cwd } as never;
  t.after(() => {
    ensureProfile('', cwd);
    resetCatalog();
  });
  const shot = (html: string) =>
    JSON.stringify({ v: 1, kind: 'browser', viewport: { width: 800, height: 600 }, html });
  writeFileSync(
    join(cwd, 'a.json'),
    shot(
      '<button data-pb-box="0,0,50,20">Save</button><div role="button" class="act" data-pb-box="0,30,50,20">Go</div>' +
        '<div class="ledgerLine" data-pb-box="0,60,90,10">one two</div><div class="ledgerLine" data-pb-box="0,80,90,10">three four</div><div class="ledgerLine" data-pb-box="0,100,90,10">five six</div>',
    ),
  );
  mkdirSync(join(cwd, 'profiles', 'Books'), { recursive: true });
  writeFileSync(
    join(cwd, 'profiles', 'Books', 'types.selectors.yaml'),
    'categories:\n  Button: css=button\n',
  );
  const r = (await profileMapOp.run({ app: 'Books', files: ['a.json'] }, ctx)) as {
    file: string;
    overridden: string[];
    proposed: string[];
  };
  assert.equal(r.file, 'profiles/Books/catalog-map.yaml');
  // The profile's Button finds 1 of the 2 the built-in finds.
  assert.deepEqual(r.overridden, ['button: 1 found, built-in 2, both 1']);
  assert.match(
    r.proposed[0],
    /^Ledger line \(on Badge\|Text\): css=\.ledgerLine, 3 on 1 screens$|^Ledger line/,
  );
  const saved = YAML.parse(readFileSync(join(cwd, r.file), 'utf8'));
  assert.deepEqual(saved.snapshots, ['a.json']);
  // The upgrade check reruns it on the same snapshots and lists what changed.
  writeFileSync(join(cwd, 'profiles', 'Books', 'types.selectors.yaml'), 'categories:\n  Button: css=.act\n');
  const again = (await profileMapOp.run({ app: 'Books', again: true }, ctx)) as { changes: string[] };
  assert.deepEqual(again.changes, []);
  writeFileSync(
    join(cwd, 'profiles', 'Books', 'types.selectors.yaml'),
    'categories:\n  Button: css=button, .act\n',
  );
  const third = (await profileMapOp.run({ app: 'Books', again: true }, ctx)) as { changes: string[] };
  assert.deepEqual(third.changes, ['button: overridden, 1 elements -> overridden, 2 elements']);
});

test('trust in attributes on the profile block: migrated from structure.yaml, kept where the person put it (G119)', async (t) => {
  const { migrateStructureFiles, profileTrust, writeLearned, trustedKeys } = await import('./profiles.ts');
  const cwd = tempDir(t, 'pb-trust-');
  t.after(() => ensureProfile('', cwd));
  mkdirSync(join(cwd, 'apps', 'Shop', 'profile'), { recursive: true });
  writeFileSync(
    join(cwd, 'apps', 'Shop', 'profile', 'structure.yaml'),
    YAML.stringify({
      environments: ['dev'],
      attributes: [
        { key: 'data-testid', verdict: 'strong', why: 'unique' },
        { key: 'id', verdict: 'unsafe', why: 'generated' },
      ],
      groups: [],
      sections: [],
    }),
  );
  assert.deepEqual(migrateStructureFiles(cwd), [
    'apps/Shop/profile/structure.yaml -> profiles/Shop/profile.yaml',
  ]);
  assert.deepEqual(profileTrust(cwd, 'Shop'), { trust: ['data-testid'], distrust: ['id'] });
  const block = YAML.parse(readFileSync(join(cwd, 'profiles', 'Shop', 'profile.yaml'), 'utf8'));
  assert.deepEqual(block.learned.environments, ['dev']);
  // The person moves id to trust; learning again leaves it there.
  writeFileSync(
    join(cwd, 'profiles', 'Shop', 'profile.yaml'),
    YAML.stringify({ ...block, attributes: { trust: ['data-testid', 'id'], distrust: [] } }),
  );
  writeLearned(cwd, 'Shop', {
    ...block.learned,
    attributes: [
      { key: 'id', verdict: 'unsafe', why: 'x' },
      { key: 'data-qa', verdict: 'weak', why: 'y' },
    ],
  });
  assert.deepEqual(profileTrust(cwd, 'Shop'), { trust: ['data-testid', 'id'], distrust: ['data-qa'] });
  // In force: re-finding's keys follow it.
  ensureProfile('Shop', cwd);
  assert.deepEqual(trustedKeys(['data-qa', 'name']), ['data-testid', 'id', 'name']);
});
