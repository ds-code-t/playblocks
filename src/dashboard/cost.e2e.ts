// What PlayBlocks' own work cost, on the dashboard: a line on a run's page that opens its steps, the
// costliest first, and the Cost page, launch by launch, where only runs kept alike on one machine are
// joined and a change of PlayBlocks' version is marked. A hosted site has them too.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { tempDir } from '../../scripts/testkit.ts';
import { detectBrowsers } from '../config/index.ts';
import { writeLaunch } from './fakerecords.ts';
import { buildSite, staticServer } from './index.ts';

/** A test's log: two steps, the second the costlier, and what was left of the memory. */
function logOf(ms: number, own: number, heap: number, kept: number): Record<string, unknown>[] {
  const cost = (n: number, calls: number) => ({
    own: { ms: n, parts: { tree: n * 0.5, read: n * 0.3 }, calls },
  });
  return [
    {
      id: 1,
      t: 0,
      k: 'test',
      msg: 'x',
      ms,
      d: { ...cost(20, 4), all: own, heap: [heap * 1e6, heap * 1e6 + 11e6] },
    },
    { id: 2, t: 10, k: 'step', p: 1, st: 1, ms: 100, msg: 'open' },
    { id: 3, t: 20, k: 'phrase', p: 2, st: 1, ms: 90, msg: 'open', d: cost(own * 0.2, 10) },
    { id: 4, t: 200, k: 'step', p: 1, st: 2, ms: 300, msg: 'pay' },
    { id: 5, t: 210, k: 'frame', p: 4, st: 2, msg: 'page', ref: ['frame:a'], d: { bytes: kept * 1e6 } },
    { id: 6, t: 220, k: 'phrase', p: 4, st: 2, ms: 290, msg: 'pay', d: cost(own * 0.8, 30) },
  ];
}

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 10);

test("a run's own cost in a line, and launch by launch", async (t) => {
  const base = tempDir(t, 'pb-cost-');
  const results = join(base, 'results');
  for (let i = 0; i < 12; i++) {
    const version = i < 7 ? '0.4.0' : '0.5.0';
    const own = i < 7 ? 1500 + i * 20 : 900 + i * 10;
    writeLaunch(
      results,
      `202612${String(i + 1).padStart(2, '0')}-100000-aaaa`,
      T0 + i * DAY,
      [
        {
          title: 'checkout',
          status: 'passed',
          ms: 4000,
          timeline: 'onFailure',
          machine: 'build-7',
          entries: logOf(4000, own, 66 + i, 1.2),
        },
        ...(i % 3 === 0
          ? [
              {
                title: 'refund',
                status: 'passed',
                ms: 5000,
                timeline: 'dense',
                machine: 'build-7',
                entries: logOf(5000, own * 1.7, 80 + i, 4.9),
              },
            ]
          : []),
        // A run whose log says nothing of it (an older one) is in no chart.
        {
          title: 'search',
          status: 'passed',
          ms: 100,
          entries: [{ id: 1, t: 0, k: 'test', msg: 'x', ms: 100 }],
        },
      ],
      'abc1234def',
      { node: '22', playblocks: version },
    );
  }
  const site = join(base, 'site');
  await buildSite(results, site, { light: true });

  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(site, 'index.db'), { readOnly: true });
  t.after(() => db.close());
  const trend = db.prepare("SELECT * FROM costtrend WHERE launch LIKE '20261201%' ORDER BY timeline").all();
  assert.deepEqual(
    trend.map((r) => ({ ...r })),
    [
      {
        launch: '20261201-100000-aaaa',
        timeline: 'dense',
        machine: 'build-7',
        tests: 1,
        phrases: 2,
        phrase: 1275,
        kept: 4_900_000,
        heap: 80_000_000,
      },
      {
        launch: '20261201-100000-aaaa',
        timeline: 'onFailure',
        machine: 'build-7',
        tests: 1,
        phrases: 2,
        phrase: 750,
        kept: 1_200_000,
        heap: 66_000_000,
      },
    ],
  );
  assert.equal((db.prepare('SELECT count(*) AS n FROM costs').get() as { n: number }).n, 16);
  assert.equal(
    (db.prepare('SELECT count(*) AS n FROM stepcosts').get() as { n: number }).n,
    0,
    "a light index's steps are the run's",
  );

  const server = staticServer(site);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    await browser.close();
    server.close();
    server.closeAllConnections();
  });
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/`);
  await page.waitForSelector('body[data-ready]');

  // The run's page: one line, which opens its steps, the costliest first, each leading to its moment.
  await page.fill('#f-run', '20261201');
  await page.locator('#runs tr[data-run*="20261201"]', { hasText: 'refund' }).click();
  const line = page.locator('pb-own-cost');
  await line.locator('summary').click();
  assert.equal(
    await line.locator('summary').innerText(),
    "PlayBlocks' own: 2.5 s of 5.0 s · kept 4.9 MB · memory 80 to 91 MB",
  );
  await line.locator('tbody tr').nth(1).waitFor();
  const steps = await line.locator('tbody tr').allInnerTexts();
  assert.deepEqual(
    steps.map((s) => s.split('\t')),
    [
      ['2. pay', '300 ms', '2.0 s', 'the tree 1,020, reading 612', '30'],
      ['1. open', '100 ms', '510 ms', 'the tree 255, reading 153', '10'],
    ],
  );
  assert.match(
    (await line.locator('tbody a').first().getAttribute('href'))!,
    /^flip\.html\?run=20261201.*&step=2$/,
  );
  await page.locator('#runs tr[data-run*="20261201"]', { hasText: 'search' }).click();
  assert.equal(await line.count(), 0, 'a run that says nothing has no line');

  // The Cost page: a line for each way of keeping, each number on a scale of its own.
  await page.click('#view-cost');
  const chart = page.locator('pb-own-trend .own-chart');
  await chart.first().waitFor();
  assert.equal(await chart.count(), 3);
  // It is about every launch: the filters and the run opened before are away.
  assert.deepEqual(
    [await page.locator('#filters').isVisible(), await page.locator('#detail').isVisible()],
    [false, false],
  );
  assert.deepEqual(await page.locator('.own-legend li').allInnerTexts(), ['dense', 'onFailure']);
  assert.deepEqual(
    await page
      .locator('[data-chart="phrase"] .own-line')
      .evaluateAll((all) => all.map((g) => g.querySelectorAll('circle').length)),
    [4, 12],
  );
  assert.deepEqual(await page.locator('[data-chart="phrase"] .own-tick').allTextContents(), [
    '0',
    '1.0 s',
    '2.0 s',
    '0.5.0',
  ]);
  // The pointer finds the nearest launch, and says every number there.
  const box = (await chart.first().locator('svg').boundingBox())!;
  await page.mouse.move(box.x + 70, box.y + 60);
  const said = page.locator('.own-readout');
  assert.match(
    await said.innerText(),
    /PlayBlocks 0\.4\.0[\s\S]*1\.3 s[\s\S]*dense, 1 test[\s\S]*750 ms[\s\S]*1\.2 MB[\s\S]*66 MB[\s\S]*onFailure, 1 test/,
  );
  await page.mouse.move(box.x, box.y - 60);
  assert.equal(await said.count(), 0);
  await chart.first().locator('svg').focus();
  await page.keyboard.press('ArrowLeft');
  assert.match(await said.innerText(), /PlayBlocks 0\.5\.0/);
  // Every number is in the table, newest first.
  await page.locator('.own-table summary').click();
  assert.equal(await page.locator('.own-table tbody tr').count(), 16);
  assert.deepEqual(problems, []);
});
