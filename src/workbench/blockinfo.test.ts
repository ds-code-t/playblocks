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

test('hover gives the short line and a click fills Block info, with each word explained by the registry', async () => {
  const listeners: ((e: Record<string, unknown>) => void)[] = [];
  const block = {
    type: 'pb_line',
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
    closest: (s: string) => (s === '#side-details' ? details : null),
    innerHTML: '',
    children: [] as { textContent: string }[],
    append(...k: { textContent: string }[]) {
      this.children.push(...k);
    },
  };
  const details = {
    attrs: {} as Record<string, string>,
    setAttribute(k: string, v: string) {
      this.attrs[k] = v;
    },
  };
  const asked: unknown[] = [];
  const window = {
    pbApi: {
      call: async (op: string, input: unknown) => {
        asked.push([op, input]);
        return [
          {
            words: [{ word: 'click', kind: 'verb', about: 'Clicks it.', example: 'click the "Save" Button' }],
          },
        ];
      },
    },
    Blockly: { Events: { BLOCK_CREATE: 'create', CLICK: 'click' } },
    pbWorkspace: ws,
    pbBlocks: {
      info: () => ({
        short: 'step: click (pb_line)',
        name: 'step',
        type: 'pb_line',
        actions: [{ verb: 'click', help: 'Clicks it.' }],
        styles: '',
        text: 'click the "Save" Button',
      }),
    },
  };
  const made: { textContent: string }[] = [];
  const document = {
    querySelector: (s: string) => (s === '#block-info' ? box : null),
    createElement: () => {
      const el = { textContent: '', className: '', append() {} };
      made.push(el);
      return el;
    },
  };
  runInNewContext(site('blockinfo.js'), { window, document, setTimeout });
  assert.equal(typeof block.tooltip, 'function');
  assert.equal((block.tooltip as () => string)(), 'step: click (pb_line)');
  for (const f of listeners) f({ type: 'click', blockId: 'b1' });
  assert.equal(box.children[0].textContent, 'step');
  // The details under the profile's tree show the block's info.
  assert.equal(details.attrs['data-showing'], 'block');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(
    JSON.stringify(asked),
    JSON.stringify([['grammar.explain', { text: 'click the "Save" Button' }]]),
  );
  assert.ok(made.some((e) => e.textContent === 'Clicks it. e.g. click the "Save" Button'));
});
