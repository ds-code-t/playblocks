import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';

// The Workbench window's composite snapshot (GUI plan 8.9; Dan, 2026-12-14): tagged parts, a change
// counter read first, lean by default. Run here on a small page with a stand-in Blockly workspace.
function page() {
  const { window, document } = parseHTML(`<html><body data-opened="tests/a.spec.ts">
    <div id="menubar"><div class="menu"><button class="menu-btn">File</button><div class="menu-list" hidden><button role="menuitem" data-command="file.save">Save</button></div></div></div>
    <div id="tabs"><button data-tab="tests/a.spec.ts" aria-selected="true"><span class="dirty">a</span></button></div>
    <div id="inspector-tabs"><button role="tab" data-tab="page" aria-selected="true">Page</button></div>
    <div id="chat"><div class="msg agent" data-id="m1">Which account?</div></div>
    <div id="questions"><div data-q="q1"><div>Pick one</div><button data-qid="q1" data-answer="A">A</button></div></div>
    <input id="search" value="checkout">
    <svg><g id="b1"></g><g id="b2"></g><g id="f1"></g></svg>
  </body></html>`);
  const proto = Object.getPrototypeOf(document.body);
  const ElementProto = Object.getPrototypeOf(proto);
  for (const P of [proto, ElementProto, Object.getPrototypeOf(document.querySelector('g'))])
    P.getBoundingClientRect = () => ({
      x: 1,
      y: 2,
      width: 30,
      height: 10,
      top: 2,
      left: 1,
      bottom: 12,
      right: 31,
    });
  const field = {
    name: 'TEXT',
    EDITABLE: true,
    getText: () => 'people',
    getSvgRoot: () => document.querySelector('#f1'),
  };
  const pill = {
    id: 'P1',
    type: 'pb_pill',
    inputList: [{ fieldRow: [field] }],
    getSvgRoot: () => document.querySelector('#b2'),
    toString: () => '"people"',
    isCollapsed: () => false,
    getChildren: () => [],
  };
  const step = {
    id: 'S1',
    type: 'pb_phrase',
    inputList: [],
    getSvgRoot: () => document.querySelector('#b1'),
    toString: () => 'save "{{users}}" as "people"',
    isCollapsed: () => false,
    getChildren: () => [pill],
  };
  const listeners: ((e: unknown) => void)[] = [];
  const ws = {
    isFlyout: false,
    options: {},
    getAllBlocks: () => [step, pill],
    getTopBlocks: () => [step],
    addChangeListener: (f: (e: unknown) => void) => listeners.push(f),
  };
  Object.assign(window, {
    pbWorkspace: ws,
    Blockly: { getSelected: () => step, Workspace: { getAll: () => [ws] }, Events: { SELECTED: 'selected' } },
    innerWidth: 1000,
    innerHeight: 800,
    getComputedStyle: () => ({ visibility: 'visible', display: 'block' }),
    setTimeout: (f: () => void) => f(),
    clearTimeout: () => {},
  });
  const ctx = Object.assign(Object.create(window), { window, document });
  runInNewContext(readFileSync(join(import.meta.dirname, 'site', 'surfacesnap.js'), 'utf8'), ctx);
  return {
    window: window as unknown as { pbSurfaceSnap: { snap(e?: object): Record<string, unknown> } },
    document,
    listeners,
  };
}

test('every part an agent needs is tagged: blocks, pills, tabs, menus, chat, questions, search', () => {
  const { window, document } = page();
  const s = window.pbSurfaceSnap.snap({});
  const kinds = new Set((s.parts as { kind: string }[]).map((p) => p.kind));
  for (const k of [
    'block',
    'pill',
    'menu',
    'menuitem',
    'tab',
    'itab',
    'message',
    'question',
    'answer',
    'search',
  ])
    assert.ok(kinds.has(k), `${k} is tagged`);
  const b1 = document.querySelector('#b1')!;
  assert.equal(b1.getAttribute('data-pb'), 'block');
  assert.equal(b1.getAttribute('data-pb-id'), 'S1');
  assert.equal(b1.getAttribute('data-pb-type'), 'pb_phrase');
  assert.equal(b1.getAttribute('data-pb-label'), 'save "{{users}}" as "people"');
  assert.ok(b1.hasAttribute('data-pb-selected'), 'the selected block says so');
  assert.equal(document.querySelector('#f1')!.getAttribute('data-pb-value'), 'people');
  assert.equal(s.file, 'tests/a.spec.ts');
});

test('the change counter answers "same" in a few bytes; any click moves it', () => {
  const { window, document } = page();
  const first = window.pbSurfaceSnap.snap({});
  assert.equal(
    JSON.stringify(window.pbSurfaceSnap.snap({ since: first.counter })),
    JSON.stringify({ counter: first.counter, same: true }),
  );
  document
    .querySelector('#search')!
    .dispatchEvent(
      new (document.defaultView as unknown as { Event: typeof Event }).Event('click', { bubbles: true }),
    );
  const after = window.pbSurfaceSnap.snap({ since: first.counter });
  assert.notEqual(after.same, true);
  assert.ok((after.counter as number) > (first.counter as number));
});

test('lean by default (no fields, no boxes); deep adds the block tree with fields and boxes; html for the snapshot reads', () => {
  const { window } = page();
  const lean = window.pbSurfaceSnap.snap({});
  assert.ok(!(lean.parts as { kind: string; box?: unknown }[]).some((p) => p.kind === 'field' || p.box));
  assert.equal(lean.blocks, undefined);
  const deep = window.pbSurfaceSnap.snap({ deep: true, html: true });
  const top = (
    deep.blocks as { top: { id: string; inside?: { id: string; fields: { value: string }[] }[] }[] }[]
  )[0].top;
  assert.equal(top[0].id, 'S1');
  assert.equal(top[0].inside?.[0].fields[0].value, 'people');
  assert.ok((deep.parts as { box?: number[] }[]).every((p) => Array.isArray(p.box)));
  const s1 = String(deep.html).match(/<div [^>]*data-pb-id="S1"[^>]*>/)?.[0] ?? '';
  assert.match(s1, /data-pb="block"/);
});

test('wb.snap asks the page lean, with --since, --deep and --max as given, and --save writes the markup for the snapshot reads', async () => {
  const { loadRegistry } = await import('../cli/index.ts');
  const { mkdtempSync, readFileSync: read, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'pb-wbsnap-'));
  try {
    const reg = await loadRegistry();
    const sent: Record<string, unknown>[] = [];
    const ctx = {
      mode: 'agent',
      surface: 'cli',
      verbose: false,
      cwd: dir,
      services: {
        collab: {
          gui: async (a: Record<string, unknown>) => {
            sent.push(a);
            return {
              counter: 7,
              parts: [],
              ...(a.html ? { html: '<html><body><div data-pb="block"></div></body></html>' } : {}),
            };
          },
        },
      },
    };
    const op = reg.list().find((o) => o.name === 'wb.snap')!;
    await op.run({ since: 3 } as never, ctx as never);
    await op.run({ deep: true, max: 50 } as never, ctx as never);
    const r = (await op.run({ save: 'wb.html' } as never, ctx as never)) as Record<string, unknown>;
    assert.deepEqual(sent, [
      { action: 'snap', since: 3 },
      { action: 'snap', deep: true, max: 50 },
      { action: 'snap', html: true },
    ]);
    assert.equal(r.saved, 'wb.html');
    assert.equal(r.html, undefined, 'the markup goes to the file, not the reply');
    assert.match(read(join(dir, 'wb.html'), 'utf8'), /data-pb="block"/);
    assert.equal(op.tags.effect, 'read');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
