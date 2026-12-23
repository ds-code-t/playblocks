import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn } from '../../scripts/testkit.ts';
import { parseHTML } from 'linkedom';
import { loadRegistry, main } from '../cli/index.ts';
import { blockCatalog, COMMANDS, MENUS } from './tables.ts';

test('every Workbench command names an op that exists (one command registry)', async () => {
  const commands = COMMANDS;
  assert.ok(commands.length > 20);
  const reg = await loadRegistry();
  const names = new Set(reg.list().map((o) => o.name));
  const missing = commands.filter((c) => c.op && !names.has(c.op)).map((c) => `${c.id} → ${c.op}`);
  assert.deepEqual(missing, []);
  assert.equal(new Set(commands.map((c) => c.id)).size, commands.length, 'command ids are unique');
});

test('the bar has the menus the program names, each with the commands the program lists in it', () => {
  const page = readFileSync(join(import.meta.dirname, 'site', 'index.html'), 'utf8');
  const { document } = parseHTML(page);
  const menus = [...document.querySelectorAll('#menubar .menu')];
  assert.deepEqual(
    menus.map((m) => m.querySelector('.menu-btn')?.textContent),
    MENUS,
  );
  for (const m of menus)
    for (const item of m.querySelectorAll('.menu-list [role=menuitem]')) {
      const c = COMMANDS.find(
        (x) => x.id === item.getAttribute('data-command') || (x.click && item.matches(x.click)),
      );
      if (c) assert.equal(c.menu, m.querySelector('.menu-btn')?.textContent, c.id);
    }
  // Each control a command clicks is on the page.
  for (const c of COMMANDS) if (c.click) assert.ok(document.querySelector(c.click), `${c.id}: ${c.click}`);
});

test('the block menu and the toolbox read one catalog, every block in a group', () => {
  const cat = blockCatalog();
  const groups = new Set(cat.groups.map((g) => g.id));
  assert.deepEqual([...cat.blocks.filter((b) => !groups.has(b.group)).map((b) => b.type)], []);
  assert.equal(new Set(cat.blocks.map((b) => b.type)).size, cat.blocks.length);
});

test('project.search finds tests, data keys and values, and files; keys.write reaches nested data files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-search-'));
  try {
    mkdirSync(join(dir, 'tests'));
    mkdirSync(join(dir, 'data', 'users'), { recursive: true });
    writeFileSync(
      join(dir, 'tests', 'shop.spec.ts'),
      "import { test } from '@playwright/test';\ntest('checkout works', async () => {});\n",
    );
    writeFileSync(join(dir, 'data', 'users', 'alice.yaml'), '# who\nname: Alice\nage: 3\n');
    const run = async (...a: string[]) => {
      const e = await main(a, { out: () => {}, cwd: dir, env: {} });
      assert.ok(e.ok, JSON.stringify(e));
      return e.items as Record<string, unknown>[];
    };
    assert.deepEqual(await run('project.search', 'checkout'), [
      { kind: 'test', file: 'tests/shop.spec.ts', label: 'checkout works', line: 2 },
    ]);
    const ali = await run('project.search', 'ali');
    assert.deepEqual(
      ali.map((h) => `${h.kind} ${h.label}`),
      ['file alice.yaml', 'data name'],
      'a name that starts with the text comes first',
    );
    assert.deepEqual(await run('project.search', 'ali', '--kind', 'file'), [ali[0]]);
    await run('keys.write', 'users.alice.age', '4');
    assert.equal(
      readFileSync(join(dir, 'data', 'users', 'alice.yaml'), 'utf8'),
      '# who\nname: Alice\nage: 4\n',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the window ops hand the page exactly what was asked (wb.layout, wb.command, wb.explorer, wb.search, wb.tab)', async () => {
  const reg = await loadRegistry();
  const sent: unknown[] = [];
  const ctx = {
    mode: 'agent',
    surface: 'cli',
    verbose: false,
    cwd: tmpdir(),
    services: { collab: { gui: async (a: unknown) => (sent.push(a), { ok: true }) } },
  };
  const run = (name: string, input: Record<string, unknown>) =>
    reg
      .list()
      .find((o) => o.name === name)!
      .run(input as never, ctx as never);
  await run('wb.search', { q: 'checkout', scopes: ['tests'], open: 2 });
  await run('wb.tab', { close: 'tests/a.spec.ts' });
  await run('wb.explorer', { mode: 'data', reveal: 'data:users/alice' });
  assert.deepEqual(sent, [
    { action: 'search', q: 'checkout', scopes: ['tests'], open: 2 },
    { action: 'tab', close: 'tests/a.spec.ts' },
    { action: 'explorer', mode: 'data', reveal: 'data:users/alice' },
  ]);
});

