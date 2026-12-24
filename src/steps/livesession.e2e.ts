// A line on a live session (`npx playblocks step`, the Workbench's Try a step) means what it means in
// a test: a value is checked by the one evaluator, a line's mode word says what its failure does, a
// condition may ask a value, a reference reads what an earlier line saved, a loop goes through values,
// and a secret leaves no beginnings in what the page's log keeps.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runInScope, Scope } from '../data/index.ts';
import { withHands } from '../driver/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import { feedOf } from '../watch/index.ts';
import type { DriverHost } from './finder.ts';
import { stillLooks } from './capture.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

/** A page of its own; `kept` leaves a page it goes away from in the back-forward cache. */
async function newPage(t: TestContext, kept = false): Promise<Page> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(kept ? { ignoreDefaultArgs: ['--disable-back-forward-cache'] } : {}),
  });
  t.after(() => browser.close());
  return browser.newPage();
}

/** The page as a live session's host. */
function hostOf(page: Page): DriverHost {
  const driver = new BrowserDriver(page);
  const h: DriverHost = {
    driver,
    kind: 'browser',
    cwd: process.cwd(),
    page,
    async snap() {
      h.last = new Snapshot(await driver.snapshot());
      return h.last;
    },
    input: (fn) => withHands(page, fn),
  };
  return h;
}

test('a line on a live session checks values, counts and options, and heeds its mode word', async (t) => {
  const page = await newPage(t);
  await page.setContent(
    '<label>Email <input value="a@b.c"></label><label>Colour <select><option>Red</option><option>Blue</option></select></label>' +
      '<button onclick="o.textContent = \'Pressed\'">Go</button><p id="o"></p><ul><li>One</li><li>Two</li></ul>',
  );
  const h = hostOf(page);
  const said: string[] = [];
  const run = (line: string) =>
    runOnDriver(h, line, { timeout: 600, noted: (m) => said.push(m) }).then((r) => r.done);

  assert.deepEqual(await run('ensure the "Email" Textbox value is "a@b.c"'), ['ensure']);
  await assert.rejects(run('ensure the "Email" Textbox value contains "zz"'), /holds for 0 of 1/);
  assert.deepEqual(await run('select "Blue" from the "Colour" Dropdown'), ['select']);
  assert.deepEqual(await run('ensure the "Colour" Dropdown value is "Blue"'), ['ensure']);
  assert.deepEqual(await run(`ensure the "Colour" Dropdown's options equal "Red" and "Blue"`), ['ensure']);
  assert.deepEqual(await run(`ensure the List Items' count is 2`), ['ensure']);
  await assert.rejects(run(`ensure the List Items' count is 3`));
  // A value is no element: `it` stays what the phrase before it found.
  assert.deepEqual(
    await run(
      'ensure the "Email" Textbox is visible, ensure the "Colour" Dropdown value is "Blue", then clear it',
    ),
    ['ensure', 'ensure', 'clear'],
  );
  assert.deepEqual(await run('if the "Email" Textbox value is "", click the "Go" Button'), [
    'if:held',
    'click',
  ]);
  assert.deepEqual(await run('ensure the "Pressed" Text is visible'), ['ensure']);

  // A failure stops the line, unless its mode word says otherwise; then the log says what failed.
  await assert.rejects(run('click the "Missing" Button'));
  said.length = 0;
  await run('try click the "Missing" Button');
  await run('verify click the "Missing" Button');
  await run('verify the "Email" Textbox value is "x"');
  assert.match(said[0], /^did not work: .*Missing/);
  assert.match(said[1], /^soft failure: .*Missing/);
  assert.match(said[2], /^soft failure: .*holds for 0 of 1/);
});

