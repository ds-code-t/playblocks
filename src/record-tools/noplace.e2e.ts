// A failed run whose step was on no page: nothing said which of two tabs it meant, or the page it was given
// had closed, it was led to a tab that is not there, its tab closed under it, or it was in an app over a page.
// The step says so, whatever it asks for (a title is of a page too, stored data of none), and what is kept of another page is told
// as another page's by every tool, and of no step beside it, whether it let the test go on or ended it. A
// request that failed is told with the address it had, whichever page of the test sent it, and the dashboard
// says at which step the test's first failure was.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { data, pb, test } from 'playblocks';

const at = (name) => process.env.SHOP + name;
const fails = (line, opts = {}) => pb(line, { timeout: 300, ...opts }).then(() => 'holds', (e) => e.message);
const OF_PAGE = [
  'ensure the title is "One"',
  'save the title as "t"',
  'if the title is "One", log "x"',
  'log the title',
  'save the url as "u"',
];
test('one of two tabs', async ({ page, context }) => {
  await page.goto(at('One'));
  await (await context.newPage()).goto(at('Two'));
  await Promise.all([pb('switch to the 2nd Tab'), pb('ensure the "One" Heading is visible')]);
  for (const line of OF_PAGE) expect(await fails(line), line).toMatch(/this line could be in the (1st|2nd) Tab or the (1st|2nd) Tab/);
  await pb('click the "Save" Button');
});
test('given a page that closed', async ({ page, context }) => {
  await page.goto(at('One'));
  const given = await context.newPage();
  await given.goto(at('Given'));
  await pb('ensure the "Given" Heading is visible', { page: given });
  await pb('click the "Save" Button');
  await given.close();
  for (const line of [...OF_PAGE, 'ensure the Browser\\'s "a" cookie does not exist'])
    expect(await fails(line, { page: given }), line).toMatch(/the page this step was given is closed/);
  await pb('click the "Save" Button', { page: given });
});
test('no browser', async () => {
  for (const line of OF_PAGE) expect(await fails(line), line).toMatch(/there is no browser to act in/);
});
test('stored data, with no browser', async () => {
  data.set('orders', [{ id: 'O-1' }, { id: 'O-2' }]);
  data.set('none', []);
  for (const [line, says] of [
    ['no Thing in {{orders}} contains "O-3"', /^holds$/],
    ['no Thing in {{orders}} contains "O-…"', /^holds$/],
    ['no Thing in {{orders}} contains "O-1"', /it holds for 1 of 2/],
    ['every Data Row in {{orders}} contains "O-1"', /it holds for 1 of 2/],
    ['every Data Row in {{none}} contains "O-1"', /nothing was found, and every needs at least one/],
    ['the 5th Data Row in {{orders}} contains "O-1"', /no Data Row was found/],
  ])
    expect(await fails('ensure ' + line), line).toMatch(says);
});
test('two pages ask', async ({ page }) => {
  await page.goto(at('One'));
  await pb('open a new Browser as "Alice"');
  await pb('navigate to "' + at('Alice') + '"');
  await pb('click the "Pay" Button');
  await pb('switch to the 1st Browser');
  await pb('click the "Ok" Button');
  await pb('ensure the "Nope" Heading is visible', { timeout: 300 });
});
test('in an app over a page', async ({ page }) => {
  await page.goto(at('One'));
  await pb('ensure the "One" Heading is visible');
  await pb('open the "Orders" App');
  await pb('in the "Orders" App, click the "Nope" Button', { timeout: 300 });
});
const twoTabs = async (page, context) => {
  await page.goto(at('One'));
  await (await context.newPage()).goto(at('Two'));
};
const undecided = () => Promise.all([pb('switch to the 2nd Tab'), pb('ensure the "One" Heading is visible')]);
const nope = 'verify the "Nope" Heading is visible';
test('soft on none, then on a page', async ({ page, context }) => {
  await twoTabs(page, context);
  await undecided();
  await pb(nope, { timeout: 300 });
  await pb('switch to the 2nd Tab');
  await pb('ensure the "Gone" Heading is visible', { timeout: 300 });
});
test('soft on a page, then on none', async ({ page, context }) => {
  await twoTabs(page, context);
  await pb(nope, { timeout: 300 });
  await undecided();
  await pb('click the "Save" Button', { timeout: 300 });
});
test('soft on none, then none', async ({ page, context }) => {
  await twoTabs(page, context);
  await undecided();
  await pb(nope, { timeout: 300 });
  await pb('switch to the 2nd Tab');
  await pb('ensure the "Two" Heading is visible');
});
test('its tab closes under it', async ({ page, context }) => {
  await page.goto(at('One'));
  const other = await context.newPage();
  await other.goto(at('Popup'));
  // Once the step looks at it, however slow the machine is.
  setTimeout(() => void other.close(), 2000);
  await pb('wait for the "Never" Button', { page: other, timeout: 8000 });
});
for (const line of ['in the 4th Tab, click the "Save" Button', 'click the "Save" Button in the 4th Tab', 'in the "Zed" Browser, click the "Save" Button'])
  test('led to no place: ' + line.replaceAll('"', ''), async ({ page }) => {
    await page.goto(at('One'));
    await pb(line, { timeout: 300 });
  });
test('soft in an app over a page', async ({ page }) => {
  await page.goto(at('One'));
  await pb('open the "Orders" App');
  await pb('in the "Orders" App, verify the "Nope" Button is visible', { timeout: 300 });
});
test('soft in an app, then on a page', async ({ page }) => {
  await page.goto(at('One'));
  await pb('open the "Orders" App');
  await pb('verify the "Nope" Button is visible', { timeout: 300 });
  await pb('switch to the 1st Browser');
  await pb('ensure the "Gone" Heading is visible', { timeout: 300 });
});
test('caught, then failed', async ({ page }) => {
  await page.goto(at('One'));
  const nope = () => pb('ensure the "Nope" Heading is visible', { timeout: 300 });
  await nope().catch(() => {});
  await pb('ensure the "One" Heading is visible');
  await nope();
});
`;

const PAGE = (name: string) =>
  `<!doctype html><title>${name}</title><h1>${name}</h1><button onclick="said.textContent = 'Saved'">Save</button><p id="said" role="status"></p><button onclick="fetch('/pay/${name}')">Pay</button><button onclick="fetch('/ok/${name}')">Ok</button>`;

test('a failure of a step that was on no page is told as one, by every tool', async (t) => {
  const server = createServer((q, a) => {
    const url = q.url ?? '';
    a.statusCode = url.startsWith('/pay/') ? 500 : 200;
    a.setHeader('content-type', 'text/html');
    a.end(/^\/(pay|ok)\//.test(url) ? 'answered' : PAGE(url.slice(1)));
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'noplace.spec.ts': SPEC,
  });
  const SHOP = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  // The app is a recorded window (a tree of UI Automation), so this runs on every machine.
  const PLAYBLOCKS_UIA_FIXTURE = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  await assert.rejects(runTests(dir, {}, { ...process.env, SHOP, PLAYBLOCKS_UIA_FIXTURE }));
  const cli = async (...argv: string[]): Promise<unknown[]> => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return e.items ?? [];
  };
  const records = (await cli('records', 'list')) as { id: string; title: string; status: string }[];
  const results = join(dir, 'playblocks-results');
  const run = (title: string) =>
    records.find((x) => x.title === title) ?? assert.fail(`no run of "${title}"`);
  const diagnosisOf = async (id: string) =>
    ((await cli('records', 'open', id)) as { diagnosis: { text: string } }[])[0]!.diagnosis.text;
  for (const title of ['no browser', 'stored data, with no browser'])
    assert.equal(run(title).status, 'passed', title);

  for (const [title, why, step] of [
    ['one of two tabs', /could be in the (1st|2nd) Tab or the (1st|2nd) Tab/, /click the "Save" Button/],
    ['given a page that closed', /the page this step was given is closed/, /click the "Save" Button/],
  ] as const) {
    const { id } = run(title);
    const diagnosis = await diagnosisOf(id);
    const glance = (await cli('glance', '--run', id)) as string[];
    assert.match(glance[0]!, /: it was on no page \(/);
    assert.match(glance[0]!, why);
    assert.match(glance[0]!, step);
    assert.match(glance[1]!, /^another page of the test: One$/);
    assert.match(
      diagnosis,
      /- The step was on no page \(.*\): what follows is of another page the test had open/,
    );
    // Its button of that name is none the step pressed.
    assert.doesNotMatch(diagnosis, /^- n\d+ \(button "Save"\)/m);
    const cause = ((await cli('runs', 'cause', id)) as string[]).join('\n');
    assert.doesNotMatch(cause, /another page since|new on the page/);
    const window = ((await cli('runs', 'window', id, '--at', 'failure')) as string[]).join('\n');
    assert.match(window, /kind=snapshots \S+ a page the step was not on: /);
    const log = readFileSync(join(results, id, 'log.jsonl'), 'utf8');
    assert.match(log, /"a page the step was not on, at the failure"/);
    assert.match(log, /failed: a page the step was not on, at the failure/);
  }
  // Of several failures, each step's own is told of it: which of them the files are about changes nothing.
  const glanced = async (title: string, step: number) =>
    (await cli('glance', '--run', run(title).id, '--step', String(step))) as string[];
  const none = /^step \d+ .*: it was on no page \(.*this line could be in/;
  const first = await glanced('soft on none, then on a page', 3);
  assert.match(first[0]!, none);
  assert.match(first[1]!, /^another page of the test: /);
  assert.match(
    (await glanced('soft on none, then on a page', 5))[0]!,
    /^page: Two, step 5 ensure the "Gone" Heading is visible$/,
  );
  assert.match(
    (await glanced('soft in an app, then on a page', 4))[0]!,
    /^page: One, step 4 ensure the "Gone" Heading is visible$/,
  );
  assert.match((await glanced('soft in an app, then on a page', 2))[0]!, /^page: .*Orders.*, step 2 verify /);
  assert.match(
    (await glanced('soft on a page, then on none', 1))[0]!,
    /^page: One, step 1 verify the "Nope" Heading is visible$/,
  );
  const later = await glanced('soft on a page, then on none', 4);
  assert.match(later[0]!, none);
  assert.doesNotMatch(later.join('\n'), /page of the test|"Save"\)/);
  assert.match((await glanced('soft on none, then none', 3))[0]!, none);
  assert.match((await glanced('soft on none, then none', 5))[0]!, /^step 5 .*: the run kept no page/);
  for (const [title, why] of [
    ['its tab closes under it', /it was on no page \(the tab is closed/],
    ['led to no place: in the 4th Tab, click the Save Button', /it was on no page \(there is no tab 4/],
    ['led to no place: click the Save Button in the 4th Tab', /it was on no page \(there is no tab 4/],
    ['led to no place: in the Zed Browser, click the Save Button', /it was on no page \(no such Browser/],
  ] as const) {
    const { id } = run(title);
    const [said, other] = (await cli('glance', '--run', id)) as string[];
    assert.match(said!, why);
    assert.match(other!, /^another page of the test: One$/);
    assert.match(await diagnosisOf(id), /The step was on no page \(/);
    // The other page's picture and its words are not the step's either.
    const shot = (await cli('shots', 'at', id, '--step', '1')) as string[];
    assert.match(shot.join('\n'), /^no picture by step 1 in \S+: it was on no page \(/);
    const found = (await cli('search.first', 'Save', '--run', id)) as string[];
    assert.match(found.join('\n'), /on another page of the test, on screen: step 1 /);
  }
  // One in an app was at its window, which is what the run kept of the failure, not the page behind it.
  const inApp = run('in an app over a page').id;
  const outline = (await cli('snapshot.outline', `snap:${inApp}.failure`)) as string[];
  assert.match(outline.join('\n'), /Bread/);
  const around = (await cli('runs', 'window', inApp, '--at', 'failure')) as string[];
  const kept = around.filter((l) => l.includes('kind=snapshots'));
  assert.ok(kept.length === 1 && !/a page the step was not on/.test(kept[0]!), around.join('\n'));
  assert.match(
    ((await cli('glance', '--run', inApp)) as string[])[0]!,
    /^page: .*Orders.*, step 3 in the "Orders" App/,
  );
  assert.match(await diagnosisOf(inApp), /The step was on no page \(it was in the "Orders" App\)/);
  // So is one that failed there and let the test go on.
  const softInApp = (await glanced('soft in an app over a page', 2)).join('\n');
  assert.match(softInApp, /"Orders" App/);
  assert.doesNotMatch(softInApp, /^page: One/);
  // Neither keeps the page beside it as the one of its failure.
  for (const title of ['soft on none, then none', 'soft in an app over a page'])
    assert.doesNotMatch(
      readFileSync(join(results, run(title).id, 'log.jsonl'), 'utf8'),
      /the page at soft failure/,
      title,
    );
  // A step that was on its page is told as before.
  const own = (await cli('glance', '--run', run('caught, then failed').id)) as string[];
  assert.match(own[0]!, /^page: One, step 3 ensure the "Nope" Heading is visible$/);

  const diagnosis = await diagnosisOf(run('two pages ask').id);
  assert.match(
    diagnosis,
    /requests that failed or returned an error \(1\):\n {2}#\d+ GET \S+\/pay\/Alice -> 500/,
  );

  // Two steps failed in the same words: the first the test had caught, so its first failure is the last one's.
  await cli('dashboard.build', '--out', 'site');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(dir, 'site', 'index.db'), { readOnly: true });
  const steps = db
    .prepare(
      'SELECT s.idx, s.ok, r.failed_idx FROM steps s JOIN runs r ON r.id = s.run WHERE r.id = ? ORDER BY s.idx',
    )
    .all(run('caught, then failed').id) as { idx: number; ok: number; failed_idx: number }[];
  db.close();
  assert.deepEqual(
    steps.map((s) => (s.ok ? 'held' : s.idx === s.failed_idx ? 'first failure' : 'failed')),
    ['failed', 'held', 'first failure'],
  );
});
