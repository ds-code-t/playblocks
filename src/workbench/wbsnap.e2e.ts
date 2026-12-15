// The Workbench window's composite snapshot (GUI plan 8.9; Dan, 2026-12-14): what the person sees,
// in tagged parts, lean by default, with a change counter read first. Also measures its size and
// time against the wb.state baseline (Q32: budgets are set from this run).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('wb.snap shows the window in tagged parts; --since answers "same" until the person acts', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'tests/a.spec.ts':
      "import { pb, test } from 'playblocks';\ntest('a', async () => {\n  await pb('click the \"Save\" Button');\n});\n",
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await agent('wb.open', 'tests/a.spec.ts');
  await agent('wb.select', 'click');
  const t0 = Date.now();
  const s = await agent('wb.snap');
  const ms = Date.now() - t0;
  const parts = s.parts as { kind: string; type?: string; label?: string; selected?: boolean }[];
  // The step itself: the test block that holds it has the step's words in its label too, and comes
  // first in the page (Grok r4 read the test block's part).
  const step = parts.find(
    (p) => p.kind === 'block' && p.type === 'pb_phrase' && /click the "Save" Button/.test(p.label ?? ''),
  );
  assert.ok(step, JSON.stringify(parts.slice(0, 20)));
  assert.equal(step.selected, true);
  assert.ok(parts.some((p) => p.kind === 'tab'));
  const size = JSON.stringify(s).length;
  console.log(`wb.snap: ${size} B in ${ms} ms (lean); wb.state baseline 0.5 to 3.6 KB, 6 ms median`);
  assert.equal(
    JSON.stringify(await agent('wb.snap', '--since', String(s.counter))),
    JSON.stringify({ counter: s.counter, same: true }),
  );
  await page.locator('#search').click();
  const moved = await agent('wb.snap', '--since', String(s.counter));
  assert.notEqual(moved.same, true);
  const deep = await agent('wb.snap', '--deep', '--save', 'wb.html');
  assert.ok(Array.isArray(deep.blocks));
  assert.equal(deep.saved, 'wb.html');
  // CSS on a saved snapshot is written css=… (a bare query is read as an element description).
  // The saved window holds the step's block part with its label (a match names its element by
  // role and accessible name, which a Blockly block has none of, so the label is in the query).
  const q = await agent('snapshot.query', 'wb.html', 'css=[data-pb=block][data-pb-label*="click the"]');
  assert.ok(q?.ref, JSON.stringify(q));
});
