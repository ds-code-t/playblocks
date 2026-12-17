// Human mode on the block canvas (the open gaps, 2026-12-17): the blocks are on the page's outline
// as named groups, and a click at a point on the page reaches what is drawn there, as a person's
// pointer does.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import type { Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

const SPEC = `import { pb, test } from 'playblocks';

test('a', async () => {
  await pb('click the "Save" Button');
});
`;

test('a human-mode session reaches a block on the canvas: named on the outline, clicked at its place', async (t: TestContext) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'a.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const started = await agent('session', 'start', `${wb.url}&file=a.spec.ts`);
  assert.ok(started.ok, JSON.stringify(started.err));
  const page = wb.sessions.get().page as Page;
  await page.waitForSelector('body[data-opened="a.spec.ts"]');
  await page.waitForFunction(
    () => !!document.querySelector('g.blocklyDraggable[aria-roledescription="block"]'),
  );
  const snap = await agent('snap', '--mode', 'human');
  assert.ok(snap.ok, JSON.stringify(snap.err));
  const lines = (snap.items ?? []).filter((l): l is string => typeof l === 'string');
  assert.ok(
    lines.some((l) => l.includes('treeitem') && l.includes('click the \\"Save\\" Button')),
    lines.filter((l) => l.includes('treeitem')).join('\n'),
  );
  const at = await page.evaluate(() => {
    const b = (window as any).pbWorkspace.getAllBlocks(false).find((x: any) => x.type === 'pb_line');
    const r = b.getSvgRoot().getBoundingClientRect();
    return [Math.round(r.x + 6), Math.round(r.y + r.height / 2)];
  });
  const clicked = await agent(
    'act',
    'click',
    'page',
    '--x',
    String(at[0]),
    '--y',
    String(at[1]),
    '--mode',
    'human',
  );
  assert.ok(clicked.ok, JSON.stringify(clicked.err));
  await page.waitForFunction(() => (window as any).Blockly.getSelected?.()?.type === 'pb_line');
});
