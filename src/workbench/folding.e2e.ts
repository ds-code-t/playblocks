// Folding (Dan, 2026-12-03, locked): a step dropped on a pill becomes that pill ({{step: ...}}),
// a run of steps a group pill; a step pill dragged out onto the board is a block again.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await pb('save "x" as "total"');
  await pb('get the "Total" Text as "t"');
  await pb('return "{{t}}"');
});
`;

const run = (page: Page, fn: string) =>
  page.evaluate(`(() => { const ws = window.pbWorkspace; const B = window.pbBlocks; ${fn} })()`);
const steps = `(() => { const out = []; for (let b = ws.getAllBlocks(true).find((t) => t.type === 'pb_test').getInputTargetBlock('BODY'); b; b = b.getNextBlock()) out.push(b); return out; })()`;

test('a run of steps dropped on a pill folds into it, and unfolds again', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');

  // Drop the get and return steps (one run) onto the save step's value pill.
  const folded = await run(
    page,
    `const [save, get] = ${steps};
     const pill = save.getDescendants(false).find((x) => x.type === 'pb_pill');
     get.unplug(false);
     const r = pill.getBoundingRectangle();
     const xy = get.getRelativeToSurfaceXY();
     get.moveBy(r.left - xy.x + 2, r.top - xy.y + 2);
     B.foldOrUnfold(ws, get);
     return { pill: pill.text_, left: ${steps}.length };`,
  );
  assert.deepEqual(folded, { pill: '{{step: get the "Total" Text as "t", then return "{{t}}"}}', left: 1 });
  await page.click('#save');
  await page.waitForFunction(() => /Saved/i.test(document.querySelector('#status')?.textContent ?? ''));
  assert.match(
    readFileSync(join(dir, 'p.spec.ts'), 'utf8'),
    // A quote inside a written text has a backslash (the grammar core): the file holds two.
    /save "\{\{step: get the \\\\"Total\\\\" Text as \\\\"t\\\\", then return \\\\"\{\{t\}\}\\\\"\}\}" as "total"/,
  );

  // Dragged out onto the board, the step pill is blocks again.
  const unfolded = await run(
    page,
    `const [save] = ${steps};
     const pill = save.getDescendants(false).find((x) => x.type === 'pb_pill');
     pill.unplug(false);
     B.foldOrUnfold(ws, pill);
     return ws.getTopBlocks(true).filter((b) => b.type === 'pb_step').map((b) => {
       const out = []; for (let x = b; x; x = x.getNextBlock()) out.push(x.getFieldValue('SENTENCE')); return out; });`,
  );
  assert.deepEqual(unfolded, [['get the "Total" Text as "t"', 'return "{{t}}"']]);
});