test('a reference on a live session reads what an earlier line saved, and a loop goes through values, as in a test', async (t) => {
  const page = await newPage(t);
  const h = hostOf(page);
  const PAGE = `<h1>Orders</h1><label>Note <input></label><button onclick="this.textContent = 'Gone'">Go</button><ul><li>One</li><li>Two</li></ul>`;
  const noted: string[] = [];
  const ways: Record<string, (line: string) => Promise<unknown>> = {
    test: (line) => runSentence(page, line, { timeout: 600 }),
    live: (line) => runOnDriver(h, line, { timeout: 600, noted: (m) => noted.push(m) }),
  };
  for (const [name, run] of Object.entries(ways)) {
    await page.setContent(PAGE);
    const scope = new Scope('test', name);
    scope.set('orders', [
      { id: 'A1', paid: 'yes' },
      { id: 'B2', paid: 'no' },
      { id: 'C3', $skip: true },
    ]);
    scope.set('empty', []);
    const typed = async (line: string) => {
      await page.locator('input').fill('');
      await runInScope(scope, () => run(line));
      return page.locator('input').inputValue();
    };
    const [note, says] = ['into the "Note" Textbox', `${name}: `];
    assert.equal(await typed(`save "5" as "n", then enter "{{n}} pieces" ${note}`), '5 pieces', says);
    assert.equal(await typed(`enter "{{$number(n) + 1}}" ${note}`), '6', says);
    assert.equal(await typed(`save the "Orders" Heading as "h", then enter "{{h}}" ${note}`), 'Orders', says);
    assert.equal(
      await typed(`ensure "{{n}}" is "5", then if "{{n}}" has a value, enter "yes" ${note}`),
      'yes',
    );
    assert.equal(
      await typed(`if "{{nobody}}" has a value, enter "yes" ${note}, else enter "no" ${note}`),
      'no',
    );
    // A word of the line itself may be a reference, and a count of times.
    await typed('save "Button" as "kind"');
    await typed('click the "Go" {{kind}}');
    assert.equal(await page.locator('button').textContent(), 'Gone', says);
    assert.equal(await typed(`enter "x" ${note} {{n}} times`), 'xxxxx', says);
    // Loops: saved rows by their columns (one switched off left out), a stored list, elements as `$current`.
    assert.equal(
      await typed(`for every Data Row in {{orders}}, enter "{{$loop}}{{id}} " ${note}`),
      '1A1 2B2 ',
    );
    assert.equal(await typed(`for all of {{orders}}, enter "{{$current.paid}};" ${note}`), 'yes;no;', says);
    await typed('for every List Item, save "{{$current.text}}{{$loop}}" as "last"');
    assert.equal(await typed(`enter "{{last}}" ${note}`), 'Two2', says);
    await assert.rejects(
      typed(`for every Data Row in {{empty}}, enter "x" ${note}`),
      /nothing to repeat for/,
    );
    assert.equal(await typed(`for any Data Row in {{empty}}, enter "x" ${note}`), '', says);
    // One with no value is typed as written, and said.
    assert.equal(await typed(`enter "{{nobody}}" ${note}`).catch((e: Error) => e.message), '{{nobody}}');
  }
  assert.equal(noted.length, 1, noted.join('; '));
  assert.match(noted[0], /^unfilled: .*\{\{nobody\}\}/);
});

test('what only a test has is refused on a live session by its own words', async (t) => {
  const page = await newPage(t);
  await page.setContent('<button>Go</button>');
  await assert.rejects(
    runOnDriver(hostOf(page), 'whenever the page loads, log "x"'),
    /whenever the page loads, log "x"" runs in a test/,
  );
});

test('a secret typed on a live session leaves none of its beginnings in the log of the page', async (t) => {
  const page = await newPage(t);
  await page.setContent(
    `<label>Card <input oninput="echo.textContent = 'typed ' + this.value"></label><p id="echo">nothing</p>`,
  );
  const feed = feedOf(page);
  await feed.keep('log');
  process.env.PLAYBLOCKS_SECRET_LIVECARD = 'ZQ7x-Vault9';
  t.after(() => delete process.env.PLAYBLOCKS_SECRET_LIVECARD);
  const h = hostOf(page);
  const since = Date.now();
  await runOnDriver(h, 'enter "{{secret:LIVECARD}}" into the "Card" Textbox', { timeout: 1000 });
  assert.equal(await page.locator('input').inputValue(), 'ZQ7x-Vault9');
  await runOnDriver(h, 'ensure the Text containing "typed" is visible', { timeout: 1000 });
  const log = JSON.stringify(await feed.changes(since - 1000));
  assert.match(log, /typed/);
  assert.doesNotMatch(log, /typed ZQ7/);
});

