import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, test, type TestContext } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { readDefinitionFile } from '../data/index.ts';

// An element type is a definition of a profile: the editor reads it as it is written and writes it back,
// so no part it does not draw is lost; every verb line is read by the grammar first; its parts are
// checked as the type loads, and what does not load leaves the file as it was.
const dir = tempDir({ after: (fn: () => void) => after(fn) }, 'pb-typedef-');
const run = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
const items = (e: Awaited<ReturnType<typeof run>>) => (e.items as Record<string, unknown>[])[0];
const file = join(dir, 'profiles/default/element-types/promo-card.ts');
const adding =
  (call: typeof run) =>
  (key: string, value: object, at = 'project', more: string[] = []) =>
    call('defs.add', at, '--kind', 'element type', '--key', key, '--value', JSON.stringify(value), ...more);
const add = adding(run);

test('defs.show gives a type as it is written, and defs.add writes it back with the rest of its file as it was', async () => {
  defineIn(dir, 'element type', 'Promo Card', {
    query: 'css=.promo',
    plural: 'Promo Cards',
    states: { selected: '.is-on' },
    verbs: { click: 'hover over it, then click it' },
    of: { label: 'builtin:label' },
  });
  const { parts: def } = items(await run('defs.show', 'project/type/Promo Card')) as {
    parts: Record<string, unknown>;
  };
  assert.deepEqual(def.states, { selected: '.is-on' });
  assert.deepEqual(items(await run('categories.show', 'Promo Card')).definition, def);
  // The editor changes one part and sends the whole: the others stay.
  const set = await add('Promo Card', {
    ...def,
    aliases: ['Promo', 'Offer Card'],
    relations: { near: '300' },
  });
  assert.ok(set.ok, JSON.stringify(set));
  const now = readDefinitionFile(file)!.parts;
  assert.deepEqual(now, { ...def, aliases: ['Promo', 'Offer Card'], relations: { near: '300' } });
});

test('a verb line the grammar does not read is refused, and the file is unchanged', async () => {
  const before = readFileSync(file, 'utf8');
  for (const value of [
    { query: 'css=.promo', verbs: { click: 'hover over it\nwobble the thing about' } },
    { query: 'css=.promo', variants: { big: { css: '.big', verbs: { click: 'wobble the thing about' } } } },
  ]) {
    const bad = await add('Promo Card', value);
    assert.equal(bad.ok, false);
    assert.match(
      String(bad.err?.msg),
      /the way to click has a line the grammar does not read: "wobble the thing about"/,
    );
    assert.equal(readFileSync(file, 'utf8'), before);
  }
  // Several lines that read, run in order as one step.
  const good = await add('Promo Card', {
    query: 'css=.promo',
    verbs: { click: 'hover over it\nclick it', enter: 'click it, then enter "{{value}}" into it' },
  });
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
    const r = await add('Promo Card', { query: 'css=.promo', ...part });
    assert.equal(r.ok, false, JSON.stringify(part));
    assert.match(String(r.err?.msg), why);
    assert.equal(readFileSync(file, 'utf8'), before);
  }
  const ok = await add('Promo Card', {
    query: 'css=.promo',
    base: 'element',
    tags: ['draggable'],
    relations: { in: 'opens' },
  });
  assert.ok(ok.ok, JSON.stringify(ok));
});

