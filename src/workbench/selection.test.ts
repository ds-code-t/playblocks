import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { loadRegistry, main } from '../cli/index.ts';

type Sel = {
  click(id: string, m?: { shift?: boolean; toggle?: boolean }, who?: string): State;
  set(ids: string[], who?: string): State;
  add(ids: string[], who?: string): State;
  toggle(id: string, who?: string): State;
  range(a: string, b: string, who?: string, keep?: boolean): State;
  clear(who?: string): State;
  highlight(ids: string[]): State;
  prune(exists: (id: string) => boolean): void;
  state(): State;
  onChange(f: (who: string) => void): void;
};
type State = { ids: string[]; anchor: string | null; by: Record<string, string>; highlights: string[] };

function model(order: string[]): Sel {
  const ctx = { window: {} as { pbSelection?: { createSelection(o: () => string[]): Sel } }, document: {} };
  runInNewContext(readFileSync(join(import.meta.dirname, 'site', 'selection.js'), 'utf8'), {
    ...ctx,
    globalThis: ctx.window,
  });
  return ctx.window.pbSelection!.createSelection(() => order);
}
const plain = (s: State) => JSON.parse(JSON.stringify(s)) as State;

// File order: a test (t) holding steps s1..s4, s2 holding nested n1, n2 (nested blocks follow their parent).
const ORDER = ['t', 's1', 's2', 'n1', 'n2', 's3', 's4'];

test('click selects one; Shift+click a range in file order, nested blocks included; Ctrl+click toggles (Dan t222u)', () => {
  const sel = model(ORDER);
  assert.deepEqual(plain(sel.click('s1')).ids, ['s1']);
  const range = plain(sel.click('s3', { shift: true }));
  assert.deepEqual(range.ids, ['s1', 's2', 'n1', 'n2', 's3'], 'the range takes the nested blocks inside it');
  assert.equal(range.anchor, 's1', 'the anchor stays where the range started');
  assert.deepEqual(plain(sel.click('n1', { toggle: true })).ids, ['s1', 's2', 'n2', 's3']);
  assert.deepEqual(plain(sel.click('s4', { toggle: true })).ids, ['s1', 's2', 'n2', 's3', 's4']);
  // A range backwards from the anchor.
  sel.click('s4');
  assert.deepEqual(plain(sel.click('s2', { shift: true })).ids, ['s2', 'n1', 'n2', 's3', 's4']);
});

test('who selected each block is kept; the agent highlight never changes the selection; deleted blocks drop out', () => {
  const sel = model(ORDER);
  const seen: string[] = [];
  sel.onChange((who) => seen.push(who));
  sel.set(['s1'], 'person');
  sel.add(['s3'], 'agent');
  const st = plain(sel.state());
  assert.deepEqual(st.by, { s1: 'person', s3: 'agent' });
  assert.equal(st.anchor, 's3');
  sel.highlight(['s4']);
  assert.deepEqual(plain(sel.state()).ids, ['s1', 's3'], 'highlight leaves the selection alone');
  assert.deepEqual(plain(sel.state()).highlights, ['s4']);
  sel.prune((id) => id !== 's3' && id !== 's4');
  assert.deepEqual(plain(sel.state()), { ids: ['s1'], anchor: 's1', by: { s1: 'person' }, highlights: [] });
  sel.clear('agent');
  assert.deepEqual(plain(sel.state()).ids, []);
  assert.deepEqual(seen, ['person', 'agent', 'agent', 'person', 'agent']);
});

test('the selection ops hand the page what was asked (wb.select, wb.highlight, wb.menu, wb.dialog, wb.add, wb.layout --follow, wb.search --clear)', async () => {
  const reg = await loadRegistry();
  const sent: unknown[] = [];
  const logged: unknown[] = [];
  const collab = {
    gui: async (a: unknown) => (sent.push(a), { ok: true }),
    log: (type: string, data: unknown) => logged.push({ type, data }),
    guiState: {},
  };
  const ctx = { mode: 'agent', surface: 'cli', verbose: false, cwd: tmpdir(), services: { collab } };
  const run = (name: string, input: Record<string, unknown>) =>
    reg
      .list()
      .find((o) => o.name === name)!
      .run(input as never, ctx as never);
  await run('wb.select', { block: '#2', range: true });
  await run('wb.select', { blocks: ['open the page', '#3'], add: true, editor: 'definition' });
  await run('wb.select', { clear: true });
  await run('wb.highlight', { blocks: ['#1'] });
  await run('wb.menu', { open: 'view' });
  await run('wb.menu', { close: true });
  await run('wb.dialog', { close: 'all' });
  await run('wb.add', { type: 'pb_if' });
  await run('wb.layout', { follow: true });
  await run('wb.search', { clear: true });
  assert.deepEqual(sent, [
    { action: 'select', block: '#2', range: true },
    { action: 'select', blocks: ['open the page', '#3'], add: true, editor: 'definition' },
    { action: 'select', clear: true },
    { action: 'highlight', blocks: ['#1'] },
    { action: 'menu', open: 'view' },
    { action: 'menu', close: true },
    { action: 'dialog', close: 'all' },
    { action: 'blocks', add: 'pb_if' },
    { action: 'layout', follow: true },
    { action: 'search', clear: true },
  ]);
  await assert.rejects(async () => run('wb.add', { type: 'pb_nothing' }), /no block kind pb_nothing/);
  await assert.rejects(async () => run('wb.select', {}), /needs a block/);
  // A selection the person changed reaches waiting agents as an event.
  await run('wb.report', {
    state: { file: 'a.spec.ts' },
    event: { type: 'selection', editor: 'canvas', count: 2 },
  });
  assert.deepEqual(logged, [{ type: 'selection', data: { editor: 'canvas', count: 2 } }]);
});

test('defs.tree lists what built-in profiles hold and --find matches it (G7); wb.blocks finds the block that holds a verb (G8)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-g7-'));
  try {
    const run = async (...a: string[]) => {
      const e = await main(a, { out: () => {}, cwd: dir, env: {} });
      assert.ok(e.ok, JSON.stringify(e));
      return (e.items as unknown[])[0] as Record<string, unknown>;
    };
    const pointers = async (...a: string[]) =>
      ((await run(...a)).nodes as { pointer: string }[]).map((n) => n.pointer);
    assert.ok((await pointers('defs.tree', 'builtin/global')).includes('builtin/global/types'));
    assert.ok((await pointers('defs.tree', 'builtin/global/types')).includes('builtin/global/types/button'));
    assert.deepEqual(await pointers('defs.tree', 'builtin/global/browser/pega/types'), [
      'builtin/global/browser/pega/types/field',
      'builtin/global/browser/pega/types/section',
    ]);
    assert.ok((await pointers('defs.tree', '--find', 'button')).includes('builtin/global/types/button'));
    const blocks = await run('wb.blocks', 'click');
    const phrase = (blocks.blocks as { type: string; why?: string }[]).find((b) => b.type === 'pb_phrase');
    assert.match(String(phrase?.why), /"click" is a verb/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
