// The built-in tutorials and the scratch area (GUI plan W14, Dan t220u).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { loadRegistry } from '../cli/index.ts';
import { blockCatalog } from './ops.ts';
import { tutorials } from './tutorialops.ts';

const site = (f: string) => readFileSync(join(import.meta.dirname, 'site', f), 'utf8');
const html = site('index.html');

test('every block kind in the block catalog has its own mini tutorial; ids are unique; every step says something and points somewhere', () => {
  const all = tutorials();
  const ids = all.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, 'tutorial ids are unique');
  // The blocks the window makes itself (never in the toolbox) have their own too (Grok r2, HCR 72).
  for (const type of ['pb_master', 'pb_pwconfig', 'pb_typedef', 'pb_variant']) {
    const t = all.find((x) => x.id === `block:${type}`);
    assert.ok(t, `a tutorial for ${type}`);
    assert.equal(t.block, type);
    assert.match(site('blocks.js'), new RegExp(`B\\.Blocks\\.${type} =`), `${type} is a real block`);
    for (const s of t.steps) {
      const id = s.target?.match(/^#([\w-]+)$/)?.[1];
      assert.ok(id && html.includes(`id="${id}"`), `${type}: ${s.target} is in the window`);
    }
  }
  for (const b of blockCatalog().blocks) {
    const t = all.find((x) => x.id === `block:${b.type}`);
    assert.ok(t, `a tutorial for ${b.type}`);
    assert.equal(t.block, b.type);
    assert.ok(
      t.steps.some((s) => s.until?.scratchBlock === b.type),
      `${b.type}: the person places the block in the scratch area`,
    );
  }
  for (const t of all) {
    assert.ok(t.steps.length >= 2, t.id);
    for (const s of t.steps) {
      assert.ok(s.title && s.text.length > 20, `${t.id}: ${s.title}`);
      assert.ok(s.target, `${t.id}: ${s.title} points at a part of the window`);
      for (const k of Object.keys(s.until ?? {}))
        assert.ok(['selector', 'scratchBlock', 'scratchSentence'].includes(k), `${t.id}: until ${k}`);
    }
  }
  // The page's own copy (tutorials.js with the block catalog in one window) is the same data.
  const w: Record<string, unknown> = {};
  runInNewContext(site('blockcatalog.js'), { window: w, globalThis: w });
  runInNewContext(site('tutorials.js'), { window: w, globalThis: w });
  const page = (w.pbTutorials as { all(): { id: string }[] }).all().map((t) => t.id);
  assert.deepEqual([...page], ids);
});