test('a part no type has is refused, naming it and the parts there are, on a type and on a variant', async (t) => {
  const before = readFileSync(file, 'utf8');
  for (const [part, why] of [
    [{ accepts: ['x'] }, /"accepts" is no part of an element type \(its parts: about, /],
    [{ mousepath: 'straight' }, /"mousepath" is no part of an element type; did you mean "mousePath"\?/],
    [{ parked: [] }, /"parked" is no part of an element type/],
    [
      { variants: { fancy: { query: 'css=.fancy', plural: 'Fancies' } } },
      /, variant fancy has "plural", which is no part of a variant/,
    ],
  ] as const) {
    const r = await add('Promo Card', { query: 'css=.promo', ...part });
    assert.equal(r.ok, false, JSON.stringify(part));
    assert.match(String(r.err?.msg), why);
    assert.equal(readFileSync(file, 'utf8'), before);
  }
  // Written by hand, it is refused as the type loads.
  const own = tempDir(t, 'pb-typedef-');
  defineIn(own, 'element type', 'Promo Card', { query: 'css=.promo', accepts: ['x'] });
  const read = await main(['parse', 'click the Promo Card'], { out: () => {}, cwd: own, env: {} });
  assert.match(
    String(read.err?.msg),
    /element-types\/promo-card\.ts: not an element type: "accepts" is no part/,
  );
});

test('a type PlayBlocks ships takes another part and keeps the rest, or is given again whole', async () => {
  const shown = items(await run('defs.show', 'PlayBlocks/type/Checkbox')).parts as Record<string, unknown>;
  assert.deepEqual(shown.roles, ['checkbox']);
  assert.ok((await add('checkbox', { above: true, aliases: ['Tick Box'] })).ok);
  const own = join(dir, 'profiles/default/element-types/checkbox.ts');
  assert.match(readFileSync(own, 'utf8'), /define\('element type', 'Checkbox', \{\n {2}above: true,/);
  assert.ok((await run('parse', 'ensure the "News" Tick Box is checked')).ok, 'it is checkable still');
  assert.equal(items(await run('categories.show', 'Checkbox')).query, 'role=checkbox');
  // Found another way, it is found that way alone.
  assert.ok((await add('Checkbox', { above: true, query: 'css=.tick' })).ok);
  assert.equal(items(await run('categories.show', 'Checkbox')).query, 'css=.tick');
  // What rests on the rule goes with it, and given alone takes nothing out.
  const toast = async (value: object) => {
    assert.ok((await add('Toast', { above: true, ...value })).ok);
    type Row = { kind: string; key: string; value: Record<string, unknown> };
    const { entries } = items(await run('profile.effective', 'default')) as { entries: Row[] };
    const now = entries.find((e) => e.kind === 'type' && e.key === 'Toast')!.value;
    return [now.css, now.innermost, now.round];
  };
  const [css, innermost] = await toast({ severity: 'info' });
  assert.deepEqual([typeof css, innermost], ['string', true]);
  assert.deepEqual(await toast({ css: '.note' }), ['.note', undefined, undefined]);
  assert.deepEqual(await toast({ round: '.frame' }), [css, true, '.frame']);
  assert.ok((await run('defs.change', 'project/type/Toast', '--action', 'inherit')).ok);
  // Copied, it says from where, and holds every part.
  assert.ok((await run('defs.copy', 'PlayBlocks/type/Checkbox', '--to', 'project')).ok);
  const { copied, ...parts } = readDefinitionFile(own)!.parts;
  assert.equal((copied as { from: string }).from, 'PlayBlocks');
  assert.deepEqual(parts, shown);
  rmSync(own);
});

test('a word that needs a tag its type does not carry is refused as the line is read; one it carries reads', async () => {
  await add('Promo Card', { query: 'css=.promo', tags: ['draggable', 'checkable'] });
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
  await add('Promo Card', { query: 'css=.promo', tags: ['checkable'] });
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
  defineIn(own, 'shortcut', 'Nothing', { otherwise: 'F9' }, 'Pega');
  const call = (...a: string[]) => main(a, { out: () => {}, cwd: own, env: {} });
  const at = (key: string, profile = 'default') =>
    join(own, 'profiles', profile, 'element-types', `${key.toLowerCase().replaceAll(' ', '-')}.ts`);
  return {
    own,
    call,
    add: adding(call),
    text: (key: string, profile?: string) =>
      existsSync(at(key, profile)) ? readFileSync(at(key, profile), 'utf8') : '',
    type: (key: string, profile?: string) => readDefinitionFile(at(key, profile))!.parts,
  };
}

test('defs.add writes every part of an element type it is given, and refuses a part a variant has not', async (t) => {
  const { call, add, type, text } = project(t);
  const value = {
    query: 'css=.b',
    about: 'A card that is on or off.',
    example: 'ensure the "A" Zed Card is checked',
    base: 'element',
    tags: ['checkable'],
    states: { checked: '.on' },
    mousePath: 'straight',
    plural: 'Zed Cards',
    variants: { big: { query: 'css=.big' } },
  };
  const added = await add('Zed Card', value);
  assert.ok(added.ok, JSON.stringify(added));
  assert.deepEqual(type('Zed Card'), value);
  // Its tags and states count: a word that needs the tag reads.
  assert.ok((await call('parse', 'ensure the "A" Zed Card is checked')).ok);
  const odd = await add('Odd Card', { query: 'css=.o', variants: { big: { query: 'css=.big', find: 'x' } } });
  assert.match(String(odd.err?.msg), /variant big has "find", which is no part of a variant/);
  const variantOnly = await add('Odd Card', { query: 'css=.o', when: 'css=.p' });
  assert.match(String(variantOnly.err?.msg), /"when" is no part of an element type/);
  const unread = await add('Odd Card', { query: 'css=.o', example: 'wobble the Odd Card' });
  assert.match(String(unread.err?.msg), /its example does not read/);
  assert.equal(text('Odd Card'), '');
  // Built on a type PlayBlocks ships: a reference to it, beside its other parts, with the version it was made against.
  assert.ok((await add('Big Button', { usual: 'Button', keep: 'css=.big', tags: ['pressable'] })).ok);
  const big = type('Big Button') as { tags: string[]; variants: Record<string, string>[] };
  assert.deepEqual(big.tags, ['pressable']);
  assert.deepEqual([big.variants[0].usual, big.variants[0].keep], ['Button', 'css=.big']);
  assert.ok(big.variants[0].version);
});

test('variants left loose are parked beside the type, never in force, and shown with it', async (t) => {
  const { call, add, text } = project(t);
  const loose = [{ variants: [{ name: 'old', query: 'css=.old' }] }];
  assert.ok((await add('Fine Card', { query: 'css=.f' }, 'project', ['--parked', JSON.stringify(loose)])).ok);
  assert.match(
    text('Fine Card'),
    /^import \{ define, parked \} from 'playblocks';[\s\S]*\nparked\(\{\n {2}variants: \[/,
  );
  const shown = items(await call('defs.show', 'project/type/Fine Card'));
  assert.deepEqual([shown.parts, shown.parked], [{ query: 'css=.f' }, loose]);
  assert.deepEqual(items(await call('categories.show', 'Fine Card')).parked, loose[0].variants);
  // Left out they stay; given anew they are these.
  assert.ok((await add('Fine Card', { query: 'css=.g' })).ok);
  assert.match(text('Fine Card'), /parked\(/);
  assert.ok((await add('Fine Card', { query: 'css=.g' }, 'project', ['--parked', '[]'])).ok);
  assert.doesNotMatch(text('Fine Card'), /parked\(/);
});

test('a type that is refused stops a run, check names it, and no other type is kept from being shown or saved', async (t) => {
  const { own, call, add } = project(t);
  for (const [at, profile] of [
    ['project', 'default'],
    ['project/Pega', 'Pega'],
  ] as const) {
    defineIn(own, 'element type', 'Odd Card', { query: 'css=.odd', zzz: 1 }, profile);
    defineIn(own, 'element type', 'Fine Card', { query: 'css=.fine' }, profile);
    const show = async (name: string) => {
      const r = await call('defs.show', `${at}/type/${name}`);
      assert.ok(r.ok, JSON.stringify(r.err));
      return r.items![0] as { from: string; refused?: string; parts: object };
    };
    // It is shown as it is written, with why; the others, and PlayBlocks' own, as ever.
    const odd = await show('Odd Card');
    assert.match(odd.refused!, /"zzz" is no part of an element type/i);
    assert.deepEqual(odd.parts, { query: 'css=.odd', zzz: 1 });
    assert.equal((await show('Fine Card')).refused, undefined);
    assert.equal((await show('Button')).from, 'PlayBlocks');
    // Another is saved beside it; it is saved only once it is mended.
    assert.ok((await add('Fine Card', { query: 'css=.finer' }, at)).ok);
    const still = await add('Odd Card', { query: 'css=.odd', yyy: 1 }, at);
    assert.match(String(still.err?.msg), /"yyy" is no part/);
    // What runs steps stops at it, and check names its file.
    const said = JSON.stringify((await call('check')).items);
    assert.match(said, new RegExp(`profiles/${profile}/element-types/odd-card.ts[^}]*zzz`));
    if (profile === 'default') assert.match(String((await call('parse', 'click it')).err?.msg), /"zzz"/);
    else {
      // What is in force there is shown, and what is not, with why.
      const { items } = await call('profile.effective', 'Pega', '--kind', 'element type');
      const v = items![0] as {
        entries: { key: string; own: boolean }[];
        refused: { file: string; why: string }[];
      };
      assert.deepEqual(
        v.entries.filter((e) => e.own).map((e) => e.key),
        ['Fine Card'],
      );
      assert.deepEqual(
        v.refused.map((r) => r.file),
        ['profiles/Pega/element-types/odd-card.ts'],
      );
      assert.match(v.refused[0].why, /"zzz"/);
      // It has a row where the profile is edited, to open it by.
      const tree = await call('defs.tree', 'project/Pega/type');
      const rows = (tree.items![0] as { nodes: { name: string; refused?: string }[] }).nodes;
      assert.deepEqual(rows.map((n) => [n.name, !!n.refused]).sort(), [
        ['Fine Card', false],
        ['Odd Card', true],
      ]);
      assert.match((await call('profile.export', 'Pega', '--to', 'Flat')).err!.msg, /"zzz"/);
    }
    // A file that is no TypeScript is told the same way.
    assert.ok((await add('Odd Card', { query: 'css=.odd' }, at)).ok);
    assert.equal((await show('Odd Card')).refused, undefined);
  }
});

test('defs.copy keeps every part of a type, out of PlayBlocks, the project and a profile', async (t) => {
  const { call, add, type } = project(t);
  const copy = async (from: string, to: string, ...more: string[]) => {
    const r = await call('defs.copy', from, '--to', to, ...more);
    assert.ok(r.ok, JSON.stringify(r));
  };
  const parts = (d: Record<string, unknown>) => {
    const { copied: _c, ...rest } = d;
    return rest;
  };
  await copy('PlayBlocks/type/Dropdown', 'project');
  const { roles, tags, aliases, variants } = type('Dropdown') as Record<string, unknown[]>;
  assert.ok(roles.includes('combobox') && tags.includes('choosable') && aliases.length && variants.length);
  // What it can be asked for is as it was.
  assert.ok((await call('parse', 'select "Red" from the "Colour" Dropdown')).ok);
  // The project's copy, changed, goes into a profile as it is there.
  assert.ok((await add('Dropdown', { ...parts(type('Dropdown')), routes: ['on it'] })).ok);
  await copy('project/type/Dropdown', 'project/Pega');
  assert.deepEqual(parts(type('Dropdown', 'Pega')), parts(type('Dropdown')));
  // PlayBlocks' own is asked for by name, whatever the project gives over it.
  await copy('PlayBlocks/type/Dropdown', 'project/Pega');
  assert.notDeepEqual(type('Dropdown', 'Pega').routes, ['on it']);
  // A type only the profile has, under a name of its own: the old one's other names stay behind.
  const own = { query: 'css=.p', plural: 'Pega Cards', aliases: ['Pega Tile'], tags: ['draggable'] };
  assert.ok((await add('Pega Card', own, 'project/Pega')).ok);
  const shown = items(await call('categories.show', 'Pega Card', '--profile', 'Pega'));
  assert.deepEqual(shown.definition, own);
  await copy('project/Pega/type/Pega Card', 'project', '--key', 'Case Card');
  assert.deepEqual(parts(type('Case Card')), { query: 'css=.p', tags: ['draggable'] });
});

test('a type that does not load is refused in the project and in a profile, and the file is as it was', async (t) => {
  const { call, add, text } = project(t);
  for (const [at, profile] of [
    ['project', 'default'],
    ['project/Pega', 'Pega'],
  ] as const) {
    const refused = async (key: string, why: RegExp, value: object) => {
      const before = text(key, profile);
      const r = await add(key, value, at);
      assert.match(String(r.err?.msg), why, `${at}: ${JSON.stringify(r)}`);
      assert.match(String(r.err?.msg), /^not changed: /);
      assert.equal(text(key, profile), before, at);
    };
    const words = { query: 'css=.b', words: { starts: 'css=.c' } };
    // No file yet: none is left behind.
    await refused('W Card', /unknown comparison word "starts"/, words);
    assert.ok((await add('Good Card', { query: 'css=.g' }, at)).ok);
    await refused('Good Card', /unknown comparison word "starts"/, words);
    await refused('W Card', /"Nothing"/, { usual: 'Nothing' });
    // A name another type goes by.
    await refused('W Card', /names two element types/, { query: 'css=.w', aliases: ['Button'] });
    // The project still reads.
    assert.ok((await call('parse', 'click the Button')).ok);
  }
});

test('every comparison word a type is offered is one it can route', async (t) => {
  const { add } = project(t);
  const { TYPE_PARTS } = await import('../element-types/index.ts');
  const offered = TYPE_PARTS.find((p) => p.key === 'words')?.keys ?? [];
  assert.ok(offered.includes('equals') && offered.includes('starts with'));
  const words = Object.fromEntries(offered.map((w) => [w, 'css=.w']));
  const set = await add('Word Card', { query: 'css=.b', words });
  assert.ok(set.ok, JSON.stringify(set));
});
