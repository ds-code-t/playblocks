import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { loadRegistry, main } from '../cli/index.ts';

const site = (f: string) => readFileSync(join(import.meta.dirname, 'site', f), 'utf8');

test('every Workbench command names an op that exists (W1: one command registry)', async () => {
  const ctx = { window: {} as { pbCommands?: { id: string; op?: string }[] } };
  runInNewContext(site('commands.js'), ctx);
  const commands = [...ctx.window.pbCommands!];
  assert.ok(commands.length > 20);
  const reg = await loadRegistry();
  const names = new Set(reg.list().map((o) => o.name));
  const missing = commands.filter((c) => c.op && !names.has(c.op)).map((c) => `${c.id} → ${c.op}`);
  assert.deepEqual(missing, []);
  assert.equal(new Set(commands.map((c) => c.id)).size, commands.length, 'command ids are unique');
});

test('the block menu and the toolbox read one catalog, every block in a group (W2)', () => {
  const ctx = {
    window: {} as {
      pbBlockCatalog?: { groups: { id: string }[]; blocks: { type: string; group: string }[] };
    },
  };
  runInNewContext(site('blockcatalog.js'), { ...ctx, globalThis: ctx.window });
  const cat = ctx.window.pbBlockCatalog!;
  const groups = new Set(cat.groups.map((g) => g.id));
  assert.deepEqual([...cat.blocks.filter((b) => !groups.has(b.group)).map((b) => b.type)], []);
  assert.equal(new Set(cat.blocks.map((b) => b.type)).size, cat.blocks.length);
});

