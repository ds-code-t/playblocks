// What a save keeps of an element and of a value read as a type: the element as it was, however the
// page changed since, and found again by its name; the value with its type and how it came, in the
// record and in another worker, where dates are written another way.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags, flagsNow } from '../records/index.ts';
import { resolve } from '../template/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
});
after(async () => {
  clearLooseFlags();
  await browser?.close();
});

const ORDERS = `<title>Orders</title>
<table aria-label="Orders">
  <tr><td>Ada</td><td><a href="/orders/7">Order 7</a></td><td>$40.00</td><td><button onclick="told('ada')">Open</button></td></tr>
  <tr><td>Bo</td><td><a href="/orders/8" onclick="told('link'); return false">Order 8</a></td><td>$1,200.00</td><td><button onclick="told('bo')">Open</button></td></tr>
  <tr><td>Cy</td><td><a href="/orders/9">Order 9</a></td><td>$7.00</td><td><button onclick="told('cy')">Open</button></td></tr>
</table>
<label>Due <input value="12/24/2026"></label>
<img alt="Logo" src="data:," width="9" height="9">
<p id="told"></p>
<script>function told(x) { document.getElementById('told').textContent += x + ' '; }</script>`;

for (const how of ['page', 'session'] as const)
  test(`a saved element is itself, as it was when it was saved (${how})`, async () => {
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    const run = (s: string) =>
      how === 'page' ? runSentence(page, s, { timeout: 600 }) : runOnDriver(host, s, { timeout: 600 });
    const told = () => page.locator('#told').textContent();
    await page.setContent(ORDERS);
    clearLooseFlags();
    await withScope('test', 'kept', async () => {
      await run('save the 2nd Row as "r"');
      await run('save every Row as "rows"');
      await run('save the "Order 8" Link as "link"');
      await run('save the "Due" Textbox as "due"');
      await run('save the "Due" Textbox date as "day"');
      // Alone it is its value; its parts go by name, the attributes of its markup too.
      assert.equal(resolve('{{r}}'), 'Bo Order 8 $1,200.00 Open');
      assert.equal(resolve('{{r.type}}'), 'Row');
      assert.equal(resolve('{{due}} is typed'), '12/24/2026 is typed');
      assert.equal(resolve('{{due.label}}'), 'Due');
      assert.equal(resolve('{{link.attribute.href}}'), '/orders/8');
      assert.equal(resolve('{{(due & "!")}}'), '12/24/2026!');
      // Read as a type, it is one of that type and no element.
      assert.equal(resolve('{{day.month}}'), 12);
      assert.equal(resolve('{{(day > "2026-12-01")}}'), true);
      // The rows change places, and one says something else.
      await page.evaluate(() => {
        const rows = [...document.querySelectorAll('tr')];
        rows[1].cells[2].textContent = '$1.00';
        rows[0].before(rows[2]);
      });
      assert.equal(resolve('{{r.text}}'), 'Bo Order 8 $1,200.00 Open', 'as it was');
      assert.equal(resolve('{{rows[1].text}}'), 'Bo Order 8 $1,200.00 Open');
      assert.equal(resolve('{{$count(rows)}}'), 3);
      assert.equal(resolve('{{rows[-1]}}'), 'Cy Order 9 $7.00 Open');
      // A step that names one finds it where it is now, a row of a list by its place too.
      await run('ensure the "$1.00" Cell in {{r}} is visible');
      await run('click the "Open" Button in {{r}}');
      await run('click the "Open" Button in {{rows[2]}}');
      await run('click {{link}}');
      assert.equal(await told(), 'bo cy link ');
      // The whole table made anew: what was kept stays, and is said to be gone from the page.
      await page.evaluate(() => (document.querySelector('table')!.innerHTML = ''));
      assert.equal(resolve('{{rows[0].text}}'), 'Ada Order 7 $40.00 Open');
      await assert.rejects(run('click the "Open" Button in {{r}}'));
      // A picture with no words has no value, and is a thing all the same.
      await run('save the 1st Image as "pic"');
      assert.equal(resolve('{{pic.type}}'), 'Image');
      assert.throws(() => resolve('{{$required(pic)}}'), /pic/);
    });
    assert.ok(!flagsNow().some((f) => /is used instead/.test(String(f.detail))));
  });

