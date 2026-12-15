import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { loadRegistry } from '../cli/index.ts';
import { checkWbTarget, isWbTarget, resetHeld, splitPlacements } from './wbguide.ts';

// W12 (plan 9.5) and the marks on the Workbench's own components (Dan, 2026-12-14, 5:29, 5:31 and
// 5:33 PM): wb.mark, wb.unmark, guide.place with wb: targets, ask --near, point --in workbench; and
// W13 (plan 4.7): the Chat panel floats, docks and anchors. Run on a small page with a stand-in Blockly.
const site = (f: string) => readFileSync(join(import.meta.dirname, 'site', f), 'utf8');
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function page() {
  const { window, document } = parseHTML(`<html><body>
    <div id="layout"><div id="explorer"><div data-mode="data" role="tree"><li role="treeitem" data-path='["users","admin"]'><span class="name">admin</span></li></div></div>
    <button id="save">Save</button><button data-command="view.chat" aria-label="Chat">💬</button><button id="gone" data-command="view.gone"></button>
    <section id="chat-panel"><div class="panel-head"><h2>Chat</h2><button id="chat-unpin" hidden></button><button id="chat-dock" hidden></button></div></section></div>
    <p id="status"></p>
    <svg><g id="b1"></g><g id="b2"></g><g id="p1"></g><g id="d1"></g></svg>
  </body></html>`);
  const hidden = new Set(['gone']);
  const proto = Object.getPrototypeOf(document.body);
  const ElementProto = Object.getPrototypeOf(proto);
  for (const P of [proto, ElementProto, Object.getPrototypeOf(document.querySelector('g'))])
    P.getBoundingClientRect = function (this: { id: string }) {
      if (hidden.has(this.id))
        return { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, bottom: 0, right: 0 };
      return { x: 100, y: 100, width: 80, height: 20, top: 100, left: 100, bottom: 120, right: 180 };
    };
  const mk = (id: string, type: string, el: string, text: string) => ({
    id,
    type,
    inputList: [],
    getSvgRoot: () => document.querySelector(el),
    toString: () => text,
    isCollapsed: () => false,
    getChildren: () => [],
  });
  const step = mk('S1', 'pb_phrase', '#b1', 'open the page');
  const step2 = mk('S2', 'pb_phrase', '#b2', 'click "Pay"');
  const pill = { ...mk('P1', 'pb_pill', '#p1', '"people"'), outputConnection: {} };
  const def = mk('D1', 'pb_phrase', '#d1', 'a word');
  const centred: string[] = [];
  const ws = {
    isFlyout: false,
    options: {},
    getAllBlocks: () => [step, step2, pill],
    getTopBlocks: () => [step],
    getBlockById: (id: string) => [step, step2, pill].find((b) => b.id === id) ?? null,
    addChangeListener: () => {},
    centerOnBlock: (id: string) => centred.push(id),
  };
  const dws = { ...ws, getAllBlocks: () => [def], getBlockById: (id: string) => (id === 'D1' ? def : null) };
  const sel = { state: () => ({ ids: ['S2'] }) };
  const layout: Record<string, unknown> = { chat: { size: 240, collapsed: false } };
  const shellListeners: (() => void)[] = [];
  Object.assign(window, {
    pbWorkspace: ws,
    pbSelection: {
      editors: new Map([
        ['canvas', { ws, sel }],
        ['definition', { ws: dws, sel }],
      ]),
    },
    pbFindBlock: (spec: string, w = ws) => {
      const all = w.getAllBlocks().filter((b) => !('outputConnection' in b));
      const n = /^#(\d+)$/.exec(spec);
      const b = n ? all[Number(n[1]) - 1] : all.find((x) => x.toString().includes(spec));
      if (!b) throw new Error(`no block says "${spec}"`);
      return b;
    },
    pbCommands: [{ id: 'file.save', click: '#save' }, { id: 'view.chat' }],
    pbExplorer: {
      drive: async (e: { reveal: string }) => {
        (document.querySelector('[role=treeitem]') as unknown as { focus(): void }).focus();
        return e;
      },
    },
    pbShell: {
      state: () => plain(layout),
      set: (p: { chat?: Record<string, unknown> }) => {
        Object.assign(layout.chat as object, p.chat);
        for (const f of shellListeners) f();
      },
      onChange: (f: () => void) => shellListeners.push(f),
      reveal: (el: { id: string }) => hidden.delete(el.id),
    },
    Blockly: { Workspace: { getAll: () => [ws, dws] }, Events: {} },
    innerWidth: 1000,
    innerHeight: 800,
    getComputedStyle: () => ({ visibility: 'visible', display: 'block' }),
    requestAnimationFrame: (f: () => void) => {
      f();
      return 1;
    },
    cancelAnimationFrame: () => {},
    setTimeout: (f: () => void) => f(),
    clearTimeout: () => {},
  });
  const ctx = Object.assign(Object.create(window), { window, document });
  for (const f of ['surfacesnap.js', 'wbguide.js', 'chatfloat.js']) runInNewContext(site(f), ctx);
  type Guide = {
    drive(e: object): Promise<Record<string, unknown> & { placed?: Record<string, unknown>[] }>;
    list(): Record<string, unknown>[];
    names(): string[];
    targetOf(n: unknown): Record<string, unknown> | null;
  };
  return {
    window: window as unknown as {
      pbGuide: Guide;
      pbChatFloat: {
        placeNear(r: object, w: number, h: number, vw: number, vh: number): Record<string, number | string>;
      };
    },
    document,
    hidden,
    centred,
    layout,
  };
}

