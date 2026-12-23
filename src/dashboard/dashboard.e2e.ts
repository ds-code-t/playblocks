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

const rows = (p: Page) => p.locator('#runs tbody tr[data-run]').count();

test('the built static site: list, filters, detail, timeline, extra source, live refresh', async (t) => {
  // Records, built sites, and the live output all live in one temp folder, removed when the test ends.
  const base = tempDir(t, 'pb-dash-');
  const local = join(base, 'local');
  const t0 = Date.UTC(2026, 11, 1, 10);
  const mine: Parameters<typeof writeLaunch>[3] = [
    { title: 'checkout', status: 'passed', entity: ['account', 'ACC-1'], tag: '@smoke', ms: 4000 },
    {
      title: 'refund',
      status: 'failed',
      error: ['entity', 'case CASE-7 missing'],
      entity: ['case', 'CASE-7'],
      ms: 2000,
      entries: [
        { id: 1, t: 0, k: 'test', msg: 'refund', ok: false, d: { failed: 2 } },
        { id: 2, t: 10, k: 'step', st: 1, msg: 'open' },
        { id: 3, t: 120, k: 'step', st: 2, msg: 'pay', ok: false },
      ],
    },
    { title: 'search', status: 'passed', error: ['environmental', 'net::ERR_CONNECTION_REFUSED'], ms: 1000 },
  ];
  writeLaunch(local, '20261201-100000-aaaa', t0, mine);
  // The shared one has the same launch, published, and one of another machine.
  const shared = join(base, 'shared');
  writeLaunch(shared, '20261201-100000-aaaa', t0, mine);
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
        .locator('#runs tbody tr[data-run]')
        .innerText()
        .then((t) => t.includes('search')),
      true,
    );
    await page.selectOption('#f-scope', '');
    await page.selectOption('#f-status', 'failed');
    assert.equal(await rows(page), 1);
    await page.click('#runs tbody tr[data-run]');
    assert.match(
      await page.locator('#detail').innerText(),
      /the test's first failure: pay[\s\S]*boom[\s\S]*case=CASE-7/i,
    );
    await page.selectOption('#f-status', '');
    await page.selectOption('#f-tag', '@smoke');
    assert.equal(await rows(page), 1);
    await page.selectOption('#f-tag', '');
    await page.selectOption('#f-commit', 'abc1234def');
    assert.equal(await rows(page), 3);
    // The URL carries the filters, so views can be shared.
    assert.match(page.url(), /commit=abc1234def/);
    await page.click('#f-clear');

    // The search box reads the one-line search: key:value filters and plain words.
    const all = await rows(page);
    await page.fill('#f-text', 'status:failed');
    await page.locator('#f-text').dispatchEvent('input');
    assert.equal(await rows(page), 1);
    await page.fill('#f-text', '-status:failed');
    await page.locator('#f-text').dispatchEvent('input');
    assert.equal(await rows(page), all - 1);
    await page.fill('#f-text', '');
    await page.locator('#f-text').dispatchEvent('input');

    // Entities: the failing one first; its card links its uses, its tests and runs back to the list.
    // The filters of the list, which this page does not read, are away.
    await page.click('#view-entities');
    const entities = page.locator('#entities-view .entities .en-rows li');
    assert.match(await entities.first().innerText(), /case=CASE-7 1 run, 1 failed, 1 test/);
    assert.equal(await page.locator('#entities-view .en-rows li.bad').count(), 1);
    assert.equal(await page.locator('#filters').isHidden(), true);
    await entities.first().locator('button').click();
    const card = page.locator('[data-entity-card="case=CASE-7"]');
    assert.match(await card.innerText(), /1 run of 1 test used it; 1 failed/);
    assert.match(await card.locator('.en-rows li').innerText(), /mention refund open/);
    assert.equal(
      await card.locator('.en-rows li a').getAttribute('href'),
      'flip.html?run=20261201-100000-aaaa%2Frefund-1-r0&at=50&show=entities',
    );
    await card.locator('[data-test="refund"]').click();
    assert.equal(await page.inputValue('#f-text'), 'refund');
    assert.equal(await page.locator('#entities-view').isHidden(), true);
    await page.fill('#f-text', '');
    await page.locator('#f-text').dispatchEvent('input');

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
    // A run that both have is there once, with its own steps and errors once.
    assert.equal(await rows(merged), 4);
    assert.equal(await merged.locator('#count').innerText(), '4 runs');
    assert.match(await merged.locator('#sources').innerText(), /2 sources/);
    const alone = await browser.newPage();
    await alone.goto(a.url);
    for (const p of [alone, merged]) await p.locator('#runs tbody tr', { hasText: 'refund' }).click();
    const detail = (p: Page) => p.locator('#detail').innerText();
    assert.equal(await detail(merged), await detail(alone));
    // A use in another dashboard's run opens its flip book there.
    await merged.click('#view-entities');
    await merged.locator('#entities-view .en-rows button', { hasText: 'user=u1' }).click();
    assert.equal(
      await merged.locator('[data-entity-card] .en-rows a').getAttribute('href'),
      `${b.url}flip.html?run=20261130-090000-cccc%2Fshared-login-0-r0&at=50&show=entities`,
    );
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

test('linked run details, launch lanes, event toggles, zoom, pan, range select, and 2,000 runs', async (t) => {
  const base = tempDir(t, 'pb-dash2-');
  const results = join(base, 'results');
  const t0 = Date.UTC(2026, 11, 1, 10);
  writeLaunch(results, '20261201-100000-aaaa', t0, [
    { title: 'checkout', status: 'passed', entity: ['account', 'ACC-1', 'write'] },
    { title: 'refund', status: 'failed', error: ['entity', 'boom'], entity: ['case', 'CASE-7', 'read'] },
  ]);
  // A big launch, to check that the list and the timeline stay responsive.
  writeLaunch(
    results,
    '20261201-120000-bbbb',
    t0 + 7_200_000,
    Array.from({ length: 2000 }, (_, i) => ({ title: `bulk ${i}`, status: 'passed', ms: 400 })),
  );
  const site = join(base, 'site');
  await buildSite(results, site);
  const s = await listen(site);
  t.after(() => s.close());
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const started = Date.now();
  await page.goto(s.url);
  await page.waitForSelector('body[data-ready]');
  assert.match(await page.locator('#count').innerText(), /^2002 runs/);
  // Only the rows on screen are drawn; scrolling draws the rest.
  const drawn = await rows(page);
  assert.ok(drawn > 5 && drawn < 120, `${drawn} rows drawn`);
  await page.locator('#list-scroll').evaluate((e) => {
    e.scrollTop = e.scrollHeight;
  });
  await page.waitForFunction(() =>
    document.querySelector('#runs tbody tr[data-run]:last-of-type')?.textContent?.includes('checkout'),
  );
  assert.ok(Date.now() - started < 15_000);

  // Run details are grouped and linked: the failed step links to its screenshot, entities show their use.
  await page.fill('#f-text', 'refund');
  await page.click('#runs tbody tr[data-run]');
  for (const g of ['features', 'data', 'artifacts', 'commit'])
    assert.equal(await page.locator(`#detail [data-group="${g}"]`).count(), 1, g);
  const shot = page.locator('#d-steps li.bad a.chip', { hasText: 'screenshot' });
  assert.match(
    (await shot.getAttribute('href'))!,
    /^records\/20261201-100000-aaaa\/refund-1-r0\/attachments\/0-shot\.png$/,
  );
  await page.waitForFunction(
    () => (document.querySelector('#detail img.shot') as HTMLImageElement)?.naturalWidth === 1,
  );
  assert.match(await page.locator('#d-entities').innerText(), /50 ms case=CASE-7 read open/);
  assert.match(await page.locator('[data-group="commit"]').innerText(), /abc1234def on main/);
  // Toggles hide an event type everywhere.
  assert.equal(await page.locator('#detail .logs').count(), 1);
  await page.uncheck('#show-logs');
  assert.equal(await page.locator('#detail .logs').count(), 0);
  assert.equal(await page.locator('#runs thead th', { hasText: 'Logs' }).count(), 0);
  assert.match(page.url(), /hide=logs/);
  await page.check('#show-logs');
  await page.fill('#f-text', '');

  // Timeline: runs under their launch, with counts and span.
  await page.click('#view-timeline');
  const heads = page.locator('#timeline .launch-head');
  assert.match(await heads.first().innerText(), /20261201-120000-bbbb[\s\S]*2000 passed · 0 failed/);
  // Wheel zooms around the pointer; dragging pans; both change the axis.
  const axis = () => page.locator('#tl-axis .tick').allInnerTexts();
  const box = (await page.locator('#tl-axis .track').boundingBox())!;
  const before = await axis();
  await page.mouse.move(box.x + box.width * 0.9, box.y + 60);
  await page.mouse.wheel(0, -400);
  await page.waitForFunction(
    (b) => JSON.stringify([...document.querySelectorAll('#tl-axis .tick')].map((e) => e.textContent)) !== b,
    JSON.stringify(before),
  );
  const zoomed = await axis();
  await page.mouse.move(box.x + box.width * 0.5, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, box.y + 60, { steps: 5 });
  await page.mouse.up();
  assert.notDeepEqual(await axis(), zoomed);
  // Shift-drag selects a time range, which becomes the From/To filter.
  await page.keyboard.down('Shift');
  await page.mouse.move(box.x + box.width * 0.2, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + 60, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  assert.notEqual(await page.inputValue('#f-from'), '');
  assert.notEqual(await page.inputValue('#f-to'), '');
  // Live follows the clock; panning pauses it.
  await page.click('#live');
  assert.equal(await page.getAttribute('#live', 'aria-pressed'), 'true');
  const end = (await axis()).at(-1);
  const recent = await page.evaluate(() =>
    [0, 1000, 2000].map((d) => new Date(Date.now() - d).toLocaleTimeString()),
  );
  assert.ok(recent.includes(end!), `${end} is now (${recent})`);
  await page.mouse.move(box.x + box.width * 0.5, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + 60, { steps: 3 });
  await page.mouse.up();
  assert.equal(await page.getAttribute('#live', 'aria-pressed'), 'false');
  // The log scale gives recent time more room.
  await page.check('#log');
  assert.ok((await axis()).length === 6);
});

test('the timeline follows what is picked: links lit, steps opened, versions searchable, details along the bottom', async (t) => {
  const base = tempDir(t, 'pb-dash-pick-');
  const local = join(base, 'local');
  const t0 = Date.UTC(2026, 11, 2, 10);
  writeLaunch(
    local,
    '20261202-100000-aaaa',
    t0,
    [
      {
        title: 'open account',
        status: 'passed',
        entity: ['account', 'ACC-9'],
        appVersion: ['Portal', '2.4.1'],
      },
      { title: 'close account', status: 'failed', entity: ['account', 'ACC-9'], error: ['entity', 'closed'] },
      { title: 'browse', status: 'passed' },
    ],
    'abc1234def',
    { node: '24.1.0', playwright: '1.56.1', playblocks: '0.0.0' },
  );
  const site = join(base, 'site');
  await buildSite(local, site);
  const a = await listen(site);
  t.after(() => a.close());
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${a.url}?view=timeline`);
  await page.waitForSelector('body[data-ready]');
  assert.equal(await page.locator('#timeline .lane').count(), 3);
  await page.locator('#timeline .lane', { hasText: 'open account' }).click();
  // The picked run opens into its two steps; the run sharing its account is linked, with why.
  assert.equal(await page.locator('#timeline .lane.step-row').count(), 2);
  assert.equal(
    await page
      .locator('#timeline .lane.sel:not(.step-row)')
      .innerText()
      .then((s) => s.includes('open account')),
    true,
  );
  assert.match(await page.locator('#timeline .lane.linked').innerText(), /close account\s*account=ACC-9/);
  assert.ok(await page.locator('main.timeline-on #detail').isVisible());
  // Versions are links to the runs that used them.
  assert.match(await page.locator('#detail .versions').innerText(), /Playwright 1\.56\.1.*Portal 2\.4\.1/s);
  await page.press('body', 'Escape');
  assert.equal(await page.locator('#timeline .lane.step-row').count(), 0);
  await page.click('#view-list');
  await page.fill('#f-text', 'version:Portal=2.4');
  assert.equal(await rows(page), 1);
  await page.fill('#f-text', 'version:playwright=1.56 -status:failed');
  assert.equal(await rows(page), 2);
});

test('the entities of every run: narrowed by kind and by words, one opened and left again', async (t) => {
  const base = tempDir(t, 'pb-dash-entities-');
  const local = join(base, 'local');
  writeLaunch(
    local,
    '20261204-100000-aaaa',
    Date.UTC(2026, 11, 4, 10),
    Array.from({ length: 12 }, (_, i) => ({
      title: `test ${i}`,
      status: i === 7 ? 'failed' : 'passed',
      entity: [i % 2 ? 'order' : 'account', `ID-${i}`] as [string, string],
      also: [['case', 'CASE-1']] as [string, string][],
    })),
  );
  const site = join(base, 'site');
  await buildSite(local, site);
  const a = await listen(site);
  t.after(() => a.close());
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`${a.url}?view=entities`);
  await page.waitForSelector('body[data-ready]');
  const list = page.locator('#entities-view .entities');
  const texts = () => list.locator('.en-rows li').allInnerTexts();
  // Those of failing runs first, the most used of them before the rest.
  assert.equal((await texts()).length, 13);
  assert.match((await texts())[0], /case=CASE-1 12 runs, 1 failed, 12 tests/);
  assert.match((await texts())[1], /order=ID-7 1 run, 1 failed, 1 test/);
  // A kind alone, with another beside it, and all of them again.
  const kind = (k: string) => list.locator(`.en-filters [data-kind="${k}"]`);
  await kind('order').click();
  assert.equal((await texts()).length, 6);
  assert.equal(await kind('account').getAttribute('aria-pressed'), 'false');
  await kind('case').click({ modifiers: ['Shift'] });
  assert.equal((await texts()).length, 7);
  await kind('case').click({ modifiers: ['Shift'] });
  await list.locator('input[type="search"]').fill('id-1');
  assert.equal((await texts()).length, 2);
  // An entity that appeared with it is one click away; the list is as it was left.
  await list.locator('.en-rows button', { hasText: /order=ID-1 / }).click();
  assert.equal(await list.isHidden(), true);
  await page.click('[data-open-entity="case=CASE-1"]');
  assert.match(
    await page.locator('[data-entity-card="case=CASE-1"]').innerText(),
    /12 runs of 12 tests used it/,
  );
  await page.locator('[data-entity-card] a', { hasText: 'all entities' }).click();
  assert.equal((await texts()).length, 2);
  await list.locator('input[type="search"]').fill('');
  await kind('order').click();
  assert.equal((await texts()).length, 13);
});
