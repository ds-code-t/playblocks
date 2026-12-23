// A failed run whose step was on no page: nothing said which of two tabs it meant, or the page it was given
// had closed, or it was in an app over a page. The step says so, whatever it asks for (a title is of a page too), and what is kept of
// another page is told as another page's by every tool. A request that failed is told with the address it
// had, whichever page of the test sent it, and the step that ended the test is the one the dashboard says.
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
import { pb, test } from 'playblocks';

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
  assert.equal(run('no browser').status, 'passed');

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
  // A step that was on its page is told as before.
  const own = (await cli('glance', '--run', run('caught, then failed').id)) as string[];
  assert.match(own[0]!, /^page: One, step 3 ensure the "Nope" Heading is visible$/);

  const diagnosis = await diagnosisOf(run('two pages ask').id);
  assert.match(
    diagnosis,
    /requests that failed or returned an error \(1\):\n {2}#\d+ GET \S+\/pay\/Alice -> 500/,
  );

  // Two steps failed in the same words: the last one ended the test, the first the test had caught.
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
    steps.map((s) => (s.ok ? 'held' : s.idx === s.failed_idx ? 'ended the test' : 'failed')),
    ['failed', 'held', 'ended the test'],
  );
});
