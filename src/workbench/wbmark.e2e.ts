// Marks and the collaboration tools in the Workbench window (GUI plan W12, 9.5; Dan, 2026-12-14, 5:29,
// 5:31 and 5:33 PM), and the Chat panel that floats, docks and anchors (W13, 4.7). For Grok on Windows
// Chrome: the agent names components, never positions; a mark is a class and a word on the real element.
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

test('wb.mark marks blocks, a palette block, a control and a row; guide.place, ask --near and point work in the window; the Chat floats, anchors and is restored', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'data/users.yaml': 'admin:\n  name: Ann\n',
    'tests/a.spec.ts':
      "import { pb, test } from 'playblocks';\ntest('a', async () => {\n  await pb('open the page');\n  await pb('click the \"Save\" Button');\n});\n",
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  const fails = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(!e.ok);
    return e.err!.msg;
  };
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await agent('wb.open', 'tests/a.spec.ts');

  // Names come from wb.state (markable) and wb.snap; a block is marked on its own SVG root.
  const st = await agent('wb.state', '--markable');
  const names = st.markable as string[];
  assert.equal((await agent('wb.state')).markable, undefined, 'left out unless asked');
  const block = names.find((n) => n.startsWith('block:'))!;
  assert.ok(block, JSON.stringify(names.slice(0, 20)));
  const m = await agent('wb.mark', block, '--style', 'warn', '--note', 'Check this step', '--id', 'b');
  assert.equal(m.word, 'Check');
  const root = page.locator(`g[data-pb-mark-id="b"]`);
  await root.waitFor();
  assert.equal(await root.getAttribute('data-pb-mark'), 'warn');
  assert.match((await root.locator('text.pb-mark-word').textContent()) ?? '', /Check: Check this step/);
  // The note moves with its block when the canvas scrolls.
  const before1 = await root.locator('text.pb-mark-word').boundingBox();
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, 200);
  await page.waitForTimeout(200);
  assert.notDeepEqual(await root.locator('text.pb-mark-word').boundingBox(), before1);
  // A built-in block in the profile's tree, a control and an Explorer row; snap lists the marks.
  await agent('wb.mark', 'palette:pb_if', '--style', 'point', '--note', 'Drag this in');
  assert.equal(await page.locator('#profile-editor [data-pb="palette"][data-pb-mark="point"]').count(), 1);
  await agent('wb.mark', 'button:file.save', '--style', 'done');
  await agent('wb.mark', 'row:users/admin', '--reveal');
  const snap = await agent('wb.snap');
  const marked = (snap.parts as { mark?: string }[]).filter((p) => p.mark);
  assert.ok(marked.length >= 3, JSON.stringify(marked));
  // A data key shows in the data editor's tab: back to the test's tab.
  await agent('wb.tab', '--select', 'tests/a.spec.ts');
  // A component not showing: an error naming how to show it.
  await agent('wb.layout', '--inspector', '{"collapsed": true}');
  assert.match(await fails('wb.mark', 'palette:pb_line'), /not showing/);
  await agent('wb.mark', 'palette:pb_line', '--reveal');
  await agent('wb.unmark', '--all');
  assert.equal(await page.locator('[data-pb-mark]').count(), 0);

  // guide.place with wb: targets, guide.list, guide.clear.
  const placed = await agent(
    'guide.place',
    '--items',
    '[{"kind":"highlight","target":"wb:block:#1","text":"Start here"},{"kind":"arrow","target":"wb:control:file.save"}]',
  );
  assert.equal((placed.placed as unknown[]).length, 2);
  assert.equal(((await main(['guide.list'], { out: () => {}, cwd: dir, env: {} })).items ?? []).length, 2);
  await agent('guide.clear');
  assert.equal(await page.locator('.pb-mark, #wb-guide [data-pb]').count(), 0);

  // ask --near: a card on the Save control, answered there.
  const q = await agent('ask', 'Save now?', '--choices', 'Yes,No', '--near', 'wb:control:file.save');
  await page.locator('#save [data-answer="Yes"]').click();
  const ev = await agent('events.wait', '--until', 'answered', '--id', String(q.id), '--timeout', '5000');
  assert.ok(JSON.stringify(ev).includes('Yes'));

  // point --in workbench: the person clicks the second step.
  const pointed = main(['point', '--in', 'workbench', 'Click the Save step', '--timeout', '10000'], {
    out: () => {},
    cwd: dir,
    env: {},
  });
  await page.waitForTimeout(300);
  // The Save step itself, at its left edge (its centre can be a pill, and the test block that holds
  // it also contains "Save": Grok r3 clicked the test block's empty centre).
  const save = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const b = ws.getAllBlocks(true).find((x: any) => x.type === 'pb_line' && /Save/.test(x.toString()));
    const r = b.getSvgRoot().getBoundingClientRect();
    return { x: r.left + 12, y: r.top + 8 };
  });
  await page.mouse.click(save.x, save.y);
  const p = (await pointed).items?.[0] as { target: string };
  assert.match(p.target, /^wb:block:/);

  // W13: the Chat floats, anchors beside a block without covering it, docks, and comes back on reload.
  await agent('wb.layout', '--chat', '{"floating": true, "x": 200, "y": 150, "w": 360, "h": 300}');
  const chat = page.locator('#chat-panel');
  assert.deepEqual(await chat.boundingBox().then((b) => [b?.x, b?.y]), [200, 150]);
  await agent('wb.layout', '--chat', '{"anchor": "wb:block:#1"}');
  await page.waitForTimeout(200);
  const a = (await chat.boundingBox())!;
  // The block the Chat is anchored to (wb:block:#1, the first step), not whichever draggable comes
  // first in the page (Grok r4: that one was a hidden block with no box).
  const blk = await page.evaluate(() => {
    const r = (window as any).pbFindBlock('#1').getSvgRoot().getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  const overlaps =
    a.x < blk.x + blk.width && blk.x < a.x + a.width && a.y < blk.y + blk.height && blk.y < a.y + a.height;
  assert.ok(!overlaps, 'the anchored Chat never covers its block');
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  assert.ok(await page.locator('#layout[data-chat-float]').count());
  for (const id of ['#chat', '#questions', '#chat-text', '#chat-send'])
    assert.equal(await page.locator(id).count(), 1);
  // Dragged by the title bar, it unpins; one command docks it.
  const h = (await page.locator('#chat-panel .panel-head h2').boundingBox())!;
  await page.mouse.move(h.x + 5, h.y + 5);
  await page.mouse.down();
  await page.mouse.move(h.x + 120, h.y + 60, { steps: 5 });
  await page.mouse.up();
  const lay = (await agent('wb.layout')) as { chat: { anchor?: string; floating: boolean } };
  assert.equal(lay.chat.anchor, undefined);
  await agent('wb.command', 'view.chat-dock');
  assert.equal(await page.locator('#layout[data-chat-float]').count(), 0);
});
