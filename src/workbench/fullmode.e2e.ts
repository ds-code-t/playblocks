// Full mode shows, blocks can be selected (the shared selection, W10), and one style dictionary explains every look (Dan, voice,
// 2026-12-04 17:00 to 17:14, locked).
import assert from 'node:assert/strict';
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

const SPEC = `import { test, pb, log } from 'playblocks';

test('p', async ({ page }) => {
  await log('Hidden part', async () => {
    await pb('click the "Ghost" Button');
  }, { type: 'container', settings: { humanMode: 'full' } });
  await pb('click the "Next" Button');
});
`;

const run = (page: Page, fn: string) => page.evaluate(`(() => { const ws = window.pbWorkspace; ${fn} })()`);
const all = `ws.getTopBlocks(true).flatMap((t) => t.getDescendants(true))`;

test('a block in full mode has an outline, the one that sets it a stronger one; selected blocks; the style dictionary', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  await page.waitForSelector('g.pb-full-source', { state: 'attached' });
  const styles = (await run(
    page,
    `return ${all}.filter((b) => b.type === 'pb_log' || b.type === 'pb_phrase').map((b) => [b.type, window.pbBlocks.toModel ? '' : '', window.pbStylesOf(b)]);`,
  )) as [string, string, string[]][];
  const log = styles.find((s) => s[0] === 'pb_log')![2];
  assert.ok(log.includes('full-mode') && log.includes('full-mode-source'), JSON.stringify(styles));
  const phrases = styles.filter((s) => s[0] === 'pb_phrase').map((s) => s[2]);
  assert.ok(
    phrases.some((p) => p.includes('full-mode') && !p.includes('full-mode-source')),
    'inside: inherited',
  );
  assert.ok(
    phrases.some((p) => !p.includes('full-mode')),
    'outside: human',
  );
  // A click selects a block (the shared selection, W10: the picked blocks of 2026-12-04 are this
  // selection); it shows, labelled, and agents see it in its styles.
  const box = await page.locator('g.pb-full-source > .blocklyPath').first().boundingBox();
  await page.keyboard.down('Shift');
  await page.mouse.click(box!.x + 20, box!.y + 8);
  await page.keyboard.up('Shift');
  await page.waitForSelector('g.pb-selected[data-pb-sel*="selected by you"]', { state: 'attached' });
  const selStyles = (await run(
    page,
    `return ${all}.filter((b) => b.getSvgRoot().classList.contains('pb-selected')).map((b) => window.pbStylesOf(b));`,
  )) as string[][];
  assert.ok(selStyles.length === 1 && selStyles[0].includes('selected'), JSON.stringify(selStyles));
  // The style dictionary: one entry per look, the same one the block info shows.
  const [dict] = await page.evaluate(() => (window as any).pbApi.call('wb.styles', { style: 'full-mode' }));
  assert.equal(dict.on, 'block');
  assert.match(dict.help, /full mode/);
  const note = await page.evaluate(() => (window as any).pbStyleDictionary.blocks['full-mode-source'].label);
  assert.equal(note, 'Full mode starts here');
});
