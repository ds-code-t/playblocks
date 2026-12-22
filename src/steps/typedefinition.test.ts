import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test, type TestContext } from 'node:test';
import YAML from 'yaml';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';

// Definitions as blocks: the definition editor reads a type's whole stored definition and writes it
// back whole, so no part it does not draw is lost; every verb line is read by the grammar first;
// the relations and accepts parts are checked as the type loads.
const dir = mkdtempSync(join(tmpdir(), 'pb-typedef-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
const items = (e: Awaited<ReturnType<typeof run>>) => (e.items as Record<string, unknown>[])[0];
const file = join(dir, 'categories.selectors.yaml');

test('categories.show gives the stored definition; categories.set --definition writes it back whole', async () => {
  writeFileSync(
    file,
    [
      'categories:',
      '  Promo Card:',
      '    query: css=.promo',
      '    plural: Promo Cards',
      '    states:',
      '      selected: .is-on',
      '    verbs:',
      '      click: hover over it, then click it',
      '    of:',
      '      label: builtin:label',
      '',
    ].join('\n'),
  );
  const shown = items(await run('categories.show', 'Promo Card'));
  const def = shown.definition as Record<string, unknown>;
  assert.deepEqual(def.states, { selected: '.is-on' });
  assert.deepEqual(def.verbs, { click: 'hover over it, then click it' });
  // The editor changes one part and sends the whole: the others stay.
  const set = await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ ...def, aliases: ['Promo', 'Offer Card'], relations: { near: '300' } }),
  );
  assert.ok(set.ok, JSON.stringify(set));
  const text = readFileSync(file, 'utf8');
  for (const part of [
    'selected: .is-on',
    'click: hover over it, then click it',
    'label: builtin:label',
    'near: "300"',
  ])
    assert.ok(text.includes(part), `${part} in\n${text}`);
  assert.match(text, /- Promo\n\s+- Offer Card/);
});

test('a verb line the grammar does not read is refused, and the file is unchanged', async () => {
  const before = readFileSync(file, 'utf8');
  const bad = await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ query: 'css=.promo', verbs: { click: 'hover over it\nwobble the thing about' } }),
  );
  assert.equal(bad.ok, false);
  assert.match(
    String(bad.err?.msg),
    /the way to click has a line the grammar does not read: "wobble the thing about"/,
  );
  assert.equal(readFileSync(file, 'utf8'), before);
  // Several lines that read, run in order as one step.
  const good = await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({
      query: 'css=.promo',
      verbs: { click: 'hover over it\nclick it', enter: 'click it, then enter "{{value}}" into it' },
    }),
  );
  assert.ok(good.ok, JSON.stringify(good));
});

test('relations and the base are checked as the type loads; a bad one is refused and nothing stays written', async () => {
  const before = readFileSync(file, 'utf8');
  for (const [part, why] of [
    [{ relations: { above: '3' } }, /"above" is not a relation a type reads its own way/],
    [{ relations: { near: 'close' } }, /near is a distance in pixels/],
    [{ relations: { in: 'inside' } }, /in is "opens"/],
    [{ base: 'gizmo' }, /its base "gizmo" is no element type/],
  ] as const) {
    const r = await run(
      'categories.set',
      'Promo Card',
      '--definition',
      JSON.stringify({ query: 'css=.promo', ...part }),
    );
    assert.equal(r.ok, false, JSON.stringify(part));
    assert.match(String(r.err?.msg), why);
    assert.equal(readFileSync(file, 'utf8'), before);
  }
  const ok = await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({
      query: 'css=.promo',
      base: 'element',
      tags: ['draggable'],
      relations: { in: 'opens' },
    }),
  );
  assert.ok(ok.ok, JSON.stringify(ok));
});

