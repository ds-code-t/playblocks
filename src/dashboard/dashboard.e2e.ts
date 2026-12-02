import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { removeTemp, tempDir } from '../../scripts/testkit.ts';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { writeLaunch } from './fakerecords.ts';
import { buildSite, serveDashboard, staticServer } from './index.ts';

async function listen(root: string): Promise<{ url: string; close: () => void }> {
  const s = staticServer(root);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${(s.address() as { port: number }).port}/`, close: () => s.close() };
}

const rows = (p: Page) => p.locator('#runs tbody tr').count();

test('the built static site: list, filters, detail, timeline, extra source, live refresh', async (t) => {
  // Records, built sites, and the live output all live in one temp folder, removed when the test ends.
  const base = tempDir(t, 'pb-dash-');
  const local = join(base, 'local');
  const t0 = Date.UTC(2026, 11, 1, 10);
  writeLaunch(local, '20261201-100000-aaaa', t0, [
    { title: 'checkout', status: 'passed', entity: ['account', 'ACC-1'], tag: '@smoke', ms: 4000 },
    {
      title: 'refund',
      status: 'failed',
      error: ['entity', 'case CASE-7 missing'],
      entity: ['case', 'CASE-7'],
      ms: 2000,
    },
    { title: 'search', status: 'passed', error: ['environmental', 'net::ERR_CONNECTION_REFUSED'], ms: 1000 },
  ]);
  const shared = join(base, 'shared');
  writeLaunch(
    shared,
    '20261130-090000-cccc',
    t0 - 86_400_000,
    [{ title: 'shared login', status: 'passed', entity: ['user', 'u1'] }],
    'fff0000aaa',
  );

  const site = join(base, 'local-site');
  const sharedSite = join(base, 'shared-site');
  await buildSite(local, site);
  await buildSite(shared, sharedSite);
  // Each server and the browser are closed when the test ends, even if a later step throws.
  const a = await listen(site);
  t.after(() => a.close());
  const b = await listen(sharedSite);
  t.after(() => b.close());
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  {
    const page = await browser.newPage();
    await page.goto(a.url);
    await page.waitForSelector('body[data-ready]');
    assert.equal(await rows(page), 3);
    await page.fill('#f-entity', 'case=CASE-7');
    assert.equal(await rows(page), 1);
    await page.fill('#f-entity', '');
    await page.selectOption('#f-scope', 'environmental');
    assert.equal(
      await page
        .locator('#runs tbody tr')
        .innerText()
        .then((t) => t.includes('search')),
      true,
    );
    await page.selectOption('#f-scope', '');
    await page.selectOption('#f-status', 'failed');
    assert.equal(await rows(page), 1);
    await page.click('#runs tbody tr');
    assert.match(await page.locator('#detail').innerText(), /failed pay[\s\S]*boom[\s\S]*case=CASE-7/i);
    await page.selectOption('#f-status', '');
    await page.selectOption('#f-tag', '@smoke');
    assert.equal(await rows(page), 1);
    await page.selectOption('#f-tag', '');
    await page.selectOption('#f-commit', 'abc1234def');
    assert.equal(await rows(page), 3);
    // The URL carries the filters, so views can be shared.
    assert.match(page.url(), /commit=abc1234def/);
    await page.click('#f-clear');

    // Timeline: rewind to the start and play forward.
    await page.click('#view-timeline');
    assert.equal(await page.locator('#timeline .lane').count(), 3);
    await page.locator('#cursor').fill('0');
    await page.locator('#cursor').dispatchEvent('input');
    assert.equal(await page.locator('#at-cursor [data-running]').innerText(), '1');
    assert.equal(await page.locator('#timeline .lane').count(), 1);
    await page.locator('#cursor').fill('1000');
    await page.locator('#cursor').dispatchEvent('input');
    assert.equal(await page.locator('#at-cursor [data-failed]').innerText(), '1');
    assert.equal(await page.locator('#at-cursor [data-passed]').innerText(), '2');
    await page.click('#play');
    await page.waitForFunction(() => document.querySelector('#play')?.textContent === 'Play', null, {
      timeout: 10_000,
    });

    // A local dashboard can also read a shared index.
    const merged = await browser.newPage();
    await merged.goto(`${a.url}?src=${encodeURIComponent(`${b.url}index.db`)}`);
    await merged.waitForSelector('body[data-ready]');
    assert.equal(await rows(merged), 4);
    assert.match(await merged.locator('#sources').innerText(), /2 sources/);
  }

  // Live: the served dashboard picks up new records.
  const live = await serveDashboard({
    resultsDir: local,
    outDir: join(base, 'live'),
    every: 200,
  });
  t.after(() => live.stop());
  // After-hooks run in order: remove the folder again once the live server (which rebuilds its index
  // every 200 ms) has stopped.
  t.after(() => removeTemp(base));
  {
    const page = await browser.newPage();
    await page.goto(`${live.url}?poll=300`);
    await page.waitForSelector('body[data-ready]');
    assert.equal(await rows(page), 3);
    writeLaunch(local, '20261201-120000-dddd', t0 + 7_200_000, [{ title: 'new run', status: 'passed' }]);
    await page.waitForFunction(() => document.querySelectorAll('#runs tbody tr').length === 4, null, {
      timeout: 10_000,
    });
  }
});
