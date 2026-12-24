// A wait waits for what its line says: the loading mark it names and no other, all of several or one of
// them, none, so many, for as long as it says; on a page and on a live session alike. A wait for a
// download or a request takes the one it names, from the last phrase that worked the page on.
import assert from 'node:assert/strict';
import type { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

// Orders loads for a while, Users for good. A press on Add writes a row, and later a second one.
const HTML = `<style>.spinner { width: 40px; height: 40px; background: #888 }</style>
<section aria-label="Orders"><div class="spinner" aria-label="Orders" id="orders"></div></section>
<section aria-label="Users"><div class="spinner" aria-label="Users"></div></section>
<table aria-label="Rows"><tbody id="rows"><tr><td>one</td></tr></tbody></table>
<button onclick="for (const ms of [200, 500]) setTimeout(() => rows.insertRow().insertCell().textContent = ms, ms)">Add</button>
<button onclick="log.push('A')">A</button><button onclick="log.push('B')">B</button>
<script>const log = []; setTimeout(() => orders.remove(), 600)</script>`;

/** A line, what it waits for at least (ms), and how it ends: with what a page gives back, or what it says. */
type Case = [line: string, atLeast: number, ends: unknown];
const CASES: Case[] = [
  ['wait for the "Orders" Loading', 300, true],
  ['wait for the "Users" Loading', 900, /Loading "Users" is still there/],
  ['wait for the Loading', 900, /Loading is still there/],
  ['wait for the Loading in the "Orders" Section', 300, true],
  ['wait for the Loading in the "Users" Section', 900, /still there/],
  // What only the evaluator reads.
  ["wait for the 'Orders' Loading", 300, true],
  ["wait for the 'Users' Loading", 900, /it is still there/],
  ['wait for (the "Orders" Loading)', 300, true],
  ['wait for the "Orders" Loading or 5 seconds', 300, true],
  ['wait for the "Users" Loading or 300 milliseconds', 250, false],
  ['wait for the "Orders" Loading and the "Users" Loading', 900, /^Loading "Users" is still there/],
  ['wait for the "Orders" Loading or the "Users" Loading', 300, true],
  ['wait for the "A" Button and the "Nope" Button', 900, /^Button "Nope" did not appear/],
  ['wait for the "Orders" Loading and the "B" Button, then click it', 300, 'B'],
  ['wait for the "Nope" Button or the "B" Button or 5 seconds, then click the "A" Button', 0, 'A'],
  ['wait for no "A" Button', 900, /Button "A" is still there/],
  ['wait for no "Nope" Button', 0, true],
  ['wait for no Row with exactly 1 Cell', 900, /it is still there/],
  ['click the "Add" Button, then wait for 3 Rows', 300, undefined],
  ['wait for 3 Rows', 900, /wait for 3 Rows: it did not appear/],
  // In a list, each thing keeps its `no` and its number.
  ['wait for no "Orders" Loading and the "B" Button, then click it', 300, 'B'],
  ['wait for no "A" Button and the "B" Button', 900, /: the 1st is still there: timed out/],
  ['click the "Add" Button, then wait for the "B" Button and 3 Rows', 300, undefined],
  ['wait for 2 Rows or no "B" Button', 900, /: the 1st did not appear or the 2nd is still there: timed out/],
  ['click the "Add" Button, then wait for no "B" Button or 2 Rows', 150, undefined],
  ['wait for the Row with exactly 3 Cells or 300 milliseconds', 250, false],
];

for (const how of ['page', 'session'] as const)
  test(`a wait waits for what it names, and as many (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    const wrong: string[] = [];
    for (const [line, atLeast, ends] of CASES) {
      await page.goto('about:blank');
      await page.setContent(HTML);
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      const t0 = Date.now();
      const got = await withScope('test', 'waits', () =>
        how === 'page'
          ? runSentence(page, line, { timeout: 1000 })
          : runOnDriver(host, line, { timeout: 1000 }),
      ).catch((e: Error) => e);
      const ms = Date.now() - t0;
      const pressed = ((await page.evaluate('log')) as string[]).join(', ');
      const failed = got instanceof Error ? got.message.split('\n')[0] : undefined;
      const right =
        ends instanceof RegExp
          ? ends.test(failed ?? '')
          : failed === undefined &&
            (typeof ends === 'string' ? pressed === ends : how === 'session' || got === ends);
      if (!right || ms < atLeast)
        wrong.push(`${line}\n    after ${ms} ms: ${failed ?? JSON.stringify(got)}, pressed "${pressed}"`);
    }
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });

test('a line that is over listens for nothing, whether what it waited for came or not', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  const page = await browser.newPage();
  await page.setContent(HTML);
  const run = (line: string) => withScope('test', 'waits', () => runSentence(page, line, { timeout: 300 }));
  await run('click the "A" Button');
  const listen = (to: object, event: string) => (to as EventEmitter).listenerCount(event);
  const heard = () => [
    listen(page, 'download'),
    ...['page', 'response'].map((event) => listen(page.context(), event)),
  ];
  const before = heard();
  await run('click the "A" Button, then wait for the "/nope" Request or 100 milliseconds');
  assert.deepEqual(heard(), before);
  await assert.rejects(run('click the "A" Button, then wait for the "a.csv" Download'), /did not come/);
  assert.deepEqual(heard(), before);
});

test('a wait for a download or a request takes the one it names', async (t) => {
  const server = createServer((q, r) => {
    const { pathname } = new URL(q.url!, 'http://x');
    if (pathname.endsWith('.csv'))
      return void r
        .writeHead(200, { 'content-disposition': `attachment; filename="${pathname.slice(1)}"` })
        .end(`${pathname}${Date.now()}`);
    if (pathname.startsWith('/api/')) return void r.end(JSON.stringify({ at: pathname }));
    r.writeHead(200, { 'content-type': 'text/html' }).end(`
<script>const get = (...names) => names.forEach((n, i) => setTimeout(() => { const a = document.createElement('a'); a.href = n; a.download = ''; a.click(); }, i * 300))</script>
<button onclick="get('a.csv', 'b.csv')">Both</button><button onclick="get('report-7.csv')">Report</button>
<button onclick="get('same.csv')">Same</button><button onclick="get('now.csv', 'soon.csv')">Now</button>
<a href="/next" target="_blank">Next</a><script>if (location.pathname === '/next') fetch('/api/next')</script>
<button onclick="fetch('/api/users?key=1').then(() => fetch('/api/orders'))">Load</button>
<div class="spinner" aria-label="Orders" id="o" style="width: 40px; height: 40px"></div>
<button onclick="setTimeout(() => o.remove(), 700)">Hide</button>`);
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/waits.spec.ts': `import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { pb, profile, resolve, test } from 'playblocks';
test.beforeEach(async ({ page }) => { await page.goto('${url}'); });
const name = (key: string) => resolve('{{' + key + '.name}}');
const failure = (line: string) => pb(line).then(() => 'it passed', (e: Error) => e.message);

test('by name, in the order of the line, whichever comes first', async () => {
  await pb('click the "Both" Button, then wait for the "b.csv" Download, then save it as "b", then log "x"');
  expect(name('b')).toBe('b.csv');
  await pb('click the "Both" Button, then wait for the "b.csv" Download, then wait for the "a.csv" Download, then save it as "a"');
  expect(name('a')).toBe('a.csv');
  await pb('click the "Both" Button, then wait for the Download, then wait for the Download, then save it as "second"');
  expect(name('second')).toBe('b.csv');
});

test('by a pattern and by a name a line saved', async () => {
  await pb('click the "Report" Button, then wait for the "report-*.csv" Download, then save it as "r"');
  expect(name('r')).toBe('report-7.csv');
  await pb('click the "Report" Button, then wait for the /-\\\\d\\\\.csv/ Download');
  await pb('save "report-7.csv" as "n"');
  await pb('click the "Report" Button, then wait for the "{{n}}" Download');
  await pb('verify click the "Report" Button, then wait for the "report-7.csv" Download');
});

test('another name is not it', async () => {
  profile({ waitTime: 1500 });
  expect(await failure('click the "Report" Button, then wait for the "report.csv" Download')).toMatch(/Download "report.csv" did not come[^]*"report-7.csv" came/);
  await pb('click the "Report" Button, then wait for the "report.csv" Download or 1 second, then save it as "came"');
  expect(resolve('{{came}}')).toBe(false);
  await pb('click the "Report" Button, then wait for the Download or 5 seconds, then save it as "file"');
  expect(name('file')).toBe('report-7.csv');
});

test('two files of one name are both kept', async () => {
  await pb('click the "Same" Button, then wait for the Download, then save it as "one"');
  await pb('click the "Same" Button, then wait for the Download, then save it as "two"');
  const [one, two] = ['one', 'two'].map((k) => readFileSync(resolve('{{' + k + '.file}}') as string, 'utf8'));
  expect(one).not.toBe(two);
});

test('two requests of one click, the second named first', async () => {
  await pb('click the "Load" Button, then wait for the "/api/orders" Request, then wait for the "/api/users" Request, then save it as "users"');
  expect(resolve('{{users.body.at}}')).toBe('/api/users');
});

for (const [i, line] of [
  'hover over the "Now" Button -> click the "Now" Button, then wait for the "now.csv" Download',
  'click the "Now" Button, then if the "Now" Button is visible, wait for the "now.csv" Download',
  'click the "Now" Button, then in the Default Context, wait for the "now.csv" Download',
  'click the "Now" Button, then log "x", then ensure the "Both" Button is visible, then wait for the "now.csv" Download',
  'click the "Now" Button, then wait for the "soon.csv" Download as "s", then wait for the "now.csv" Download as "n", then ensure "{{n.name}} {{s.name}}" is "now.csv soon.csv"',
  'click the "Now" Button, then wait for the "now.csv" Download, then save it as "n", then wait for the "soon.csv" Download, then ensure "{{it.name}}" is "soon.csv"',
  'if able to click the "Now" Button, wait for the "now.csv" Download',
  'click the "Now" Button 2 times, then wait for the "now.csv" Download, then wait for the "now.csv" Download',
  '2 times, click the "Load" Button, then log "x", then wait for the "/api/users" Request',
].entries())
  test('what comes at once, ' + (i + 1), () => pb(line));

test('what a tab asks as it opens, and its own address, ten times over', async () => {
  profile({ waitTime: 3000 });
  const asks = String.raw\`wait for the /\\d\\/next$/ Request, then wait for the "/api/next" Request\`;
  for (let i = 0; i < 10; i++) await pb('click the "Next" Link, then switch to the next Tab, then ' + asks);
});

test('a wait alone on its line, over a page that asks by itself', async ({ page }) => {
  profile({ waitTime: 3000 });
  await page.evaluate(() => void setInterval(() => fetch('/api/tick'), 200));
  await pb('wait for the "/api/tick" Request, then save it as "tick"');
  expect(resolve('{{tick.body.at}}')).toBe('/api/tick');
});

test('what came before another phrase worked the page is not waited for', async () => {
  profile({ waitTime: 1500 });
  expect(await failure('click the "Now" Button, then wait for "1 second", then click the "Report" Button, then wait for the "now.csv" Download')).toMatch(/Download "now.csv" did not come[^]*it came before click the "Report" Button/);
});

test('the hook that waits for loading waits before each phrase', async () => {
  await pb('click the "Hide" Button');
  profile({ whenever: { 'wait for loading': 'on' } });
  await pb('ensure the "Orders" Loading is not visible, then log "x"');
  const t0 = Date.now();
  await pb('log "x"');
  expect(Date.now() - t0).toBeLessThan(700);
});
`,
  });
  const s = await runTests(dir, {});
  assert.deepEqual([s.passed, s.failed, s.flaky], [18, 0, 0], JSON.stringify(s.failures, null, 1));
});
