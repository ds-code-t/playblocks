// Profiles as folders: profiles/<Name>/ with its types and settings block,
// includes by reference or copy, its own definitions first, a clash between includes a hard failure
// until settled (profile.settle), and the profile in force through the `profile` setting.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import YAML from 'yaml';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { readBlockFile, readDefinitionFile, writeBlockFile } from '../data/index.ts';
import { catalogKeys, resetCatalog, withScope } from '../data/index.ts';
import { profile, rowsInForce, settingsWithSources } from '../settings/index.ts';
import { getCategory } from '../element-types/index.ts';
import { profileIncludeOp, profileListOp, profileLocaleOp, profileSettleOp, profileShowOp } from './ops.ts';
import { ensureProfile, type LearnedLike } from './profiles.ts';

/** A block file's header (profile.ts, catalog-map.ts). */
const header = (file: string, fn: string) => readBlockFile(file, fn)?.header as Record<string, never>;

test('profile.list, profile.show, profile.settle and profile.include; ensureProfile', async (t) => {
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
  // A folder is a profile when it holds a settings block: this one is only a folder.
  put('profiles/notes/types.selectors.yaml', 'categories:\n  Note: css=.note\n');
  for (const n of ['Pega', 'Common']) put(`profiles/${n}/profile.ts`, 'export default profile({});\n');
  put('profiles/Claims/profile.ts', "export default profile({ includes: ['Pega', 'Common'] });\n");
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
  assert.deepEqual(header(join(cwd, 'profiles/Claims/profile.ts'), 'profile').winners, {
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
  await profileIncludeOp.run({ name: 'Claims', from: 'builtin:pega', version: '0.0.1' }, ctx);
  const s = header(join(cwd, 'profiles/Claims/profile.ts'), 'profile');
  assert.deepEqual(s.includes, ['Pega', 'Common', { pack: 'pega', version: '0.0.1' }]);
  // The pack's Field now clashes with Common's and Pega's, but the winner line still settles it.
  assert.equal(
    ((await profileShowOp.run({ name: 'Claims' }, ctx)) as { clashes: unknown[] }).clashes.length,
    0,
  );
  const notes = ((await profileShowOp.run({ name: 'Claims' }, ctx)) as { notes: string[] }).notes;
  assert.match(notes[0], /pins the built-in profile "pega" to 0.0.1/);
  // The locale: none to start; set, it is written first among the includes; none takes it out.
  assert.equal(((await profileLocaleOp.run({}, ctx)) as { locale: string }).locale, 'none');
  await profileLocaleOp.run({ name: 'Claims', locale: 'uk' }, ctx);
  assert.deepEqual(header(join(cwd, 'profiles/Claims/profile.ts'), 'profile').includes, [
    'builtin:uk',
    'Pega',
    'Common',
    { pack: 'pega', version: '0.0.1' },
  ]);
  await profileLocaleOp.run({ name: 'Claims', locale: 'au' }, ctx);
  assert.equal(((await profileLocaleOp.run({ name: 'Claims' }, ctx)) as { locale: string }).locale, 'au');
  await profileLocaleOp.run({ name: 'Claims', locale: 'none' }, ctx);
  assert.deepEqual(header(join(cwd, 'profiles/Claims/profile.ts'), 'profile').includes, s.includes);
  await assert.rejects(
    async () => profileLocaleOp.run({ name: 'Claims', locale: 'mars' }, ctx),
    /no locale "mars"/,
  );
  const c = (await profileIncludeOp.run({ name: 'Mine', from: 'Pega', copy: true }, ctx)) as {
    file: string;
    copied: number;
  };
  assert.equal(c.copied, 2);
  const copied = YAML.parse(readFileSync(join(cwd, c.file), 'utf8')).categories;
  assert.equal(copied.field.copied.from, 'Pega');
});

test('profile.map: the catalog mapped onto an app, overrides with evidence, proposed types, rerun', async (t) => {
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
  writeFileSync(join(cwd, 'profiles', 'Books', 'profile.ts'), 'export default profile({});\n');
  writeFileSync(
    join(cwd, 'profiles', 'Books', 'types.selectors.yaml'),
    'categories:\n  Button: css=button\n',
  );
  const r = (await profileMapOp.run({ app: 'Books', files: ['a.json'] }, ctx)) as {
    file: string;
    overridden: string[];
    proposed: string[];
  };
  assert.equal(r.file, 'profiles/Books/catalog-map.ts');
  // The profile's Button finds 1 of the 2 the built-in finds.
  assert.deepEqual(r.overridden, ['button: 1 found, built-in 2, both 1']);
  assert.match(
    r.proposed[0],
    /^Ledger line \(on Badge\|Text\): css=\.ledgerLine, 3 on 1 screens$|^Ledger line/,
  );
  const saved = header(join(cwd, r.file), 'catalogMap');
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

test('trust in attributes on the profile block: learned, kept where the person put it', async (t) => {
  const { profileTrust, writeLearned, trustedKeys } = await import('./profiles.ts');
  const cwd = tempDir(t, 'pb-trust-');
  t.after(() => ensureProfile('', cwd));
  writeLearned(cwd, 'Shop', {
    environments: ['dev'],
    attributes: [
      { key: 'data-testid', verdict: 'strong', why: 'unique' },
      { key: 'id', verdict: 'unsafe', why: 'generated' },
    ],
    groups: [],
    sections: [],
  });
  assert.deepEqual(profileTrust(cwd, 'Shop'), { trust: ['data-testid'], distrust: ['id'] });
  const block = readBlockFile(join(cwd, 'profiles', 'Shop', 'profile.ts'), 'profile')?.header as {
    learned: Record<string, unknown> & { environments: string[] };
  };
  assert.deepEqual(block.learned.environments, ['dev']);
  // The person moves id to trust; learning again leaves it there.
  writeBlockFile(join(cwd, 'profiles', 'Shop', 'profile.ts'), 'profile', {
    ...(block as object),
    attributes: { trust: ['data-testid', 'id'], distrust: [] },
  });
  writeLearned(cwd, 'Shop', {
    ...(block.learned as unknown as LearnedLike),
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

test('everything named lives in a profile: the default profile first, nested profiles, sections', async (t) => {
  const { profileChain, profileDefinitions, loadProfileBlocks } = await import('./profiles.ts');
  const { shortcut } = await import('../driver/index.ts');
  const { meaningsOfName } = await import('../element-types/index.ts');
  const { readServices } = await import('../calls/index.ts');
  const cwd = tempDir(t, 'pb-profiles-g142-');
  t.after(() => {
    ensureProfile('', cwd);
    resetCatalog();
  });
  const put = (f: string, text: string) => {
    mkdirSync(join(cwd, f, '..'), { recursive: true });
    writeFileSync(join(cwd, f), text);
  };
  put('profiles/default/types.selectors.yaml', 'categories:\n  Claim card: css=.card\n');
  const define = (profile: string, kind: string, name: string, parts: Record<string, unknown>) =>
    defineIn(cwd, kind, name, parts, profile);
  define('default', 'verb way', 'click', { way: 'hover over it, then click it' });
  put('profiles/Pega/types.selectors.yaml', 'categories:\n  Field: css=.pega-field\n');
  define('Pega', 'shortcut', 'Save case', {
    windows: 'Control+Alt+S',
    mac: 'Meta+Alt+S',
    linux: 'Control+Alt+S',
  });
  define('Pega', 'program', 'Claims client', { win32: 'C:/Apps/claims.exe' });
  define('Pega', 'icon', 'close', { above: true, names: ['shut-panel'] });
  define('Pega', 'icon', 'menu', { names: ['burger'] });
  define('Pega', 'secret field', 'member id', { words: ['member id'] });
  define('Pega', 'service', 'PegaApi', { address: 'https://pega.example.test' });
  define('Pega', 'cause', 'vpn', { when: 'E_TIMEOUT', cause: 'the VPN may be off' });
  // A nested profile: a folder with its own settings block inside another, narrowing it.
  put('profiles/Pega/Claims/types.selectors.yaml', 'categories:\n  Field: css=.claims-field\n');
  define('Pega/Claims', 'verb way', 'click', { way: 'click it' });
  put('profiles/Pega/Claims/blocks/fns.ts', "globalThis.__g142 = 'loaded';\n");
  assert.deepEqual(profileChain('Pega/Claims', cwd), ['default', 'Pega', 'Pega/Claims']);
  assert.equal(ensureProfile('Pega/Claims', cwd), 'Pega/Claims');
  // The nested profile's Field wins; the default profile's types are the project's own.
  assert.equal(getCategory('Field')?.query, 'css=.claims-field');
  assert.equal(getCategory('Claim card')?.query, 'css=.card');
  const parts = (kind: string, key: string) => profileDefinitions(kind).find((h) => h.key === key)?.parts;
  assert.equal(parts('verb way', 'click')?.way, 'click it', 'the nested profile narrows the verb');
  assert.equal(shortcut('save case')?.keys.windows, 'Control+Alt+S');
  assert.deepEqual(parts('program', 'Claims client'), { win32: 'C:/Apps/claims.exe' });
  // Over the shipped names, or in their place.
  assert.ok(meaningsOfName('shut panel').includes('close') && meaningsOfName('dismiss').includes('close'));
  assert.ok(meaningsOfName('burger').includes('menu') && !meaningsOfName('hamburger').includes('menu'));
  assert.deepEqual(parts('secret field', 'member id'), { words: ['member id'] });
  assert.equal(parts('cause', 'vpn')?.cause, 'the VPN may be off');
  assert.ok(readServices(cwd).some((x) => x.name === 'PegaApi'));
  await loadProfileBlocks('Pega/Claims', cwd);
  assert.equal((globalThis as Record<string, unknown>).__g142, 'loaded');
  // The Pega folder's own files leave out the nested profile's.
  assert.equal(ensureProfile('Pega', cwd), 'Pega');
  assert.equal(getCategory('Field')?.query, 'css=.pega-field');
  assert.equal(parts('verb way', 'click')?.way, 'hover over it, then click it');
  ensureProfile('', cwd);
  assert.equal(shortcut('save case'), undefined);
  assert.ok(!readServices(cwd).some((x) => x.name === 'PegaApi'));
});

test('the effective view of a profile: inherited with their source; a copy, a condition, another layer, one switched off', async (t) => {
  const { profileDefinitions } = await import('./profiles.ts');
  const { effectiveProfile } = await import('./effective.ts');
  const { main } = await import('../cli/index.ts');
  const cwd = tempDir(t, 'pb-profiles-g143-');
  t.after(() => {
    ensureProfile('', cwd);
    resetCatalog();
  });
  const run = async (...a: string[]) => {
    const e = await main(a, { out: () => {}, cwd, env: {} });
    assert.ok(e.ok, `${a.join(' ')}: ${JSON.stringify(e.err)}`);
  };
  const put = (f: string, text: string) => {
    mkdirSync(join(cwd, f, '..'), { recursive: true });
    writeFileSync(join(cwd, f), text);
  };
  put('profiles/default/types.selectors.yaml', 'categories:\n  Button: css=.btn\n');
  defineIn(cwd, 'verb way', 'click', { way: 'hover over it, then click it' });
  put('profiles/Pega/types.selectors.yaml', 'categories:\n  Field: css=.pega-field\n');
  defineIn(cwd, 'verb way', 'select', { way: 'click it' }, 'Pega');
  const row = (kind: string, key: string) =>
    effectiveProfile(cwd, 'Pega').entries.find(
      (e) => e.kind === kind && e.key.toLowerCase() === key.toLowerCase(),
    );
  // Own and inherited, each with its actual definition and source.
  assert.equal(row('type', 'Field')?.own, true);
  assert.equal(row('type', 'Button')?.from, 'default');
  assert.equal(row('type', 'Button')?.own, false);
  assert.equal((row('type', 'Button')?.value as { query?: string } | undefined)?.query, 'css=.btn');
  assert.ok(row('type', 'Button')?.layers.some((l) => l.from === 'PlayBlocks'));
  assert.equal(row('type', 'Checkbox')?.from, 'PlayBlocks');
  assert.equal(row('verb way', 'click')?.from, 'default');
  assert.deepEqual(
    [row('shortcut', 'Copy')?.from, row('shortcut', 'Copy')?.value],
    ['PlayBlocks', { mac: 'Meta+C', otherwise: 'Control+C' }],
  );
  // Off: Checkbox is not there at all while Pega is in force.
  await run('defs.change', 'project/Pega/type/Checkbox', '--action', 'off');
  ensureProfile('Pega', cwd);
  assert.equal(getCategory('Checkbox'), undefined);
  assert.deepEqual([row('type', 'Checkbox')?.value, row('type', 'Checkbox')?.own], [null, true]);
  // From a layer by its name: Button is PlayBlocks' again, past the project's default profile.
  const types = 'profiles/Pega/types.selectors.yaml';
  put(types, 'categories:\n  Field: css=.pega-field\n  Button: { above: PlayBlocks }\n');
  await undefined;
  ensureProfile('Pega', cwd);
  assert.ok(getCategory('Button'));
  assert.notEqual(getCategory('Button')?.query, 'css=.btn');
  // A type that holds only while something does.
  const field = (when: string) =>
    put(types, `categories:\n  Field: { query: css=.pega-field, while: '${when}' }\n`);
  field('{{false}}');
  await undefined;
  ensureProfile('Pega', cwd);
  assert.notEqual(getCategory('Field')?.query, 'css=.pega-field');
  field('{{true}}');
  await undefined;
  ensureProfile('Pega', cwd);
  assert.equal(getCategory('Field')?.query, 'css=.pega-field');
  // Conditional: Pega's own way of select holds only while the condition does.
  const select = () => profileDefinitions('verb way').find((h) => h.key === 'select')?.parts?.way;
  const held = (when: string) =>
    run(
      'defs.add',
      'project/Pega',
      '--kind',
      'verb way',
      '--key',
      'select',
      '--value',
      JSON.stringify({ while: when }),
      '--keep',
    );
  await held('{{false}}');
  ensureProfile('Pega', cwd);
  assert.equal(select(), undefined);
  await held('{{true}}');
  ensureProfile('Pega', cwd);
  assert.equal(select(), 'click it');
  assert.equal(row('verb way', 'select')?.while, '{{true}}');
  // Copy: the inherited click becomes Pega's own, and says where it was copied from.
  await run('defs.copy', 'project/verb-way/click', '--to', 'project/Pega');
  const copy = readDefinitionFile(join(cwd, 'profiles/Pega/verb-ways/click.ts'))!;
  assert.equal(copy.parts.way, 'hover over it, then click it');
  assert.equal((copy.parts.copied as { from: string }).from, 'default');
  assert.equal(row('verb way', 'click')?.own, true);
  // Taken back, Checkbox is there again.
  await run('defs.change', 'project/Pega/type/Checkbox', '--action', 'inherit');
  ensureProfile('Pega', cwd);
  assert.ok(getCategory('Checkbox'));
});

test('a pinned built-in profile of another version tags the test once and is a possible cause; a profile defines causes of its own', async (t) => {
  const { clearLooseFlags, flagsNow } = await import('../records/index.ts');
  const { possibleCauses } = await import('./causes.ts');
  const { profileDefinitions, profileVersionNotes } = await import('./profiles.ts');
  const { effectiveProfile } = await import('./effective.ts');
  const cwd = tempDir(t, 'pb-profiles-g160-');
  t.after(() => {
    ensureProfile('', cwd);
    resetCatalog();
    clearLooseFlags();
  });
  clearLooseFlags();
  mkdirSync(join(cwd, 'profiles/Claims'), { recursive: true });
  writeBlockFile(join(cwd, 'profiles/Claims/profile.ts'), 'profile', {
    includes: [{ pack: 'pega', version: '0.0.1' }],
  });
  defineIn(cwd, 'cause', 'vpn', { when: '/token/i', cause: 'the VPN may be off' }, 'Claims');
  // Over PlayBlocks' own of the name: when it applies stays as it is there.
  defineIn(cwd, 'cause', 'covered', { above: true, cause: 'the cookie banner may still be open' }, 'Claims');
  ensureProfile('Claims', cwd);
  ensureProfile('Claims', cwd);
  assert.equal(profileVersionNotes().length, 1);
  const tags = flagsNow().filter((f) => f.condition === 'profile-version');
  assert.equal(tags.length, 1);
  assert.match(tags[0].detail, /pins the built-in profile "pega" to 0\.0\.1; PlayBlocks .* is installed$/);
  const lines = possibleCauses(
    { message: 'missing token; element is covered' },
    flagsNow(),
    profileDefinitions('cause'),
  );
  assert.deepEqual(
    lines.map((l) => [l.project, l.cause]),
    [
      [true, 'the cookie banner may still be open'],
      [true, 'the VPN may be off'],
      [false, tags[0].detail],
    ],
  );
  // The effective view shows the project's in the place of PlayBlocks', which stands below it.
  const view = effectiveProfile(cwd, 'Claims').entries.filter((e) => e.kind === 'cause');
  const covered = view.find((e) => e.key === 'covered');
  assert.deepEqual(
    [covered?.own, covered?.above, covered?.layers.map((l) => l.from)],
    [true, true, ['Claims', 'PlayBlocks']],
  );
  assert.ok(view.some((e) => e.from === 'PlayBlocks' && e.key === 'proxy'));
});

test("a nested profile's effective view names the profile that defines each type", async (t) => {
  const { effectiveProfile } = await import('./effective.ts');
  const cwd = tempDir(t, 'pb-nested-');
  mkdirSync(join(cwd, 'profiles/Pega/Claims'), { recursive: true });
  writeFileSync(join(cwd, 'profiles/Pega/types.selectors.yaml'), 'categories:\n  Field: css=.pega-field\n');
  writeFileSync(join(cwd, 'profiles/Pega/profile.ts'), 'export default profile({});\n');
  writeFileSync(
    join(cwd, 'profiles/Pega/Claims/types.selectors.yaml'),
    'categories:\n  Claim card: css=.card\n',
  );
  writeFileSync(join(cwd, 'profiles/Pega/Claims/profile.ts'), 'export default profile({});\n');
  t.after(() => {
    ensureProfile(undefined, cwd);
    resetCatalog();
  });
  const v = effectiveProfile(cwd, 'Pega/Claims');
  const from = (k: string) => v.entries.find((e) => e.kind === 'type' && e.key.toLowerCase() === k)?.from;
  assert.equal(from('field'), 'Pega');
  assert.equal(from('claim card'), 'Pega/Claims');
});

test("a named profile's body runs where it is switched on: its standalone whenever lines reach there", async (t) => {
  const dir = tempDir(t, 'pb-namedbody-');
  const was = process.cwd();
  process.chdir(dir);
  t.after(() => process.chdir(was));
  const { addWheneverLine, profileRows } = await import('../settings/index.ts');
  const { pb } = await import('./run.ts');
  const { parseSentence } = await import('./grammar.ts');
  mkdirSync(join(dir, 'profiles', 'Pega'), { recursive: true });
  writeFileSync(
    join(dir, 'profiles', 'Pega', 'profile.ts'),
    "import { profile } from 'playblocks';\nexport default profile({ stepPause: 5 });\n",
  );
  assert.equal(addWheneverLine(dir, 'Pega', 'whenever a step ends, log "pega"'), 'profiles/Pega/profile.ts');
  const text = readFileSync(join(dir, 'profiles', 'Pega', 'profile.ts'), 'utf8');
  assert.match(text, /import \{ pb, profile \} from 'playblocks';/);
  assert.match(
    text,
    /export default profile\(\{ stepPause: 5 \}, async \(\) => \{\n {2}await pb\("whenever a step ends, log \\"pega\\""\);\n\}\);/,
  );
  assert.deepEqual(
    profileRows(dir, 'Pega', (l) => parseSentence(l).actions[0]?.whenever).map(
      (r) => (r as { step: string }).step,
    ),
    ['log "pega"'],
  );
  // A unit test has no installed package: the file imports PlayBlocks from its source here.
  const { pathToFileURL } = await import('node:url');
  writeFileSync(
    join(dir, 'profiles', 'Pega', 'profile.ts'),
    text.replace("'playblocks'", `'${pathToFileURL(join(import.meta.dirname, '..', 'index.ts')).href}'`),
  );
  await withScope('test', 'pega', async () => {
    profile('Pega');
    await pb('save "x" as "y"');
    const names = Object.values(rowsInForce(settingsWithSources().settings).hooks).flatMap((m) =>
      Object.keys(m ?? {}),
    );
    assert.ok(names.includes('whenever a step ends, log "pega"'), names.join(', '));
  });
});
