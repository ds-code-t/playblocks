// The glance in Chrome, over the command line: a step's reply tells what it did to the page as a
// person sees it, a control with no name included, with the last pass beside it where a saved test
// holds the step.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';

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

  assert.ok((await cli('session', 'start', `${base}/checkout.html`)).ok);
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
  const bin = drafts.find((l) => /clickable "Quarterly report" \(guessed from the text beside it\)$/.test(l));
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
});