test('wb: targets are checked and split from page targets (guide.place in the Workbench window, W12)', () => {
  assert.ok(isWbTarget('wb:block:#2'));
  assert.ok(!isWbTarget('e3'));
  for (const t of [
    'wb:block:#2',
    'wb:selection',
    'wb:defs:words/verbs',
    'wb:data:users',
    'wb:file:a.ts',
    'wb:control:file.save',
  ])
    checkWbTarget(t);
  assert.throws(() => checkWbTarget('wb:somewhere'), /not a Workbench target/);
  const { wb, page } = splitPlacements([
    { kind: 'highlight', target: 'wb:block:#1' },
    { kind: 'label', target: 'e4', text: 'here' },
    { kind: 'checklist', items: ['a'] },
  ]);
  assert.deepEqual(
    wb.map((x) => x.target),
    ['wb:block:#1'],
  );
  assert.equal(page.length, 2, 'a checklist stays with the page when the batch has page targets');
  assert.equal(
    splitPlacements([{ kind: 'checklist' }, { kind: 'badge', target: 'wb:control:file.save' }]).wb.length,
    2,
  );
});

test('guide.place, guide.clear, guide.list, ask --near and point --in workbench reach the window; wb.mark and wb.unmark send a name and a style', async () => {
  const reg = await loadRegistry();
  const sent: Record<string, unknown>[] = [];
  const collab = {
    gui: async (a: Record<string, unknown>) => {
      sent.push(a);
      if (a.place)
        return { placed: (a.place as object[]).map((_, i) => ({ id: `wp${i + 1}`, kind: 'highlight' })) };
      if (a.list) return [{ id: 'wp1', kind: 'highlight', in: 'workbench', visible: true }];
      return { ok: true };
    },
    log: () => {},
    say: async () => {},
    ask: () => ({ id: 'q1', answer: Promise.resolve('Yes') }),
    guiState: {},
  };
  resetHeld(collab as never);
  const ctx = {
    mode: 'agent',
    surface: 'cli',
    verbose: false,
    cwd: tmpdir(),
    services: { collab, sessions: { sessions: new Map() } },
  };
  const run = (name: string, input: Record<string, unknown>) =>
    reg
      .list()
      .find((o) => o.name === name)!
      .run(input as never, ctx as never) as Promise<Record<string, unknown>>;
  // Only Workbench targets: no page session is needed.
  const r = await run('guide.place', { items: [{ kind: 'highlight', target: 'wb:block:#2' }] });
  assert.deepEqual(r, { placed: [{ id: 'wp1', kind: 'highlight', in: 'workbench' }] });
  await assert.rejects(
    run('guide.place', { items: [{ kind: 'glow', target: 'wb:block:#2' }] }),
    /unknown placement/,
  );
  assert.deepEqual(await run('guide.list', {}), [
    { id: 'wp1', kind: 'highlight', in: 'workbench', visible: true },
  ]);
  assert.deepEqual(await run('guide.clear', {}), { cleared: true });
  assert.deepEqual(
    await run('ask', { text: 'This one?', choices: ['Yes', 'No'], near: 'wb:control:file.save' }),
    {
      id: 'q1',
      card: { ok: true },
    },
  );
  await run('point', { in: 'workbench', prompt: 'Click the block', timeout: 1000 });
  await run('wb.mark', { target: 'block:S1', style: 'warn', note: 'Check this', id: 'w1', reveal: true });
  await run('wb.unmark', { id: 'w1' });
  await run('wb.unmark', { all: true });
  await assert.rejects(async () => run('wb.unmark', {}), /wb.unmark <id>/);
  assert.deepEqual(plain(sent), [
    { action: 'guide', place: [{ kind: 'highlight', target: 'wb:block:#2' }], replace: false },
    { action: 'guide', list: true },
    { action: 'guide', clear: true },
    {
      action: 'guide',
      card: { qid: 'q1', near: 'wb:control:file.save', text: 'This one?', choices: ['Yes', 'No'] },
    },
    { action: 'guide', point: 'Click the block' },
    {
      action: 'guide',
      mark: { target: 'block:S1', style: 'warn', note: 'Check this', id: 'w1', reveal: true },
    },
    { action: 'guide', unmark: { id: 'w1' } },
    { action: 'guide', unmark: { all: true } },
  ]);
});