test('a part no type has is refused, naming it and the parts there are, on a type and on a variant, however it is written', async () => {
  const before = readFileSync(file, 'utf8');
  for (const [part, why] of [
    [{ accepts: ['x'] }, /has "accepts", which is no part of a type \(its parts: about, /],
    [{ data: { a: 1 } }, /has "data", which is no part of a type/],
    [{ mousepath: 'straight' }, /has "mousepath", which is no part of a type/],
    [
      { variants: { fancy: { query: 'css=.fancy', plural: 'Fancies' } } },
      /, variant fancy has "plural", which is no part of a variant/,
    ],
  ] as const) {
    const r = await run(
      'categories.set',
      'Promo Card',
      '--definition',
      JSON.stringify({ query: 'css=.promo', ...part }),
    );
    assert.equal(r.ok, false, JSON.stringify(part));
    assert.match(String(r.err?.msg), why);
    if ('mousepath' in part) assert.deepEqual(r.err?.candidates, ['mousePath']);
    assert.equal(readFileSync(file, 'utf8'), before);
  }
  // Written by hand in a project's file, it is refused as the type loads.
  const own = mkdtempSync(join(tmpdir(), 'pb-typedef-'));
  try {
    writeFileSync(
      join(own, 'cards.selectors.yaml'),
      'categories:\n  Promo Card:\n    query: css=.promo\n    accepts: [x]\n',
    );
    const read = await main(['parse', 'click the Promo Card'], { out: () => {}, cwd: own, env: {} });
    assert.match(String(read.err?.msg), /cards\.selectors\.yaml: the type "Promo Card" has "accepts"/);
  } finally {
    rmSync(own, { recursive: true, force: true });
  }
});

test('a built-in edited whole becomes the project copy, with where it was copied from', async () => {
  const shown = items(await run('categories.show', 'Checkbox'));
  const def = shown.definition as Record<string, unknown>;
  assert.deepEqual(def.roles, ['checkbox']);
  const r = await run(
    'categories.set',
    'Checkbox',
    '--definition',
    JSON.stringify({ ...def, aliases: ['Tick Box'] }),
  );
  assert.ok(r.ok, JSON.stringify(r));
  const text = readFileSync(file, 'utf8');
  assert.match(text, /checkbox:[\s\S]*copied:\n\s+from: checkbox/i);
  assert.ok(existsSync(file));
});

test('a word that needs a tag its type does not carry is refused as the line is read; one it carries reads', async () => {
  await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ query: 'css=.promo', tags: ['draggable', 'checkable'] }),
  );
  const refused = async (sentence: string) => {
    const r = await run('parse', sentence);
    return r.ok ? '' : String(r.err?.msg);
  };
  assert.match(
    await refused('ensure the Promo Card is pressed'),
    /"pressed" needs the tag pressable, which the Promo Card type does not carry/,
  );
  assert.match(
    await refused('enter "x" into the Promo Card'),
    /"enter" needs the tag typeable, which the Promo Card type does not carry/,
  );
  // A word needing none, or one whose tag the type carries, fits.
  for (const line of [
    'ensure the Promo Card is checked, then click it',
    'drag the Promo Card to the "Done" List',
    'ensure the Promo Card contains "Sale"',
    'ensure the Promo Card is enabled',
  ])
    assert.equal(await refused(line), '', line);
});

test("the Workbench's offers: a line that pairs a type with a word it does not take is no line, and says why", async () => {
  await run(
    'categories.set',
    'Promo Card',
    '--definition',
    JSON.stringify({ query: 'css=.promo', tags: ['checkable'] }),
  );
  const r = (
    await run('sentence.read', 'ensure the Promo Card is pressed', 'ensure the Promo Card is checked')
  ).items as { ok: boolean; message?: string }[];
  assert.equal(r[0]!.ok, false);
  assert.match(r[0]!.message ?? '', /needs the tag pressable, which the Promo Card type does not carry/);
  assert.equal(r[1]!.ok, true);
});

/** A project of its own, with a profile Pega, and what its files of types hold. */
function project(t: TestContext) {
  const own = tempDir(t, 'pb-typeparts-');
  writeFileSync(join(own, 'package.json'), '{"name":"x"}');
  mkdirSync(join(own, 'profiles', 'Pega'), { recursive: true });
  writeFileSync(join(own, 'profiles', 'Pega', 'profile.ts'), 'export default profile({});\n');
  const at = { project: 'categories.selectors.yaml', Pega: 'profiles/Pega/types.selectors.yaml' };
  const text = (where: keyof typeof at) =>
    existsSync(join(own, at[where])) ? readFileSync(join(own, at[where]), 'utf8') : '';
  return {
    call: (...a: string[]) => main(a, { out: () => {}, cwd: own, env: {} }),
    text,
    write: (where: keyof typeof at, v: string) => writeFileSync(join(own, at[where]), v),
    types: (where: keyof typeof at) => YAML.parse(text(where)).categories as Record<string, unknown>,
  };
}