test('project.search finds tests, data keys and values, and files; keys.write reaches nested data files (W3, W4)', async () => {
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

test('defs.tree reads the Definitions tree with marks; defs.usage counts what an original reaches; profile.new makes a profile (W6)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-defs-'));
  try {
    mkdirSync(join(dir, 'profiles', 'Pega'), { recursive: true });
    writeFileSync(
      join(dir, 'profiles', 'Pega', 'types.selectors.yaml'),
      'categories:\n  Thing: css=.thing\n  Button: css=.act\n',
    );
    const run = async (...a: string[]) => {
      const e = await main(a, { out: () => {}, cwd: dir, env: {} });
      assert.ok(e.ok, JSON.stringify(e));
      return (e.items as Record<string, unknown>[])[0] as {
        nodes: { name: string; pointer: string; mark?: string; readOnly?: string }[];
      };
    };
    assert.deepEqual(
      (await run('defs.tree')).nodes.map((n) => n.pointer),
      ['master', 'grammar', 'builtin', 'profiles', 'project'],
    );
    const types = (await run('defs.tree', 'defs:profiles/Pega/types')).nodes;
    assert.deepEqual(
      types.map((n) => `${n.name} ${n.mark}`),
      ['button overrides', 'thing own'],
      'own and overriding only, by default',
    );
    assert.ok((await run('defs.tree', 'profiles/Pega/types', '--inherited')).nodes.length > types.length);
    await run('profile.grammar', 'Pega', '--action', 'remove', '--key', 'near');
    await run(
      'profile.grammar',
      'Pega',
      '--action',
      'meaning',
      '--key',
      'acting:verify',
      '--value',
      '{"soft":false}',
    );
    assert.deepEqual(
      (await run('defs.tree', 'profiles/Pega/words')).nodes.map((n) => `${n.name} ${n.mark}`),
      ['near removed', 'acting:verify overrides'],
    );
    assert.ok(
      (await run('defs.tree', 'grammar/action-verb')).nodes.some(
        (n) => n.name === 'click' && n.mark === 'locked',
      ),
    );
    assert.ok(
      (await run('defs.tree', '--find', 'thing')).nodes.some(
        (n) => n.pointer === 'profiles/Pega/types/thing',
      ),
    );
    await run('profile.new', 'Pega/Claims');
    assert.ok(
      (await run('defs.tree', 'profiles/Pega')).nodes.some((n) => n.pointer === 'profiles/Pega/Claims'),
    );
    const usage = (await run('defs.usage', 'profiles/Pega/types/Thing')) as unknown as { profiles: string[] };
    assert.ok(usage.profiles.includes('Pega'));
    const bad = await main(['profile.new', '../x'], { out: () => {}, cwd: dir, env: {} });
    assert.equal(bad.ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the top bar and its menus are drawn above Blockly's toolbox (Grok GUI finding 9)", () => {
  const css = readFileSync(join(import.meta.dirname, 'site', 'shell.css'), 'utf8');
  const top = /header#topbar\s*\{[^}]*z-index:\s*(\d+)/.exec(css);
  assert.ok(top, 'the top bar sets its own stacking level');
  // Blockly's toolbox is z-index 70 and its flyout 20: a menu that opens over the canvas must win.
  assert.ok(Number(top[1]) > 70, `top bar z-index ${top[1]} must be above 70`);
});

test('no empty sandboxed frame is made at load; picture.js makes each frame when first used (Grok GUI finding 4)', () => {
  const html = readFileSync(join(import.meta.dirname, 'site', 'index.html'), 'utf8');
  assert.deepEqual(html.match(/<iframe[^>]*sandbox/g) ?? [], []);
  for (const id of ['pic-frame', 'run-saved', 'run-live'])
    assert.match(html, new RegExp(`data-frame-slot="${id}"`), `${id} keeps its place`);
  const js = readFileSync(join(import.meta.dirname, 'site', 'picture.js'), 'utf8');
  assert.match(js, /FRAMES = new Set\(\['#pic-frame', '#run-saved', '#run-live'\]\)/);
});

test("an element type saved without a profile shows under the project's own definitions (Grok GUI finding 6)", async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-defsproj-'));
  try {
    const run = async (...a: string[]) => {
      const e = await main(a, { out: () => {}, cwd: dir, env: {} });
      assert.ok(e.ok, JSON.stringify(e));
      return (e.items as Record<string, unknown>[])[0] as {
        nodes: { name: string; pointer: string; mark?: string }[];
      };
    };
    await run(
      'categories.set',
      'Picker',
      '--variants',
      JSON.stringify([{ ref: 'picker/searchable' }, { name: 'searchable', find: 'css=.search-pick' }]),
    );
    assert.ok((await run('defs.tree')).nodes.some((n) => n.pointer === 'project'));
    assert.deepEqual(
      (await run('defs.tree', 'project/types')).nodes.map((n) => `${n.name} ${n.mark}`),
      ['picker own'],
    );
    assert.deepEqual(
      (await run('defs.tree', 'project/types/picker')).nodes.map((n) => n.name),
      ['picker/searchable', 'searchable'],
    );
    assert.ok(
      (await run('defs.tree', '--find', 'Picker')).nodes.some((n) => n.pointer === 'project/types/picker'),
    );
    // Grok r2 (Fix 6 not done): the Workbench reads every level with --counts and --inherited; the
    // project's own node failed there with 'no profile folder ""', so it never expanded.
    for (const at of ['project', 'project/types', 'project/types/picker'])
      assert.ok((await run('defs.tree', at, '--counts', '--inherited')).nodes.length, at);
    assert.deepEqual(
      (await run('defs.tree', 'project', '--counts')).nodes.map((n) => n.pointer),
      ['project/types', 'project/valuetypes'],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the pill editor is a magnifier: no dialog, no OK or Cancel, no Kind or Value label (Dan, voice, 3:40 PM)', () => {
  const html = readFileSync(join(import.meta.dirname, 'site', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /id="pill-dialog"/);
  assert.match(html, /id="pill-magnifier"[^>]*hidden/);
  const js = readFileSync(join(import.meta.dirname, 'site', 'app.js'), 'utf8');
  const body = js.slice(js.indexOf('function editPill(block)'), js.indexOf("$('#pill-kind')?.focus();"));
  assert.doesNotMatch(body, /showModal|pill-ok|<label>Kind|<label>Value|<h3>Value/);
  assert.match(body, /aria-label="Kind"/);
  assert.match(body, /Blockly\.Events\.setGroup\(group\)/, 'one undo step for the whole visit');
});