test('defs.tree is the registry as profile > kind > entry, each entry with its file and mark; defs.add writes it a file of its own; defs.usage counts what an entry reaches', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-defs-'));
  try {
    await main(['profile.new', 'Pega'], { out: () => {}, cwd: dir, env: {} });
    defineIn(dir, 'element type', 'Gadget', { query: 'css=.gadget' }, 'Pega');
    defineIn(dir, 'element type', 'Button', { query: 'css=.act' }, 'Pega');
    type Node = {
      name: string;
      pointer: string;
      kind: string;
      mark?: string;
      file?: string;
      from?: string;
      counts?: { own: number; overriding: number; inherited: number };
    };
    const run = async (...a: string[]) => {
      const e = await main(a, { out: () => {}, cwd: dir, env: {} });
      assert.ok(e.ok, JSON.stringify(e));
      return (e.items as Record<string, unknown>[])[0] as { nodes: Node[]; file?: string; via?: string };
    };
    assert.deepEqual(
      (await run('defs.tree')).nodes.map((n) => n.pointer),
      ['PlayBlocks', 'project'],
    );
    // The project: its kinds with counts, then its profiles, then a way to make one.
    const project = (await run('defs.tree', 'project')).nodes;
    const typeGroup = project.find((n) => n.pointer === 'project/type');
    assert.equal(typeGroup?.kind, 'group');
    assert.ok(typeGroup.counts!.inherited > 10);
    assert.ok(project.some((n) => n.pointer === 'project/Pega' && n.kind === 'profile'));
    assert.equal(project.at(-1)?.kind, 'new');
    // A profile's own and overriding entries, each with the file that defines it.
    const types = (await run('defs.tree', 'defs:project/Pega/type')).nodes;
    assert.deepEqual(
      types.map((n) => `${n.name} ${n.mark} ${n.file}`),
      [
        'Button overrides profiles/Pega/element-types/button.ts',
        'Gadget own profiles/Pega/element-types/gadget.ts',
      ],
      'own and overriding only, by default',
    );
    const all = (await run('defs.tree', 'project/Pega/type', '--inherited')).nodes;
    assert.ok(all.length > types.length);
    assert.ok(
      all.some(
        (n) => n.mark === 'locked' && n.from === 'PlayBlocks' && n.file === 'src/element-types/catalog.ts',
      ),
    );
    // PlayBlocks' own entries are locked, with the source file that ships them.
    const verbs = (await run('defs.tree', 'PlayBlocks/verb')).nodes;
    assert.ok(
      verbs.some(
        (n) => n.name === 'click' && n.mark === 'locked' && n.file === 'src/backbone/definitions.ts',
      ),
    );
    // A word taken out shows where it is taken out.
    await run('defs.change', 'project/Pega/relation/near', '--action', 'off');
    assert.deepEqual(
      (await run('defs.tree', 'project/Pega/relation')).nodes.map((n) => `${n.name} ${n.mark}`),
      ['near removed'],
    );
    // Adding writes a file of its own, but for the kinds that are kept elsewhere.
    const added = await run(
      'defs.add',
      'project/Pega',
      '--kind',
      'state',
      '--key',
      'archived',
      '--value',
      '{"about":"Moved to the archive.","example":"ensure the \\"Case\\" Row is archived"}',
    );
    assert.deepEqual([added.via, added.file], ['its own file', 'profiles/Pega/states/archived.ts']);
    assert.deepEqual(
      (await run('defs.tree', 'project/Pega/state')).nodes.map((n) => `${n.name} ${n.mark} ${n.file}`),
      ['archived own profiles/Pega/states/archived.ts'],
    );
    const vt = await run(
      'defs.add',
      'project',
      '--kind',
      'value type',
      '--key',
      'ticket',
      '--value',
      '{"writings":["T-[0-9]+"]}',
    );
    assert.deepEqual([vt.via, vt.file], ['its own file', 'profiles/default/value-types/ticket.ts']);
    const st = await run(
      'defs.add',
      'project/Pega',
      '--kind',
      'setting',
      '--key',
      'waitTime',
      '--value',
      '{"value":5000}',
    );
    assert.deepEqual([st.via, st.file], ['settings.set', 'profiles/Pega/profile.ts']);
    assert.match(readFileSync(join(dir, 'profiles', 'Pega', 'profile.ts'), 'utf8'), /waitTime: 5000/);
    const ty = await run(
      'defs.add',
      'project',
      '--kind',
      'element type',
      '--key',
      'Gizmo',
      '--value',
      '{"query":"css=.gizmo"}',
    );
    assert.equal(ty.via, 'its own file');
    assert.deepEqual(
      (await run('defs.tree', 'project/type')).nodes.map((n) => `${n.name} ${n.mark} ${n.file}`),
      ['Gizmo own profiles/default/element-types/gizmo.ts'],
    );
    const refused = await main(['defs.add', 'PlayBlocks', '--kind', 'verb', '--key', 'zap'], {
      out: () => {},
      cwd: dir,
      env: {},
    });
    assert.equal(refused.ok, false, 'PlayBlocks is read only');
    // Finding names every entry whose key holds the text, where it is defined.
    assert.ok(
      (await run('defs.tree', '--find', 'gadget')).nodes.some(
        (n) => n.pointer === 'project/Pega/type/Gadget',
      ),
    );
    await run('profile.new', 'Pega/Claims');
    assert.ok(
      (await run('defs.tree', 'project/Pega')).nodes.some((n) => n.pointer === 'project/Pega/Claims'),
    );
    const usage = (await run('defs.usage', 'project/Pega/type/Gadget')) as unknown as { profiles: string[] };
    assert.deepEqual(usage.profiles, ['Pega', 'Pega/Claims']);
    const bad = await main(['profile.new', '../x'], { out: () => {}, cwd: dir, env: {} });
    assert.equal(bad.ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the top bar and its menus are drawn above Blockly's toolbox", () => {
  const css = readFileSync(join(import.meta.dirname, 'site', 'shell.css'), 'utf8');
  const top = /header#topbar\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
  assert.ok(top, 'the top bar sets its own stacking level');
  // Blockly's toolbox is z-index 70 and its flyout 20: a menu that opens over the canvas must win.
  assert.ok(Number(top[1]) > 70, `top bar z-index ${top[1]} must be above 70`);
});

test('no empty sandboxed frame is made at load: the flip book draws one when there is a page to show', () => {
  const html = readFileSync(join(import.meta.dirname, 'site', 'index.html'), 'utf8');
  assert.deepEqual(html.match(/<iframe[^>]*sandbox/g) ?? [], []);
});

test("an element type saved without a profile is the project's own, with its file; its variants open with it in its editor", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-defsproj-'));
  try {
    const run = async (...a: string[]) => {
      const e = await main(a, { out: () => {}, cwd: dir, env: {} });
      assert.ok(e.ok, JSON.stringify(e));
      return (e.items as Record<string, unknown>[])[0] as {
        nodes: { name: string; pointer: string; mark?: string; file?: string; expandable?: boolean }[];
      };
    };
    await run(
      'defs.add',
      'project',
      '--kind',
      'element type',
      '--key',
      'Picker',
      '--value',
      JSON.stringify({
        variants: [{ ref: 'picker/searchable' }, { name: 'searchable', query: 'css=.search-pick' }],
      }),
    );
    const own = (await run('defs.tree', 'project/type')).nodes;
    assert.deepEqual(
      own.map((n) => `${n.name} ${n.mark} ${n.file}`),
      ['Picker own profiles/default/element-types/picker.ts'],
    );
    assert.equal(own[0].expandable, false, 'an entry is a leaf: its variants are in its editor');
    assert.ok(
      (await run('defs.tree', '--find', 'Picker')).nodes.some((n) => n.pointer === 'project/type/Picker'),
    );
    for (const at of ['project', 'project/type', 'PlayBlocks', 'PlayBlocks/type'])
      assert.ok((await run('defs.tree', at, '--inherited')).nodes.length, at);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the value picker is a magnifier: no dialog, no OK or Cancel, no Kind or Value label', () => {
  const html = readFileSync(join(import.meta.dirname, 'site', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /id="pill-dialog"/);
  assert.match(html, /id="pill-magnifier"[^>]*hidden/);
  const js = readFileSync(join(import.meta.dirname, 'site', 'app.js'), 'utf8');
  const body = js.slice(js.indexOf('function editReference(block'), js.indexOf("$('#pill-kind')?.focus();"));
  assert.doesNotMatch(body, /showModal|pill-ok|<label>Kind|<label>Value|<h3>Value/);
  assert.match(body, /aria-label="Kind"/);
  assert.match(body, /Blockly\.Events\.setGroup\(group\)/, 'one undo step for the whole visit');
});