test('defs.add writes every part of an element type it is given, and refuses a part a variant has not', async (t) => {
  const { call, types, text } = project(t);
  const value = {
    query: 'css=.b',
    about: 'A card that is on or off.',
    base: 'element',
    tags: ['checkable'],
    states: { checked: '.on' },
    mousePath: 'straight',
    plural: 'Zed Cards',
    variants: { big: { query: 'css=.big' } },
  };
  const add = (key: string, v: object) =>
    call('defs.add', 'project', '--kind', 'type', '--key', key, '--value', JSON.stringify(v));
  const added = await add('Zed Card', value);
  assert.ok(added.ok, JSON.stringify(added));
  assert.deepEqual(types('project')['Zed Card'], value);
  // Its tags and states count: a word that needs the tag reads.
  assert.ok((await call('parse', 'ensure the "A" Zed Card is checked')).ok);
  const before = text('project');
  const odd = await add('Odd Card', { query: 'css=.o', variants: { big: { query: 'css=.big', find: 'x' } } });
  assert.match(String(odd.err?.msg), /variant big has "find", which is no part of a variant/);
  const variantOnly = await add('Odd Card', { query: 'css=.o', when: 'css=.p' });
  assert.match(String(variantOnly.err?.msg), /"when" is no part of a/);
  assert.equal(text('project'), before);
  // Built on a type PlayBlocks ships: a reference to it, beside its other parts.
  assert.ok((await add('Big Button', { usual: 'Button', keep: 'css=.big', tags: ['pressable'] })).ok);
  const big = types('project')['Big Button'] as { tags: string[]; variants: Record<string, string>[] };
  assert.deepEqual(big.tags, ['pressable']);
  assert.deepEqual([big.variants[0].usual, big.variants[0].keep], ['Button', 'css=.big']);
});

test('a type that is refused stops a run and a check, and no other type from being shown or saved', async (t) => {
  const { call, write } = project(t);
  for (const where of ['project', 'Pega'] as const) {
    const own = where === 'Pega' ? ['--profile', 'Pega'] : [];
    write(where, 'categories:\n  Odd Card:\n    query: css=.odd\n    zzz: 1\n  Fine Card: css=.fine\n');
    const show = async (name: string) => {
      const r = await call('categories.show', name, ...own);
      assert.ok(r.ok, JSON.stringify(r.err));
      return r.items![0] as { source: string; refused?: string; definition: object };
    };
    // It is shown as it is written, with why; those after it in the file, and PlayBlocks' own, as ever.
    const odd = await show('Odd Card');
    assert.match(odd.refused!, /"odd card" has "zzz", which is no part of a type/i);
    assert.deepEqual(odd.definition, { query: 'css=.odd', zzz: 1 });
    assert.equal((await show('Fine Card')).refused, undefined);
    assert.equal((await show('Button')).source, 'built-in');
    // Another is saved beside it; it is saved only once it is mended.
    assert.ok((await call('categories.set', 'Fine Card', 'css=.finer', ...own)).ok);
    const still = await call(
      'categories.set',
      'Odd Card',
      '--definition',
      '{"query":"css=.odd","yyy":1}',
      ...own,
    );
    assert.match(String(still.err?.msg), /not changed: .*has "yyy"/);
    // What runs steps, or checks them, stops at it.
    if (where === 'project') assert.match(String((await call('check')).err?.msg), /has "zzz"/);
    else assert.match(String((await call('profile.effective', 'Pega')).err?.msg), /has "zzz"/);
    assert.ok((await call('categories.set', 'Odd Card', '--definition', '{"query":"css=.odd"}', ...own)).ok);
    assert.equal((await show('Odd Card')).refused, undefined);
  }
});