test('a mark styles the real component with a class and a word, every block reachable, and comes off cleanly', async () => {
  const { window, document, hidden, centred } = page();
  const g = window.pbGuide;
  const b1 = document.querySelector('#b1')!;
  const m = await g.drive({ mark: { target: 'block:S1', style: 'warn', note: 'Check this step' } });
  assert.deepEqual(plain(m), {
    id: 'm1',
    style: 'warn',
    note: 'Check this step',
    word: 'Check',
    target: 'block:S1',
    in: 'workbench',
    on: 'element',
    visible: true,
  });
  assert.ok(b1.classList.contains('pb-mark') && b1.classList.contains('pb-mark-warn'));
  assert.equal(b1.getAttribute('data-pb-mark'), 'warn');
  assert.equal(b1.getAttribute('data-pb-word'), 'Check');
  assert.equal(
    b1.querySelector('text.pb-mark-word')?.textContent,
    'Check: Check this step',
    'the note is in the block',
  );
  // Pills, the definition editor, block:#n and the selection's names reach each block.
  await g.drive({ mark: { target: 'pill:P1', style: 'point' } });
  assert.equal(document.querySelector('#p1')!.getAttribute('data-pb-word'), 'Here');
  await g.drive({ mark: { target: 'defs-block:D1', style: 'done' } });
  assert.equal(document.querySelector('#d1')!.getAttribute('data-pb-mark'), 'done');
  await g.drive({ mark: { target: 'block:#2', id: 'two' } });
  assert.equal(document.querySelector('#b2')!.getAttribute('data-pb-mark-id'), 'two');
  // Controls and rows by their names; a component wb.snap did not tag is tagged while marked.
  await g.drive({ mark: { target: 'button:file.save', style: 'point', note: 'Press Save' } });
  const save = document.querySelector('#save')!;
  assert.equal(save.getAttribute('data-pb'), 'button');
  assert.match(save.textContent ?? '', /Here: Press Save/);
  await g.drive({ mark: { target: 'row:users/admin' } });
  assert.equal(document.querySelector('[role=treeitem]')!.getAttribute('data-pb-mark'), 'highlight');
  // A component not showing: an error that says how to show it, or shown first with reveal.
  await assert.rejects(g.drive({ mark: { target: 'button:view.gone' } }), /not showing .*--reveal/);
  await g.drive({ mark: { target: 'button:view.gone', reveal: true } });
  assert.ok(!hidden.has('gone'));
  await assert.rejects(g.drive({ mark: { target: 'block:NOPE' } }), /no block says/);
  await assert.rejects(g.drive({ mark: { target: 'block:S1', style: 'glow' } }), /no mark style glow/);
  assert.ok(
    g.names().includes('block:S1') && g.names().includes('pill:P1'),
    'markable names come from the wb.snap tags',
  );
  assert.equal(g.list().length, 7);
  // guide.clear leaves marks; wb.unmark takes one, then all, and every trace goes.
  await g.drive({ clear: true });
  assert.equal(g.list().length, 7);
  assert.deepEqual(plain(await g.drive({ unmark: { id: 'm1' } })), { unmarked: ['m1'] });
  assert.ok(
    !b1.classList.contains('pb-mark') && !b1.hasAttribute('data-pb-mark') && !b1.querySelector('text'),
  );
  await g.drive({ unmark: { all: true } });
  assert.equal(g.list().length, 0);
  assert.ok(!document.querySelector('.pb-mark,[data-pb-mark],.pb-mark-word'));
  assert.ok(!save.hasAttribute('data-pb') || save.getAttribute('data-pb') === 'button');
  assert.deepEqual(centred, []);
});

