import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Dan, voice, 2026-12-14 3:48 PM: the eye/info icon on blocks is retired; hover shows a short name
// and type, a click shows the details in the Inspector's Block info tab.
const site = (f: string) => readFileSync(join(import.meta.dirname, 'site', f), 'utf8');

test('no block carries the info icon any more', () => {
  const js = site('blocks.js');
  assert.ok(!/INFO_SVG|_INFO`|pbShowHelp/.test(js), 'the icon and its help call are gone');
  assert.ok(!/pbShowHelp/.test(site('app.js')));
  assert.match(js, /function info\(block\)/, 'pbBlocks.info gives the details');
});

test('hover gives the short line and a click fills Block info', () => {
  const listeners: ((e: Record<string, unknown>) => void)[] = [];
  const block = {
    type: 'pb_phrase',
    tooltip: undefined as unknown,
    setTooltip(t: unknown) {
      this.tooltip = t;
    },
  };
  const ws = {
    getAllBlocks: () => [block],
    getBlockById: () => block,
    addChangeListener: (f: (e: Record<string, unknown>) => void) => listeners.push(f),
  };
  const box = {
    innerHTML: '',
    children: [] as { textContent: string }[],
    append(...k: { textContent: string }[]) {
      this.children.push(...k);
    },
  };
  let tab = '';
  const window = {
    Blockly: { Events: { BLOCK_CREATE: 'create', CLICK: 'click' } },
    pbWorkspace: ws,
    pbBlocks: {
      info: () => ({
        short: 'sentence step: click (pb_phrase)',
        name: 'sentence step',
        type: 'pb_phrase',
        actions: [{ verb: 'click', help: 'Clicks it.' }],
        styles: '',
        text: 'click the "Save" Button',
      }),
    },
    pbShell: {
      state: () => ({ inspector: { collapsed: false } }),
      setInspectorTab: (t: string) => (tab = t),
    },
  };
  const document = {
    querySelector: (s: string) => (s === '#block-info' ? box : null),
    createElement: () => ({ textContent: '', className: '', append() {} }),
  };
  runInNewContext(site('blockinfo.js'), { window, document, setTimeout });
  assert.equal(typeof block.tooltip, 'function');
  assert.equal((block.tooltip as () => string)(), 'sentence step: click (pb_phrase)');
  for (const f of listeners) f({ type: 'click', blockId: 'b1' });
  assert.equal(box.children[0].textContent, 'sentence step');
  assert.equal(tab, 'info');
});
