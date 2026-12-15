// The built-in tutorials and the scratch area (GUI plan W14, Dan t220u): the Workbench
// tutorial runs with no agent, one step at a time, waiting for the person; it names the Explorer
// modes, the canvas tabs and the Inspector tabs; every block has a mini tutorial; the scratch area
// is kept in the browser across a reload and nothing is written under the project. No modal.
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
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

/** Every file under the project (not node_modules) with its size and time: what "nothing written" means. */
function files(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      if (n === 'node_modules') continue;
      const p = join(d, n);
      const s = statSync(p);
      if (s.isDirectory()) walk(p);
      else out.push(`${relative(dir, p)} ${s.size} ${s.mtimeMs}`);
    }
  };
  walk(dir);
  return out.sort();
}
const card = (page: Page) =>
  page.evaluate(() => ({
    shown: !document.querySelector<HTMLElement>('#tutorial-card')!.hidden,
    where: document.querySelector('#tutorial-where')!.textContent,
    title: document.querySelector('#tutorial-title')!.textContent,
    text: document.querySelector('#tutorial-text')!.textContent,
    waiting: !document.querySelector<HTMLElement>('#tutorial-wait')!.hidden,
    next: !document.querySelector<HTMLButtonElement>('#tutorial-next')!.disabled,
    marked: [...document.querySelectorAll('.pb-tut-target')].map((e) => e.id),
  }));

test('the Workbench tutorial builds a click step in the scratch area, step by step, and writes nothing into the project', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'a.spec.ts':
      "import { pb, test } from 'playblocks';\n\ntest('a', async () => {\n  await pb('go back');\n});\n",
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  const before = files(dir);

  // Help ▸ Tutorial: the first step, in an in-place card beside its outlined target; no modal.
  await page.click('#menu-help');
  await page.click('#help-tutorial');
  let c = await card(page);
  assert.ok(c.shown);
  assert.match(c.where!, /step 1 of 9/);
  assert.deepEqual(c.marked, ['topbar']);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await page.click('#tutorial-next');
  c = await card(page);
  for (const m of ['Tests', 'Data', 'Files', 'Definitions']) assert.ok(c.text!.includes(`"${m}"`), m);
  assert.deepEqual(c.marked, ['explorer-modes']);
  // The scratch step waits for the person, then goes on by itself.
  await page.click('#tutorial-next');
  c = await card(page);
  assert.ok(c.waiting && !c.next);
  await page.click('#menu-help');
  await page.click('#help-scratch');
  await page.waitForFunction(() =>
    /step 4 of 9/.test(document.querySelector('#tutorial-where')!.textContent!),
  );
  c = await card(page);
  assert.match(c.text!, /tabs above it are the files you have open/);
  assert.equal(await page.locator('#tabs').isVisible(), true, 'the canvas tabs stay in view');
  await page.click('#tutorial-next');
  // Placing a typed step and writing a click (as a drag and typing would) moves it on.
  await page.evaluate(() => {
    const w = window as any;
    const ws = w.pbScratch.ws();
    const b = ws.newBlock('pb_step');
    b.initSvg();
    b.render();
    // Into the scratch area's root: the steps tried live there.
    w.pbBlocks.rootOf(ws).getInput('BODY').connection.connect(b.previousConnection);
  });
  await page.waitForFunction(() =>
    /step 6 of 9/.test(document.querySelector('#tutorial-where')!.textContent!),
  );
  await page.evaluate(() => {
    const ws = (window as any).pbScratch.ws();
    ws.getAllBlocks(false)
      .find((b: any) => b.type === 'pb_step')
      .setFieldValue('click the "Save" Button', 'SENTENCE');
  });
  await page.waitForFunction(() =>
    /step 7 of 9/.test(document.querySelector('#tutorial-where')!.textContent!),
  );
  assert.deepEqual(await page.evaluate(() => (window as any).pbScratch.state().sentences), [
    'click the "Save" Button',
  ]);
  for (let i = 0; i < 3; i++) await page.click('#tutorial-next');
  assert.equal((await card(page)).shown, false, 'Finish closes the card');

  // The scratch area and the progress survive a reload (browser storage), never in the project.
  await page.reload();
  await page.waitForSelector('body[data-ready]');
  await page.click('#menu-help');
  await page.click('#help-scratch');
  // Its root block and the step inside it.
  assert.deepEqual(await page.evaluate(() => (window as any).pbScratch.state().blocks), [
    'pb_holder',
    'pb_step',
  ]);
  assert.deepEqual(await page.evaluate(() => (window as any).pbScratch.state().sentences), [
    'click the "Save" Button',
  ]);
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem('pb.tutorial.v1')!).workbench.done),
    true,
  );

  // A block's own mini tutorial ("Show me how" on any block).
  await page.evaluate(() => (window as any).pbTutorial.start('block:pb_loop'));
  c = await card(page);
  assert.match(c.where!, /step 1 of 3/);
  await page.click('#tutorial-next');
  assert.ok((await card(page)).waiting);
  await page.click('#tutorial-stop');
  await page.click('#scratch-clear');
  // Cleared: only its root block stays.
  assert.deepEqual(await page.evaluate(() => (window as any).pbScratch.state().blocks), ['pb_holder']);

  assert.deepEqual(files(dir), before, 'nothing is written under the project');
});