const CONFIG = `import { defineConfig } from 'playblocks';
export default defineConfig({ workers: 1 });
`;
const SPEC = `import { expect } from '@playwright/test';
import { flow, pb, profile, test } from 'playblocks';
const HTML = '<table><tr><td>Ada</td><td>12/10/2026</td></tr><tr><td>Bo</td><td>01/02/2027</td></tr></table>';
flow('Look', { inputs: { of: { kind: 'data' } } }, async () => {
  await pb('ensure "{{of.row.type}}" is "Row"');
});
const open = async (page) => {
  await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
  await page.goto('https://shop.test/');
};
test('saves', async ({ page }) => {
  profile({ dateOrder: 'month-first' });
  await open(page);
  await pb('save the 2nd Cell date to the run as "due"');
  await pb('save "1,234.50" number to the run as "total"');
  await pb('save the 2nd Row to the run as "row"');
  await pb('save "hush-55" mask to the run as "pin"');
  await pb('save /ada|bo/i to the run as "who"');
  await pb('fail the test with "a new worker comes after this"');
});
test('reads', async ({ page }) => {
  profile({ dateOrder: 'day-first' });
  await pb('ensure {{due.month}} is 12');
  await pb("ensure {{due}}'s month is 12");
  await pb('ensure {{due}} is before "2026-12-11"');
  await pb("ensure {{(due = '2026-12-10')}} is true");
  await pb('ensure {{total}} is "1234.5" number');
  await pb('ensure "{{row.type}}: {{row.text}}" is "Row: Bo 01/02/2027"');
  await open(page);
  await pb('ensure {{row}} contains "Bo"');
  await pb('ensure the Cells are visible, then ensure the 1st Cell is {{who}}');
  await expect(pb('ensure the 1st Cell is not {{who}}', { timeout: 300 })).rejects.toThrow();
  // A masked text of the run is that text to a step, and its key to nobody.
  await page.setContent('<label>Password <input type="password"></label>');
  await pb('set the "Password" Textbox to {{pin}}');
  await expect(page.locator('input')).toHaveValue('hush-55');
  await pb('ensure {{pin}} is "hush-55"');
  // In a map given to a flow it is the element still.
  await pb('run "Look" passing {{({"of": {"row": row} })}}');
});
`;

test('another worker, and the record, have a saved value with its type', async (t) => {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 't.spec.ts': SPEC });
  let said = '';
  await runTests(dir, {}).catch((e) => (said = String((e as Error).message)));
  assert.match(said, /1 failed, 1 passed/, said);
  const saves = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('log.jsonl'))
    .flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean))
    .map((l) => JSON.parse(l) as { k?: string; msg?: string; d?: Record<string, unknown> })
    .filter((e) => e.k === 'save' && / to run$/.test(e.msg ?? ''));
  // What was masked is in the record by its key alone.
  assert.match(JSON.stringify(saves.find((e) => /pin/.test(e.msg!))), /"value":"\[~mask: pbm-[^"]+~\]"/);
  assert.deepEqual(
    saves.filter((e) => !/pin/.test(e.msg!)).map((e) => [e.msg, e.d]),
    [
      ['save due to run', { value: '12/10/2026', type: 'date', original: '12/10/2026' }],
      ['save total to run', { value: 1234.5, type: 'number', original: '1,234.50' }],
      ['save row to run', { value: 'Bo 01/02/2027', type: 'Row', original: 'the 2nd Row' }],
      ['save who to run', { value: 'ada|bo', type: 'regex', original: '/ada|bo/i' }],
    ],
  );
});

