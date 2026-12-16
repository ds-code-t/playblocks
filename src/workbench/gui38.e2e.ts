// Phase 38: the agent drives the Workbench window (open, views, select, the dashboard, the query
// builder) while it talks with the person; the window reports what it shows.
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

const SPEC = `import { test, pb } from 'playblocks';

test('keeps a note', async () => {
  await pb('save "first" as "note"');
  await pb('save "second" as "other"');
});
`;

test('the agent drives the Workbench window: open, select, code, log, dashboard, query', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'notes.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  const ok = async (p: Promise<Envelope>) => {
    const e = await p;
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items ?? [];
  };
  // A run to show in the log view and the dashboard.
  await ok(agent('test', 'notes.spec.ts'));

  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');

  // Open a spec and point at its second step: the person sees it selected and flashing.
  await ok(agent('wb', 'open', 'notes.spec.ts'));
  await page.waitForSelector('body[data-opened="notes.spec.ts"]');
  const sel = (await ok(agent('wb', 'select', '#2'))) as { block: string }[];
  assert.match(sel[0].block, /save "second" as "other"/);
  assert.ok(await page.evaluate(() => !!document.querySelector('#blockly .pb-flash')));
  const st = (await ok(agent('wb', 'state'))) as { file: string; view: string; selected: string }[];
  assert.equal(st[0].file, 'notes.spec.ts');
  assert.equal(st[0].view, 'blocks');
  assert.match(st[0].selected, /second/);
  // Selecting by what a step says.
  await ok(agent('wb', 'select', 'save "first"'));

  // The code, then the log view with the run's values, then the blocks again.
  await ok(agent('wb', 'view', 'code'));
  assert.equal(await page.isVisible('#code-view'), true);
  assert.match(await page.inputValue('#code-text'), /save "second" as "other"/);
  await ok(agent('wb', 'view', 'log'));
  await page.waitForFunction(
    () => (document.querySelector('#last-run') as HTMLSelectElement).value === 'resolved',
  );
  assert.equal(((await ok(agent('wb', 'state'))) as { view: string }[])[0].view, 'log');
  await ok(agent('wb', 'view', 'blocks'));
  assert.equal(await page.isVisible('#blockly'), true);

  // The dashboard beside the blocks, filtered to the run's test.
  await ok(agent('wb', 'dashboard', '--text', 'keeps a note'));
  await page.waitForSelector('#dash-panel:not([hidden])');
  const frame = page.frameLocator('#dash-frame');
  await frame.getByText('keeps a note').first().waitFor({ timeout: 20_000 });
  assert.deepEqual(((await ok(agent('wb', 'state'))) as { dashboard: unknown }[])[0].dashboard, {
    text: 'keeps a note',
  });
  await ok(agent('wb', 'dashboard', '--close'));
  await page.waitForSelector('#dash-panel', { state: 'hidden' });

  // The query builder with a query.
  await ok(agent('wb', 'query', 'Button'));
  await page.waitForSelector('#query-dialog[open]');
  await page.keyboard.press('Escape');

  // A wrong request is an error the agent sees.
  const bad = await agent('wb', 'select', 'nothing says this');
  assert.equal(bad.ok, false);
  assert.match(String(bad.err?.msg ?? JSON.stringify(bad.err)), /no block says/);
});