test('guide.place in the window marks elements, draws only arrows, spotlights and checklists, and reports misses', async () => {
  const { window, document, hidden } = page();
  const g = window.pbGuide;
  const r = await g.drive({
    place: [
      { kind: 'highlight', target: 'wb:block:open the page', text: 'Start here' },
      { kind: 'badge', target: 'wb:selection', n: 2 },
      { kind: 'arrow', target: 'wb:control:file.save' },
      { kind: 'label', target: 'wb:data:users/admin', text: 'Admin' },
      { kind: 'border', target: 'wb:block:nothing like this' },
      { kind: 'checklist', text: 'Before you run', items: ['Save', 'Pick a browser'] },
    ],
  });
  assert.deepEqual(plain(r.placed!.map((p) => [p.kind, p.word, p.on])), [
    ['highlight', 'Start here', 'element'],
    ['badge', '2', 'element'],
    ['arrow', 'This', 'overlay'],
    ['label', 'Admin', 'element'],
    ['checklist', 'Before you run', 'overlay'],
  ]);
  assert.deepEqual(plain(r.miss), [
    {
      i: 4,
      target: 'wb:block:nothing like this',
      code: 'E_NOT_FOUND',
      msg: 'no block says "nothing like this"',
    },
  ]);
  assert.equal(
    document.querySelector('#b2')!.getAttribute('data-pb-word'),
    '2',
    'the selection is the second block',
  );
  assert.equal(document.querySelectorAll('#wb-guide [data-pb=placement]').length, 2);
  // A target whose panel closes is reported not visible, as a page placement reports a lost one.
  hidden.add('save');
  assert.deepEqual(plain(g.list().find((p) => p.kind === 'arrow')), {
    id: 'wp3',
    kind: 'arrow',
    word: 'This',
    target: 'wb:control:file.save',
    in: 'workbench',
    on: 'overlay',
    visible: false,
    why: 'hidden (its panel or tab is closed)',
  });
  await g.drive({ clear: true });
  assert.ok(!document.querySelector('.pb-mark') && !document.querySelector('#wb-guide [data-pb]'));
  // A question card next to a control, gone once answered.
  await g.drive({ card: { qid: 'q7', near: 'wb:control:file.save', text: 'Save now?', choices: ['Yes'] } });
  assert.equal(document.querySelector('#save [data-answer=Yes]')?.textContent, 'Yes');
  (window as unknown as { pbGuide: { answered(q: string): void } }).pbGuide.answered('q7');
  assert.ok(!document.querySelector('#save .pb-mark-word'));
  // Pointing names what was clicked as a wb: target.
  assert.deepEqual(plain(g.targetOf(document.querySelector('#save'))), {
    target: 'wb:control:file.save',
    kind: 'control',
  });
  assert.deepEqual(plain(g.targetOf(document.querySelector('.name'))), {
    target: 'wb:data:users/admin',
    kind: 'row',
  });
});

test('the Chat floats, docks and anchors beside its target without covering it (W13)', () => {
  const { window, document, layout } = page();
  const { placeNear } = window.pbChatFloat;
  const r = { left: 100, top: 100, right: 180, bottom: 120, width: 80, height: 20 };
  assert.deepEqual(plain(placeNear(r, 300, 200, 1000, 800)), { x: 192, y: 100, side: 'right' });
  assert.deepEqual(plain(placeNear({ ...r, left: 800, right: 980 }, 300, 200, 1000, 800)), {
    x: 488,
    y: 100,
    side: 'left',
  });
  const wide = placeNear(
    { left: 10, right: 990, top: 100, bottom: 120, width: 980, height: 20 },
    300,
    200,
    1000,
    800,
  );
  assert.equal(wide.side, 'below');
  const full = placeNear(
    { left: 5, right: 995, top: 5, bottom: 795, width: 990, height: 790 },
    300,
    200,
    1000,
    800,
  );
  for (const k of ['x', 'y']) assert.ok(typeof full[k] === 'number');
  const panel = document.querySelector('#chat-panel')!;
  const pb = (window as unknown as { pbShell: { set(p: object): void } }).pbShell;
  pb.set({ chat: { floating: true, x: 40, y: 50, w: 320, h: 260 } });
  assert.ok(document.querySelector('#layout')!.hasAttribute('data-chat-float'));
  assert.equal((panel as unknown as { style: { left: string } }).style.left, '40px');
  assert.equal(document.querySelector('#chat-dock')!.hasAttribute('hidden'), false);
  pb.set({ chat: { floating: false } });
  assert.ok(!document.querySelector('#layout')!.hasAttribute('data-chat-float'));
  assert.equal((layout.chat as { size: number }).size, 240, 'docking keeps the docked size');
});

