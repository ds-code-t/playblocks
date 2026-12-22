// The glance in Chrome, over the command line: a step's reply tells what it did to the page as a
// person sees it, a control with no name included, with the last pass beside it where a saved test
// holds the step.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { readHost } from './client.ts';
import { listRecords, resultsDir } from '../records/index.ts';

const PAGES = join(import.meta.dirname, '../../scripts/agent-tasks');

test('a reply ends with the page at a glance: the answer that comes late, a control with no name, the last pass', async (t) => {
  // The bank takes the card while the test is saved, and declines it afterwards.
  let declines = false;
  const server = createServer((req, res) => {
    const name = (req.url ?? '').replace(/^\/+/, '');
    if (!/^\w+\.html$/.test(name)) return void res.writeHead(404).end();
    const body = readFileSync(join(PAGES, name), 'utf8');
    res
      .writeHead(200, { 'content-type': 'text/html' })
      .end(declines ? body : body.replace("'Card declined'", "'Order placed'").replace("'bad'", "'good'"));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const cwd = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'pay.spec.ts': `import { pb, test } from 'playblocks';
test('pay for the order', async ({ page }) => {
  await page.goto('${base}/checkout.html');
  await pb('click the "Pay" Button');
  await pb('ensure the "Order placed" Text is visible');
});
`,
  });
  const cli = async (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const lines = (e: Envelope) => (e.ok ? (e.items ?? []).slice(1) : (e.err?.glance ?? [])).map(String);
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
    server.close();
  });
  await runTests(cwd, {});
  declines = true;

  // A finished run is read where it is asked: its files say all of it, so no session host is started.
  const { id } = (await cli('records', 'list')).items![0] as { id: string };
  const ofRun = async () => (await cli('glance', '--run', id, '--step', '1')).items?.map(String) ?? [];
  const first = await ofRun();
  // A passing run keeps a page after this step only where the bank's answer came while it lasted.
  assert.match(first[0]!, /^(page: Checkout, )?step 1 click the "Pay" Button/);
  assert.equal(readHost(cwd), undefined);

  assert.ok((await cli('session', 'start', `${base}/checkout.html`)).ok);
  assert.deepEqual(await ofRun(), first, 'the same beside a live session');
  const paid = lines(await cli('step', 'click the "Pay" Button'));
  assert.match(paid[0]!, /^page: Checkout, step 1, acted on n\d+ \[\d+,\d+,\d+,\d+\]$/);
  assert.match(paid[1]!, /^! new n\d+ text "Card declined" turned red \(error\) since last step$/);
  assert.match(
    paid[2]!,
    /^! missing (text )?"Order placed" \(success\) baseline: shown at this step in the last pass$/,
  );
  assert.ok(
    paid.some((l) => /^n\d+ textbox "Card number"/.test(l)),
    paid.join('\n'),
  );
  // A check that fails says what it saw, and one that passes on a still page says nothing of it.
  const failed = await cli('step', 'ensure the "Order placed" Text is visible', '--timeout', '500');
  assert.equal(failed.ok, false);
  assert.match(lines(failed)[0]!, /^page: Checkout, step 2/);
  assert.deepEqual(lines(await cli('step', 'ensure the "Pay" Button is visible')), []);

  // The bin beside a draft is an icon with a click handler: it is named by what stands beside it.
  assert.ok((await cli('open', `${base}/drafts.html`)).ok);
  const drafts = (await cli('glance')).items?.map(String) ?? [];
  assert.match(drafts[0]!, /^page: Drafts \(new page, from "Checkout"\)$/);
  const bin = drafts.find((l) =>
    /clickable "Quarterly report" \(no name; guessed from the text beside it\)$/.test(l),
  );
  assert.ok(bin, drafts.join('\n'));
  const gone = lines(await cli('act', 'click', bin.split(' ')[0]!));
  assert.ok(
    gone.some((l) => /^! new n\d+ \w+ "Quarterly report deleted" \(success\) since last step$/.test(l)),
    gone.join('\n'),
  );
  assert.ok(
    gone.some((l) => /^- gone n\d+ text "Quarterly report" since last step$/.test(l)),
    gone.join('\n'),
  );

  // A page with nothing to act on says what there is to ask for, and asking so finds it.
  assert.ok((await cli('open', `${base}/orders.html`)).ok);
  const orders = (await cli('glance')).items?.map(String) ?? [];
  const table = orders.find((l) => / table /.test(l));
  assert.match(
    table ?? '',
    /^n\d+ table .*of \d+ rows \(find 'the Row containing "…"'\)$/,
    orders.join('\n'),
  );
  const found = await cli('find', /'(.*)'/.exec(table!)![1]!.replace('…', '1042'));
  assert.equal(found.items?.length, 1, JSON.stringify(found));
});

