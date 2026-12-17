// A block's own resolved view exported as a standalone profile (the open gaps, 2026-12-17): from the
// block's menu, the profile in force at the block and every setting it holds or inherits, each with
// where it came from.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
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
  await log('Quiet part', async () => {
    await pb('click the "Next" Button');
  }, { type: 'container', profile: { stepPause: 20 } });
});
`;

test("a step's resolved view exports as a profile, its settings noting where they came from", async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC,
    'profiles/default/profile.ts': 'export default profile({ phrasePause: 120 });\n',
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=p.spec.ts`);
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const line = ws.getAllBlocks(true).find((x: any) => x.type === 'pb_line');
    (window as any).pbExportBlockView(line);
  });
  await page.waitForSelector('#profile-ask form input[name="to"]');
  await page.fill('#profile-ask form input[name="to"]', 'Quiet');
  await page.click('#profile-ask form button[type="submit"]');
  await page.waitForFunction(() =>
    /^Exported .* 2 settings to Quiet/.test(document.querySelector('#status')!.textContent ?? ''),
  );
  const pf = readFileSync(join(dir, 'profiles', 'Quiet', 'profile.ts'), 'utf8');
  assert.match(pf, /\/\/ from master\n {2}phrasePause: 120,/);
  assert.match(pf, /\/\/ from container "Quiet part"\n {2}stepPause: 20,/);
});
