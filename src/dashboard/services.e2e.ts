// Phase 59: triage, the services list and the dashboard's Services page.
//   - triage finds a test by title or error text, reads its history, says whether it is the same
//     test as at its last pass, and what failed with it;
//   - services.harvest proposes entries from the servers the tests talked to; services.check checks
//     them; the health test records a service entity per service;
//   - the dashboard's Services page shows the services, their last results and the servers seen but
//     not listed.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { buildSite, staticServer } from './site.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const listen = async (t: test.TestContext, body: string) => {
  const s = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(body));
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  t.after(() => s.close());
  return `http://127.0.0.1:${(s.address() as { port: number }).port}`;
};

test('triage, the services list and the Services page', { timeout: 240_000 }, async (t) => {
  const api = await listen(t, '{"ok":true}');
  const shop = await listen(
    t,
    `<!doctype html><title>Shop</title><button>Pay</button><script>fetch('${api}/ping').catch(() => {})</script>`,
  );
  const spec = (pay: string) => `import { pb, test, checkServices } from 'playblocks';
test('checkout', async ({ page }) => {
  await page.goto(process.env.SHOP!);
  await pb('click the "${pay}" Button', { timeout: 1000 });
});
test('another', async ({ page }) => {
  await page.goto(process.env.SHOP!);
  await pb('click the "${pay}" Button', { timeout: 1000 });
});
test('service health @health', async () => {
  await checkServices();
});
`;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'a.spec.ts': spec('Pay'),
    'data/services.yaml': `shop:\n  address: '${shop}/'\n`,
  });
  const env = { ...process.env, SHOP: shop };
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd: dir, env: {} });
  // Run 1 passes; run 2 fails (the button is renamed in the spec: not the same test).
  assert.equal((await runTests(dir, {}, env)).failed, 0);
  writeFileSync(join(dir, 'a.spec.ts'), spec('Buy'));
  // The run's reply says where it failed and names what is there with a close name.
  await assert.rejects(runTests(dir, {}, env), /2 failed.*Did you mean "Pay"\?/s);

  // Triage by title: failing since run 2, not the same test, and another test failed the same way.
  const tr = await cli('triage', 'checkout');
  assert.ok(tr.ok, JSON.stringify(tr.err));
  const r = tr.items![0] as { verdict: string; lines: string[]; history: unknown[] };
  assert.equal(r.history.length, 2);
  const text = r.lines.join('\n');
  assert.match(text, /Failing the last 1 run/);
  assert.match(text, /Not the same test: its code changed/);
  // The changed lines themselves.
  assert.match(text, /- await pb\('click the "Pay" Button'/);
  assert.match(text, /\+ await pb\('click the "Buy" Button'/);

  assert.match(text, /1 other test failed in the same launch with the same message: another/);
  assert.equal(r.verdict, 'the test changed');
  // By the error's text: two tests match, so it asks which.
  const amb = await cli('triage', 'Buy');
  assert.equal(amb.err?.code, 'E_AMBIGUOUS');

  // Harvest: the shop is listed; the API the page called is proposed.
  const h = await cli('services', 'harvest');
  const props = h.items as { name: string; address: string; listed: boolean; tests: number }[];
  assert.ok(props.find((p) => p.address === shop)?.listed);
  const apiProp = props.find((p) => p.address === api)!;
  assert.equal(apiProp.listed, false);
  assert.ok(apiProp.tests >= 1);
  const w = await cli('services', 'harvest', '--write', '--only', apiProp.name);
  assert.deepEqual((w.items![0] as { added: string[] }).added, [apiProp.name]);
  assert.match(readFileSync(join(dir, 'data', 'services.yaml'), 'utf8'), new RegExp(`address: ${api}`));
  // Check now: both answer.
  const c = await cli('services', 'check');
  assert.deepEqual(
    (c.items as { name: string; ok: boolean }[]).map((x) => [x.name, x.ok]),
    [
      ['shop', true],
      [apiProp.name, true],
    ],
  );
  // The health test's entities: the list shows when each last passed.
  const l = await cli('services', 'list');
  const st = l.items![0] as { services: { name: string; lastPassed?: string; tests: string[] }[] };
  assert.ok(st.services.find((s) => s.name === 'shop')?.lastPassed);
  assert.ok(st.services.find((s) => s.name === 'shop')!.tests.includes('checkout'));

  // The Services page.
  const out = join(dir, 'site');
  await buildSite(join(dir, 'playblocks-results'), out);
  const server = staticServer(out);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/?view=services`);
  await page.waitForSelector('[data-service="shop"]');
  assert.match((await page.textContent('[data-service="shop"]')) ?? '', /Last passed: (?!never)/);
  assert.equal(await page.locator('[data-rerun]').count(), 0, 'no Rerun on a static site');
});