const ANSWERS = `<!doctype html><title>Till</title>
<button id="pay">Pay</button> <button id="say">Order</button> <button id="tell">Check</button>
<p id="answer"></p><p id="balance">Balance 12 dollars</p><p role="alert">Not saved: quota</p>
<script>
const $ = (id) => document.getElementById(id);
$('pay').onclick = () => {
  $('pay').disabled = true;
  setTimeout(() => { $('answer').textContent = 'Card declined'; $('pay').disabled = false; }, 300);
};
$('say').onclick = () => {
  $('say').textContent = 'Ordering...';
  setTimeout(() => { $('answer').textContent = 'Order placed'; $('say').textContent = 'Order'; }, 300);
};
$('tell').onclick = () => { $('balance').style.color = 'rgb(200, 0, 0)'; };
</script>`;

test('the answer after a button that is off or says it is busy comes with the click that asked, and a text that only turns red', async (t) => {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' }).end(ANSWERS);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const cwd = freshProject(t, {});
  const cli = async (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
    server.close();
  });
  const at = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  assert.ok((await cli('session', 'start', at)).ok);
  const says = async (sentence: string) =>
    ((await cli('step', sentence)).items ?? []).map(String).filter((l) => l.startsWith('!'));
  // What stood on the page as it opened is told once, with the first reply that tells of the page.
  const DECLINED = /^! new n\d+ text "Card declined" \(error\) since last step$/;
  const QUOTA = /^! there n\d+ alert "Not saved: quota" \(error\)$/;
  const first = await says('click the "Pay" Button');
  assert.equal(first.length, 2, first.join('\n'));
  assert.match(first[0]!, DECLINED);
  assert.match(first[1]!, QUOTA);
  assert.deepEqual(await says('ensure the "Pay" Button is visible'), []);
  assert.match(
    (await says('click the "Order" Button')).join('\n'),
    /^! changed n\d+ text "Order placed" \(success\) since last step$/,
  );
  assert.match(
    (await says('click the "Check" Button')).join('\n'),
    /^! changed n\d+ text "Balance 12 dollars" turned red \(warning\) since last step$/,
  );
  // The same on a page that is opened and clicked at once, whatever was shown of the one before.
  for (const between of [undefined, 'ensure the "Pay" Button is visible']) {
    assert.ok((await cli('open', at)).ok);
    if (between) assert.deepEqual(await says(between), []);
    const reply = ((await cli('step', 'click the "Pay" Button')).items ?? []).slice(1).map(String);
    assert.match(reply[0]!, /^page: Till \(loaded again\), step \d, acted on n\d+/);
    assert.match(reply[1]!, DECLINED);
    assert.match(reply[2]!, QUOTA);
    assert.ok(
      reply.some((l) => /^n\d+ button "Order"$/.test(l)),
      `its controls are told too: ${reply.join('\n')}`,
    );
  }
  assert.ok((await cli('open', at)).ok);
  const opened = ((await cli('glance')).items ?? []).map(String).filter((l) => l.startsWith('!'));
  assert.match(opened.join('\n'), /^! new n\d+ alert "Not saved: quota" \(error\) since last step$/);
});

test("a run that fails at its last step says what the passes had there, and no row's own controls", async (t) => {
  // Each run has other rows; the message is told in time, or never.
  const shop = (says: string) => `import { pb, test } from 'playblocks';
const n = () => Math.floor(Math.random() * 1e6);
const row = () => { const id = n(); return '<tr><td>' + id + '</td><td><button data-testid="open-' + id + '">Open</button></td></tr>'; };
test('save it', async ({ page }) => {
  await page.setContent('<title>Shop</title><button onclick="setTimeout(() => { said.textContent = \\'${says}\\' }, 30)">Save</button>'
    + '<p id="said"></p><p>Order ' + n() + '</p><table>' + row() + row() + row() + '</table>');
  await pb('click the "Save" Button');
  await pb('ensure the "Saved" Text is visible', { timeout: 900 });
});
`;
  const cwd = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'save.spec.ts': shop('Saved'),
  });
  for (let i = 0; i < 2; i++) await runTests(cwd, {});
  writeFileSync(join(cwd, 'save.spec.ts'), shop(''));
  await assert.rejects(runTests(cwd, {}), /Saved/);
  const cli = async (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  t.after(() => cli('host', 'stop').catch(() => {}));
  const runs = listRecords(resultsDir(cwd));
  const failed = runs.find((r) => r.status !== 'passed')!;
  const passed = runs.find((r) => r.status === 'passed')!;
  const missing = async () =>
    // A pass may have kept the page as the message came, or the words of it alone.
    ((await cli('glance', '--run', failed.id)).items ?? [])
      .map(String)
      .filter((l) => /missing/.test(l))
      .map((l) => l.replace('missing text', 'missing'));
  assert.deepEqual(await missing(), [
    '! missing "Saved" (success) baseline: shown at this step in the last 2 passes',
  ]);
  assert.ok((await cli('runs', 'baseline', passed.id, 'set')).ok);
  assert.deepEqual(await missing(), [
    '! missing "Saved" (success) baseline: shown at this step in the golden run',
  ]);
});