test('the Workbench tutorial starts with a single click step and names each canvas part, Explorer mode and Inspector tab (P17)', () => {
  const wb = tutorials()[0];
  assert.equal(wb.id, 'workbench');
  const text = wb.steps.map((s) => s.text).join('\n');
  const click = wb.steps.findIndex((s) => s.until?.scratchSentence === '^click\\b');
  assert.ok(click > 0, 'it waits for the person to write a click step');
  assert.ok(
    wb.steps.slice(0, click).some((s) => s.until?.scratchBlock === 'pb_line'),
    'after placing one step',
  );
  // The Explorer modes and Inspector tabs as the window labels them, each named and explained.
  const labels = (list: string) =>
    [
      ...(html.match(new RegExp(`id="${list}"[\\s\\S]*?</div>`))?.[0] ?? '').matchAll(
        /role="tab"[^>]*>([^<]+)</g,
      ),
    ].map((m) => m[1].replace('&amp;', '&'));
  const modes = labels('explorer-modes');
  const itabs = labels('inspector-tabs');
  assert.deepEqual(modes, ['Tests', 'Flows', 'Data', 'Files']);
  assert.deepEqual(itabs, [
    'Page',
    'Control & Record',
    'Palette & References',
    'Types',
    'Definitions',
    'Block info',
  ]);
  for (const l of [...modes, ...itabs]) assert.ok(text.includes(`"${l}"`), `the tutorial names "${l}"`);
  assert.match(text, /tabs above it are the files you have open/);
  // The view switch's two buttons by the names the window shows (Grok r2, HCR 71).
  const views = [...html.matchAll(/id="mode-(?:steps|picture)"[^>]*>([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(views, ['Steps', 'Picture']);
  for (const v of views) assert.ok(text.includes(`"${v}"`), `the tutorial names "${v}"`);
  assert.match(text, /"Steps", which shows its blocks/);
  assert.match(text, /"Picture", which shows the page/);
  // Each Inspector tab is named in the one card that points at the Inspector's tabs.
  const inspector = wb.steps.find((s) => s.target === '#inspector-tabs')!;
  for (const l of itabs) assert.ok(inspector.text.includes(`"${l}"`), `the Inspector card names "${l}"`);
  // Every target the Workbench tutorial points at is in the window (or made by scratch.js).
  for (const s of wb.steps) {
    const id = s.target?.match(/^#([\w-]+)$/)?.[1];
    if (id === 'scratch-panel' || id === 'scratch-try') assert.match(site('scratch.js'), new RegExp(id));
    else if (id) assert.match(html, new RegExp(`id="${id}"`), s.target);
  }
});

test('the canvas tabs, Explorer modes, Steps view and Inspector tabs each carry a plain tooltip (P17, Q30)', () => {
  for (const sel of [
    /id="tabs"[^>]*title="Canvas tabs: /,
    /data-mode="tests"[^>]*title="Tests: /,
    /data-mode="data"[^>]*title="Data: /,
    /data-mode="files"[^>]*title="Files: /,
    /data-mode="flows"[^>]*title="Flows: /,
    /id="mode-steps"[^>]*title="Steps: /,
    /id="mode-picture"[^>]*title="Picture mode: /,
    /id="itab-page"[^>]*title="Page: /,
    /id="itab-control"[^>]*title="Control &amp; Record: /,
    /id="itab-refs"[^>]*title="Palette &amp; References: /,
    /id="itab-types"[^>]*title="Element types: /,
    /id="itab-defs"[^>]*title="Definitions: /,
    /id="itab-info"[^>]*title="Block info: /,
  ])
    assert.match(html, sel);
});

test('the Help menu opens the tutorials and the scratch area; its commands name real ops', async () => {
  const w: { pbCommands?: { id: string; op: string; click?: string }[] } = {};
  runInNewContext(site('commands.js'), { window: w, globalThis: w });
  const reg = await loadRegistry();
  for (const [id, op, sel] of [
    ['help.tutorial', 'tutorial.start', '#help-tutorial'],
    ['help.tutorials', 'tutorial.list', '#help-tutorials'],
    ['help.scratch', 'scratch.open', '#help-scratch'],
  ]) {
    const c = w.pbCommands?.find((x) => x.id === id);
    assert.ok(c, id);
    assert.equal(c.op, op);
    assert.equal(c.click, sel);
    assert.ok(reg.get(op), op);
    assert.match(html, new RegExp(`id="${sel.slice(1)}"`));
  }
  for (const f of ['tutorials.js', 'scratch.js', 'tutorial.js', 'tutorial.css'])
    assert.match(html, new RegExp(f.endsWith('.css') ? `href="${f}"` : `src="${f}"`));
});

test('an agent can list, start, move and stop a tutorial and use the scratch area, but no op writes a tutorial', async () => {
  const reg = await loadRegistry();
  const names = reg
    .list()
    .map((o) => o.name)
    .filter((n) => /^(tutorial|scratch)\./.test(n))
    .sort();
  assert.deepEqual(names, [
    'scratch.clear',
    'scratch.open',
    'scratch.state',
    'tutorial.back',
    'tutorial.list',
    'tutorial.next',
    'tutorial.start',
    'tutorial.state',
    'tutorial.stop',
  ]);
  assert.equal(reg.get('tutorial.list')!.tags.effect, 'read');
  for (const n of names) assert.doesNotMatch(n, /write|new|save|edit|make/);

  const sent: unknown[] = [];
  const dir = mkdtempSync(join(tmpdir(), 'pb-tut-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    writeFileSync(join(dir, 'a.spec.ts'), '// a test\n');
    execFileSync('git', ['add', '.'], { cwd: dir });
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'a'], { cwd: dir });
    const ctx = {
      mode: 'agent',
      surface: 'cli',
      verbose: false,
      cwd: dir,
      services: { collab: { gui: async (a: unknown) => (sent.push(a), { ok: true }) } },
    };
    const run = (name: string, input: Record<string, unknown> = {}) =>
      reg.get(name)!.run(input as never, ctx as never);
    const listed = (await run('tutorial.list', { kind: 'block' })) as { id: string; count: number }[];
    // One per block kind in the toolbox, and one per block the window makes itself (Grok r2, HCR 72).
    assert.equal(listed.length, blockCatalog().blocks.length + 4);
    for (const type of ['pb_master', 'pb_pwconfig', 'pb_typedef', 'pb_variant'])
      assert.ok(
        listed.some((t) => t.id === `block:${type}`),
        type,
      );
    await run('tutorial.start', { id: 'workbench' });
    await run('tutorial.start', { id: 'block:pb_line', step: 2 });
    await run('tutorial.state');
    await run('tutorial.next');
    await run('tutorial.back');
    await run('tutorial.stop');
    await run('scratch.open');
    await run('scratch.state');
    await run('scratch.clear');
    await run('scratch.open', { close: true });
    await run('gallery.open', { block: 'sb_if' });
    await run('gallery.open', { example: 'if-colon', run: true });
    await assert.rejects(async () => run('gallery.open', { example: 'nope' }), /no example "nope"/);
    assert.ok(((await run('gallery.list', { block: 'sb_query' })) as unknown[]).length >= 1);
    await assert.rejects(async () => run('tutorial.start', { id: 'nope' }), /no tutorial "nope"/);
    assert.deepEqual(sent, [
      { action: 'tutorial', start: 'workbench' },
      { action: 'tutorial', start: 'block:pb_line', step: 2 },
      { action: 'tutorial' },
      { action: 'tutorial', next: true },
      { action: 'tutorial', back: true },
      { action: 'tutorial', stop: true },
      { action: 'scratch', open: true },
      { action: 'scratch' },
      { action: 'scratch', clear: true },
      { action: 'scratch', close: true },
      { action: 'scratch', gallery: 'sb_if' },
      { action: 'scratch', example: 'if-colon', run: true },
    ]);
    // Nothing of a tutorial or the scratch area is written under the project.
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the page keeps tutorial progress and the scratch area in browser storage only; the scratch area only runs steps', () => {
  const tut = site('tutorial.js');
  const scratch = site('scratch.js');
  assert.match(tut, /localStorage\.setItem\(KEY/);
  assert.match(scratch, /localStorage\.setItem\(KEY/);
  assert.match(tut, /'pb\.tutorial\.v1'/);
  assert.match(scratch, /'pb\.scratch\.v1'/);
  // The only server calls either makes run steps on a session (Try on the page, an example played
  // from the gallery, which starts a session when none is open): no file write.
  const calls = [...`${tut}\n${scratch}`.matchAll(/pbApi\.call\('([\w.]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(calls)].sort(), ['session.list', 'session.start', 'step']);
  assert.doesNotMatch(`${tut}\n${scratch}`, /fetch\(|showModal|<dialog/);
});

test("Grok r2 (HCR 71): the tutorial card stacks above Blockly's toolbox and flyout and the play bar, below the top bar's menus", () => {
  const z = (css: string, sel: RegExp) => Number(css.match(sel)?.[1]);
  const card = z(site('tutorial.css'), /\.tutorial-card \{[^}]*?z-index: (\d+)/);
  const shell = site('shell.css');
  const topbar = z(shell, /header#topbar \{[^}]*?z-index: (\d+)/);
  const playbar = z(shell, /#play-bar \{[^}]*?z-index: (\d+)/);
  // Blockly 13 draws its toolbox at z-index 70 and its flyouts below that.
  assert.ok(card > 70, `card ${card} above the toolbox (70)`);
  assert.ok(card > playbar, `card ${card} above the play bar (${playbar})`);
  assert.ok(card < topbar, `card ${card} below the top bar's menus (${topbar})`);
});

test('Grok r2 (HCR 72): "Show me how" is in every block\'s right-click menu (a pill opens its step\'s), and in the canvas menu for the one selected block', async () => {
  const { parseHTML } = await import('linkedom');
  const { window, document } = parseHTML('<html><body></body></html>');
  const items = new Map<string, Record<string, (...a: unknown[]) => unknown> & { scopeType: string }>();
  const started: string[] = [];
  const mk = (type: string, parent: unknown = null) => ({ type, getParent: () => parent });
  const step = mk('pb_step');
  const pill = mk('pb_pill_unknown_kind', step);
  const master = mk('pb_master');
  const loose = mk('nothing_here');
  let selected: string[] = [];
  const ws = { getBlockById: (id: string) => ({ S: step, P: pill, M: master })[id] ?? null };
  Object.assign(window, {
    Blockly: {
      ContextMenuRegistry: {
        ScopeType: { BLOCK: 'block', WORKSPACE: 'workspace' },
        registry: {
          getItem: (id: string) => items.get(id) ?? null,
          register: (i: { id: string; scopeType: string }) => items.set(i.id, i as never),
        },
      },
    },
    pbSelection: { editors: new Map([['canvas', { ws, sel: { state: () => ({ ids: selected }) } }]]) },
    localStorage: { getItem: () => null, setItem: () => {} },
    innerWidth: 1000,
    innerHeight: 800,
    setTimeout: () => 0,
    setInterval: () => 0,
    clearInterval: () => {},
  });
  const ctx = Object.assign(Object.create(window), { window, document, globalThis: window });
  for (const f of ['blockcatalog.js', 'tutorials.js', 'tutorial.js']) runInNewContext(site(f), ctx);
  const tut = (window as unknown as { pbTutorial: { tutorialFor(b: unknown): string | null } }).pbTutorial;
  (window as unknown as { pbTutorial: { start: unknown } }).pbTutorial.start = (id: string) =>
    started.push(id);
  const onBlock = items.get('pb-tutorial')!;
  assert.equal(onBlock.scopeType, 'block');
  assert.equal(onBlock.displayText, 'Show me how');
  assert.equal(onBlock.preconditionFn({ block: step }), 'enabled');
  assert.equal(onBlock.preconditionFn({ block: master }), 'enabled', 'the master block has its own');
  assert.equal(tut.tutorialFor(pill), 'block:pb_step', "a part inside a step opens the step's tutorial");
  assert.equal(onBlock.preconditionFn({ block: loose }), 'hidden');
  // The canvas menu offers it for the one selected block, and hides it otherwise.
  const onCanvas = items.get('pb-tutorial-selected')!;
  assert.equal(onCanvas.scopeType, 'workspace');
  assert.equal(onCanvas.preconditionFn({}), 'hidden');
  selected = ['M'];
  assert.equal(onCanvas.preconditionFn({}), 'enabled');
  assert.match(String((onCanvas.displayText as () => string)()), /^Show me how: Master block$/);
  selected = ['S', 'M'];
  assert.equal(onCanvas.preconditionFn({}), 'hidden', 'only for one selected block');
});

// Grok r4: a card that talks about the tab strip shows it, even with no file open, and the style
// that shows it is there (an empty strip is otherwise hidden).
test('every card that talks about the tabs shows the tab strip while it is up', () => {
  for (const t of tutorials())
    for (const s of t.steps as { text: string; target?: string; show?: string[] }[])
      if (/\btabs above\b/.test(s.text)) assert.ok(s.target === '#tabs' || s.show?.includes('#tabs'), s.text);
  const css = readFileSync(join(import.meta.dirname, 'site', 'shell.css'), 'utf8');
  assert.match(css, /#tabs\.pb-tut-show:empty[^{]*\{\s*display: flex/);
  const js = readFileSync(join(import.meta.dirname, 'site', 'tutorial.js'), 'utf8');
  assert.match(js, /s\.show \?\? \[\]\) \$\(sel\)\?\.classList\.add\('pb-tut-show'\)/);
});