test('defs.copy keeps every part of a type, out of PlayBlocks, the project and a profile', async (t) => {
  const { call, types } = project(t);
  const copy = async (from: string, to: string, ...more: string[]) => {
    const r = await call('defs.copy', from, '--to', to, ...more);
    assert.ok(r.ok, JSON.stringify(r));
  };
  const parts = (d: unknown) => {
    const { copied: _c, ...rest } = d as Record<string, unknown>;
    return rest;
  };
  await copy('PlayBlocks/type/Dropdown', 'project');
  const { roles, tags, aliases, variants } = types('project').Dropdown as Record<string, unknown[]>;
  assert.ok(roles.includes('combobox') && tags.includes('choosable') && aliases.length && variants.length);
  // What it can be asked for is as it was.
  assert.ok((await call('parse', 'select "Red" from the "Colour" Dropdown')).ok);
  // The project's copy, changed, goes into a profile as it is there.
  assert.ok(
    (
      await call(
        'categories.set',
        'Dropdown',
        '--definition',
        JSON.stringify({ ...parts(types('project').Dropdown), routes: ['on it'] }),
      )
    ).ok,
  );
  await copy('project/type/Dropdown', 'project/Pega');
  assert.deepEqual(parts(types('Pega').Dropdown), parts(types('project').Dropdown));
  // PlayBlocks' own is asked for by name, whatever the project gives over it.
  await copy('PlayBlocks/type/Dropdown', 'project/Pega');
  assert.notDeepEqual((types('Pega').Dropdown as { routes: string[] }).routes, ['on it']);
  // A type only the profile has, under a name of its own: the old one's other names stay behind.
  const own = { query: 'css=.p', plural: 'Pega Cards', aliases: ['Pega Tile'], tags: ['draggable'] };
  assert.ok(
    (await call('categories.set', 'Pega Card', '--profile', 'Pega', '--definition', JSON.stringify(own))).ok,
  );
  const shown = items(await call('categories.show', 'Pega Card', '--profile', 'Pega'));
  assert.deepEqual(shown.definition, own);
  await copy('project/Pega/type/Pega Card', 'project', '--key', 'Case Card');
  assert.deepEqual(types('project')['Case Card'], { query: 'css=.p', tags: ['draggable'] });
});

test('a type that does not load is refused however it is given, in the project and in a profile, and the file is as it was', async (t) => {
  const { call, text } = project(t);
  const words = JSON.stringify({ starts: 'css=.c' });
  for (const where of ['project', 'Pega'] as const) {
    const profile = where === 'Pega' ? ['--profile', 'Pega'] : [];
    const refused = async (why: RegExp, ...a: string[]) => {
      const before = text(where);
      const r = await call('categories.set', 'W Card', ...a, ...profile);
      assert.match(String(r.err?.msg), why, `${where}: ${JSON.stringify(r)}`);
      assert.match(String(r.err?.msg), /^not changed: /);
      assert.equal(text(where), before, where);
    };
    // No file yet: none is left behind.
    await refused(/unknown comparison word "starts"/, 'css=.b', '--words', words);
    assert.ok((await call('categories.set', 'Good Card', 'css=.g', ...profile)).ok);
    await refused(/unknown comparison word "starts"/, 'css=.b', '--words', words);
    await refused(/"Nothing"/, '--usual', 'Nothing');
    await refused(/has "zzz", which is no part of a type/, '--definition', '{"query":"css=.b","zzz":1}');
    // The project still reads.
    assert.ok((await call('parse', 'click the Button')).ok);
  }
});

test('every comparison word a type is offered is one it can route', async (t) => {
  const { call } = project(t);
  const { TYPE_PARTS } = await import('../element-types/index.ts');
  const offered = TYPE_PARTS.find((p) => p.key === 'words')?.keys ?? [];
  assert.ok(offered.includes('equals') && offered.includes('starts with'));
  const words = Object.fromEntries(offered.map((w) => [w, 'css=.w']));
  const set = await call('categories.set', 'Word Card', 'css=.b', '--words', JSON.stringify(words));
  assert.ok(set.ok, JSON.stringify(set));
});
