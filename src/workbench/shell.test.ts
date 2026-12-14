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
