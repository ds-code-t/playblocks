// A published dashboard with a light index: a run's steps, logs and whole error come from its own
// file when it is opened, and the timeline marks where PlayBlocks' or an app's version changes.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { tempDir } from '../../scripts/testkit.ts';
import { detectBrowsers } from '../config/index.ts';
import { writeLaunch } from './fakerecords.ts';
import { buildSite, staticServer } from './index.ts';

test('a light site fetches a run file on open, and marks version changes', async (t) => {
  const base = tempDir(t, 'pb-dash-light-');
  const local = join(base, 'local');
  const t0 = Date.UTC(2026, 11, 3, 10);
  const long = ['card declined', 'line two', 'line three', 'line four: kept in the run file'].join('\n');
  writeLaunch(
    local,
    '20261203-100000-aaaa',
    t0,
    [{ title: 'pay', status: 'passed', appVersion: ['Shop', '2.4.1'], log: 'paid once' }],
    'abc1234def',
    {
      node: '22',
      playblocks: '0.9.0',
    },
  );
  writeLaunch(
    local,
    '20261203-110000-bbbb',
    t0 + 3_600_000,
    [{ title: 'refund', status: 'failed', error: ['test', long], appVersion: ['Shop', '2.4.2'] }],
    'abc1234def',
    { node: '22', playblocks: '1.0.0' },
  );
  const site = join(base, 'site');
  await buildSite(local, site, { light: true });
  const s = staticServer(site);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  t.after(() => s.close());
  const url = `http://127.0.0.1:${(s.address() as { port: number }).port}/`;
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const fetched: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/details/')) fetched.push(r.url());
  });
  await page.goto(url);
  await page.waitForSelector('body[data-ready]');
  assert.equal(await page.locator('#runs tbody tr[data-run]').count(), 2);
  assert.equal(fetched.length, 0, 'nothing of a run is fetched before it is shown');
  await page.locator('#runs tbody tr[data-run]', { hasText: 'refund' }).click();
  await page.waitForFunction(() =>
    /line four: kept in the run file/.test(document.querySelector('#detail')?.textContent ?? ''),
  );
  assert.match(await page.locator('#detail').innerText(), /failed pay/);
  assert.equal(fetched.length, 1);
  // An opened run's log has its own search; the search above finds runs by their details only.
  await page.locator('#runs tbody tr[data-run]', { hasText: 'pay' }).first().click();
  await page.waitForSelector('#detail .log-find');
  await page.fill('#detail .log-find', 'nothing like this');
  assert.equal(await page.locator('#detail ul.logs li').count(), 0);
  await page.fill('#detail .log-find', 'paid');
  assert.equal(await page.locator('#detail ul.logs li').count(), 1);
  // The timeline: the later run is marked where both versions changed.
  await page.click('#view-timeline');
  const mark = page.locator('#timeline .lane', { hasText: 'refund' }).locator('.mark.version');
  await mark.waitFor();
  assert.equal(await mark.getAttribute('title'), 'PlayBlocks 0.9.0 → 1.0.0; Shop 2.4.1 → 2.4.2');
  assert.equal(
    await page.locator('#timeline .lane', { hasText: 'pay' }).first().locator('.mark.version').count(),
    0,
  );
});