const ELSEWHERE = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
const HTML = '<table>' + ['Ada', 'Bo'].map((n) => '<tr><td>' + n + '</td><td><button>Pick</button></td></tr>').join('') + '</table>';
const open = async (page) => {
  await page.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
  await page.goto('https://shop.test/');
};
/** What each line says of a page that draws the same things again: why it failed, or that it held. */
async function asks(page, name, says) {
  await open(page);
  for (const line of [
    'click {{k}}',
    'ensure the 2nd Row contains {{k}}',
    'ensure the 2nd Row does not contain {{k}}',
    'ensure the Row with {{k}} is visible',
    'ensure {{k}} is visible',
    'ensure {{k}} is not visible',
    'ensure {{k}} exists',
    'ensure {{k}} does not exist',
    'ensure {{k}} is in the 2nd Row',
    "ensure {{k}}'s label is \\"Pick\\"",
  ])
    await expect(pb(line.replace('{{k', '{{' + name), { timeout: 300 }), line).rejects.toThrow(says);
  for (const line of [
    'ensure {{k}} is "Pick"',
    'ensure {{k}} contains "Pi"',
    'ensure the 1st Row contains {{k.text}}',
    'ensure "{{k.type}}" is "Button"',
    'ensure the 2nd Row contains {{k.query}}',
    'ensure the 1st Row does not contain {{k.query}}',
    'click {{k.query}}',
  ])
    await pb(line.replace('{{k', '{{' + name), { timeout: 300 });
}
const OTHER = /{{k}} belongs to the page of the test that saved it, and not to this one[^]*{{k\\.text}} is what it said/;
test('keeps', async ({ page }) => {
  await open(page);
  await pb('save the 2nd "Pick" Button to the run as "k"');
  // On its own page it is one thing, whichever way its name is written.
  for (const name of ['k', 'run: k'])
    for (const line of ['click {{k}}', 'ensure the 2nd Row contains {{k}}', 'ensure the 1st Row does not contain {{k}}', 'ensure {{k}} is visible'])
      await pb(line.replace('{{k', '{{' + name));
  // Another of the test's own under that name: each reference reads its layer.
  await pb('save the 1st "Pick" Button as "k"');
  await pb('ensure the 1st Row contains {{k}}, then ensure the 2nd Row contains {{run: k}}');
});
test('the next test of the same worker', async ({ page }) => {
  await asks(page, 'k', OTHER);
  await asks(page, 'run: k', OTHER);
  await pb('fail the test with "a new worker comes after this"');
});
test('another worker', async ({ page }) => {
  await asks(page, 'k', OTHER);
  await asks(page, 'run: k', OTHER);
});
test.describe.serial('two tests of one page', () => {
  let shared;
  test.beforeAll(async ({ browser }) => {
    shared = await browser.newPage();
    await open(shared);
  });
  test.afterAll(() => shared.close());
  test('keeps it there', () => pb('save the 2nd "Pick" Button to the run as "there"', { page: shared }));
  test('has it there', async () => {
    for (const line of ['ensure the 2nd Row contains {{there}}', 'ensure the 1st Row does not contain {{there}}', 'click {{there}}'])
      await pb(line, { page: shared });
  });
});
test('a page closed in the same test', async ({ page, context }) => {
  await open(page);
  await pb('save the 2nd "Pick" Button as "mine"');
  const next = await context.newPage();
  await page.close();
  await open(next);
  await expect(pb('click {{mine}}', { page: next, timeout: 300 })).rejects.toThrow(/{{mine}} belongs to a page that is closed/);
});
`;

test('a kept thing is of its own page: another test or worker is told so, and never finds it by its words', async (t) => {
  const dir = freshProject(t, { 'playwright.config.ts': CONFIG, 't.spec.ts': ELSEWHERE });
  let said = '';
  await runTests(dir, {}).catch((e) => (said = String((e as Error).message)));
  assert.match(
    said,
    /^1 failed, 5 passed: t\.spec\.ts:\d+ the next test of the same worker: .*a new worker comes/,
  );
});
