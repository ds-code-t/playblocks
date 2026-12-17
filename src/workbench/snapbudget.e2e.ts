// wb.snap's time budget (the open gaps, 2026-12-17): a snapshot says how long it took, and one that
// runs past its budget leaves the rest out and says so. Also measures a long test, lean and deep, and
// opens it within wb.open's wait (a 200-step test took 25 s to open, past it, before each line stopped
// asking for every block after it on every change).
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

const N = 200;
const SPEC = `import { pb, test } from 'playblocks';\ntest('a', async () => {\n${Array.from(
  { length: N },
  (_, k) => `  await pb('click the "Save ${k}" Button');\n`,
).join('')}});\n`;

test('wb.snap reports its time and stops at its budget, saying what it left out', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/a.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, any>;
  };
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await agent('wb.open', 'tests/a.spec.ts');
  const lean = await agent('wb.snap');
  const deep = await agent('wb.snap', '--deep', '--max', '100000');
  console.log(
    `wb.snap, ${N} steps: lean ${JSON.stringify(lean.ms)} ${JSON.stringify(lean).length} B; deep ${JSON.stringify(deep.ms)} ${JSON.stringify(deep).length} B`,
  );
  assert.equal(lean.ms.budget, 1000);
  assert.equal(deep.ms.budget, 5000);
  assert.equal(lean.late, undefined);
  assert.equal(deep.late, undefined);
  // A budget too small to read it all: the rest is left out and counted.
  const cutE: Envelope = await main(['wb.snap', '--deep', '--max', '100000', '--within', '1'], {
    out: () => {},
    cwd: dir,
    env: {},
  });
  const cut = cutE.items?.[0] as Record<string, any>;
  assert.ok(cut.late, JSON.stringify(cut.ms));
  assert.ok(cut.late.parts + cut.late.blocks > 0);
  assert.match(cut.late.how, /--within/);
});