test('a live session goes back and forward to a page the browser kept, at once', async (t) => {
  const page = await newPage(t, true);
  await page.route('https://shop.test/**', (r) => {
    const n = new URL(r.request().url()).pathname.slice(1);
    return r.fulfill({ contentType: 'text/html', body: `<h1>Page ${n}</h1><a href="/two">Next</a>` });
  });
  await page.goto('https://shop.test/one');
  const h = hostOf(page);
  const run = (line: string) => runOnDriver(h, line, { timeout: 3000 });
  await run('click the "Next" Link, then ensure the "Page two" Heading is visible');
  const t0 = Date.now();
  await run('go back, then ensure the "Page one" Heading is visible');
  await run('go forward, then ensure the "Page two" Heading is visible');
  assert.ok(Date.now() - t0 < 5000, `${Date.now() - t0} ms`);
  // Within one page too: its address alone moved.
  await page.evaluate("location.hash = 'part'");
  await run('go back');
  assert.equal(page.url(), 'https://shop.test/two');
  await assert.rejects(run('go forward, then go forward'), /there is no page to go forward to/);
});

test('a line that goes through rows does not read a still page for each, and one that changes as it goes anew', async (t) => {
  const page = await newPage(t);
  const row = (n: number) => `<tr>${[1, 2, 3, 4].map((c) => `<td>${n}-${c}</td>`).join('')}</tr>`;
  const table = `<table>${Array.from({ length: 12 }, (_, i) => row(i + 1)).join('')}</table>`;
  await page.setContent(`${table}<button onclick="n.textContent++">More</button><b id="n">0</b>`);
  const driver = new BrowserDriver(page);
  let reads = 0;
  const snapshot = driver.snapshot.bind(driver);
  driver.snapshot = (...a) => {
    reads++;
    return snapshot(...a);
  };
  const h = driverHost(driver, process.cwd(), page);
  const readsOf = async (line: string): Promise<number> => {
    reads = 0;
    await runOnDriver(h, line, { timeout: 900 });
    return reads;
  };
  for (const line of [
    'for every Row, ensure the 1st Cell in it is visible',
    'for every Row as "r", ensure the 2nd Cell in {{r}} is not empty',
    'in every Row, ensure the 3rd Cell is not empty, then ensure the 4th Cell is not empty',
  ]) {
    // A few looks of its own, and again after some seconds at the latest, should the machine be that slow.
    const n = await readsOf(line);
    assert.ok(n <= 7, `${line}: ${n} reads`);
  }
  // What a press changes is seen by the next phrase of the line, and so is what the page does by itself.
  await runOnDriver(h, '3 times, click the "More" Button, then ensure the "{{$loop}}" Text is visible', {
    timeout: 900,
  });
  await page.evaluate("setTimeout(() => (document.querySelector('td').textContent = ''), 300)");
  await assert.rejects(
    runOnDriver(h, '3 times, ensure the 1st Cell is not empty, then wait for "0.2 seconds"', {
      timeout: 300,
    }),
    /Cell #1 is empty/,
  );
});

test('a look a line keeps stands three seconds at most, beside a closed shadow root too, and not over a change in it', async (t) => {
  const page = await newPage(t);
  await page.setContent('<p>Still</p><div id="host"></div>');
  const driver = new BrowserDriver(page);
  let reads = 0;
  let last: Snapshot | undefined;
  const lineOf = () =>
    stillLooks({
      page,
      read: async () => {
        reads++;
        return (last = new Snapshot(await driver.snapshot()));
      },
      shadow: () => driver.lastShadow,
      latest: () => last,
    });
  /** How often a line of so many looks reads the page after its first few, which always do. */
  const readsAfter = async (look: () => Promise<Snapshot>, looks: number): Promise<number> => {
    const before = reads;
    for (let i = 0; i < looks; i++) await look();
    return reads - before;
  };
  const look = lineOf();
  assert.equal(await readsAfter(look, 5), 5);
  assert.equal(await readsAfter(look, 5), 0);
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 3500);
  assert.equal(await readsAfter(look, 1), 1);
  t.mock.restoreAll();
  // What changes in a closed root is told once a read has listed that root, which is read once more then.
  await page.evaluate(
    "window.inside = document.getElementById('host').attachShadow({ mode: 'closed' }); inside.innerHTML = '<p>In</p>'",
  );
  const beside = lineOf();
  assert.equal(await readsAfter(beside, 6), 6);
  assert.equal(await readsAfter(beside, 4), 0);
  await page.evaluate("inside.querySelector('p').textContent = 'In again'");
  assert.equal(await readsAfter(beside, 1), 1);
  assert.match(JSON.stringify(last), /In again/);
});