test('the layout keeps the Chat floating, its box and its anchor, in browser storage only (wb.layout --chat, W13)', () => {
  const store = new Map<string, string>();
  const { document } = parseHTML('<html><body><div id="layout"></div></body></html>');
  const window: Record<string, unknown> = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
    location: { host: 'h' },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    addEventListener() {},
    dispatchEvent() {},
  };
  const ctx = {
    ...window,
    window,
    document,
    Event: class {},
    CustomEvent: class {},
    setTimeout: () => 0,
    console,
  };
  runInNewContext(site('shell.js'), ctx);
  const sh = (
    window as unknown as {
      pbShell: {
        set(p: object): { chat: Record<string, unknown> };
        state(): { chat: Record<string, unknown> };
      };
    }
  ).pbShell;
  const s = sh.set({ chat: { floating: true, x: 10, y: 20, w: 99, h: 5000, anchor: 'wb:block:#2' } });
  assert.deepEqual(plain(s.chat), {
    size: 240,
    collapsed: false,
    floating: true,
    x: 10,
    y: 20,
    w: 240,
    h: 1000,
    anchor: 'wb:block:#2',
  });
  assert.deepEqual(JSON.parse(store.get('pb.layout.v1:h')!).chat.anchor, 'wb:block:#2');
  assert.equal(sh.set({ chat: { anchor: null } }).chat.anchor, undefined);
  assert.equal(sh.set({ chat: { anchor: 'nowhere' } }).chat.anchor, undefined, 'only a wb: target anchors');
  const d = sh.set({ chat: { floating: false } });
  assert.equal(d.chat.floating, false);
});

test('Grok r2 (HCR 68): a row whose parents are closed is marked with --reveal; snap keeps every mark, showing or not', async () => {
  const { window, document, hidden } = page();
  const g = window.pbGuide;
  // The Data tree with users closed: its admin row is not drawn until the Explorer opens it.
  const tree = document.querySelector('[data-mode="data"]')!;
  tree.innerHTML = `<li role="treeitem" aria-expanded="false" data-path='["users"]'><span class="name">users</span></li>`;
  const asked: string[] = [];
  (window as unknown as { pbExplorer: object }).pbExplorer = {
    state: () => ({ mode: 'tests' }),
    drive: async (e: { reveal?: string; mode?: string }) => {
      if (e.reveal) asked.push(e.reveal);
      // As the real Explorer: a plain path is looked for in the mode showing (tests: no such row).
      if (e.reveal && !e.reveal.startsWith('data:')) throw new Error(`no ${e.reveal} in the tests mode`);
      if (e.reveal === 'data:users/admin')
        tree.insertAdjacentHTML(
          'beforeend',
          `<li role="treeitem" data-path='["users","admin"]'><span class="name">admin</span></li>`,
        );
      return {};
    },
  };
  await assert.rejects(g.drive({ mark: { target: 'row:users/admin' } }), /no row named "users\/admin"/);
  const m = await g.drive({ mark: { target: 'row:users/admin', reveal: true } });
  assert.equal(m.visible, true);
  assert.deepEqual(
    asked.slice(0, 2),
    ['users/admin', 'data:users/admin'],
    'the mode showing first, then Data',
  );
  assert.equal(
    document.querySelector(`[data-path='["users","admin"]']`)!.getAttribute('data-pb-mark'),
    'highlight',
  );
  // The mode-qualified name finds the same row.
  await g.drive({ mark: { target: 'row:data:users/admin', style: 'done', id: 'dq' } });
  // A marked part that stops showing (a toolbox category closed) stays in wb.snap's parts and marks.
  await g.drive({ mark: { target: 'button:file.save', style: 'point', id: 'pal' } });
  hidden.add('save');
  const snap = (
    window as unknown as { pbSurfaceSnap: { snap(e: object): Record<string, unknown> } }
  ).pbSurfaceSnap.snap({ max: 1 });
  const marks = snap.marks as { kind: string; mark: string; showing: boolean }[];
  assert.ok(
    marks.some((x) => x.kind === 'button' && x.mark === 'point' && x.showing === false),
    JSON.stringify(marks),
  );
  assert.ok(
    (snap.parts as { mark?: string }[]).filter((p) => p.mark).length >= 2,
    'the cut by --max never drops a marked part',
  );
});
