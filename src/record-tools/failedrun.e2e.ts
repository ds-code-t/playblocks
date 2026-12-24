// A failed run, as an agent reaches it: a card the bank declines a while after the click, and a check
// for the order that never comes. The record keeps what the click started, in words and in a
// picture, the glance tells the page it left, and every next call a reply names can be made as it is
// written. A second test of the same title in the file keeps a record of its own, and each run's
// pointer leads to that run.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';

// A closed dialog holds the texts most apps keep in their pages: nobody saw them, and no sign is made of them.
// The bank takes longer here than the click's own step does on a slow machine, so its answer is seen to come.
const PAGE = readFileSync(join(import.meta.dirname, '../../scripts/agent-tasks/checkout.html'), 'utf8')
  .replace('</main>', '<dialog><h2>Internal Server Error</h2><p>Page not found</p></dialog></main>')
  .replace('}, 300);', '}, 2000);');
assert.match(PAGE, /<dialog>[\s\S]*, 2000\);/);

const SPEC = `import { pb, test } from 'playblocks';

test.describe('as a member', () => { test('pay for the order', async ({ page }) => {
  await page.context().route('https://shop.test/', (r) => r.fulfill({ contentType: 'text/html', body: ${JSON.stringify(PAGE)} }));
  await page.goto('https://shop.test/');
  await pb('enter "4000 0000 0000 0002" into the "Card number" Textbox');
  await pb('click the "Pay" Button');
  await pb('ensure the "Order placed" Text is visible');
}); });
test.describe('as a guest', () => { test('pay for the order', async () => {}); });
`;

/** The words of a call as a reply writes it, quotes and all. */
const words = (call: string): string[] => [...call.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);

test('an agent reaches what a failed run saw from its pointer, by the calls the replies name', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'pay.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}));
  const cli = async (...argv: string[]): Promise<unknown[]> => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, `${argv.join(' ')}: ${JSON.stringify(e.err)}`);
    return e.items ?? [];
  };
  // Both tests kept a record, and the failed one's pointer leads to it.
  const records = (await cli('records', 'list')) as { id: string; status: string }[];
  assert.deepEqual(records.map((r) => r.status).sort(), ['failed', 'passed'], JSON.stringify(records));
  const launch = (await cli('runs', 'summary')).join('\n');
  const run = /FAIL (r[0-9a-f]{4}) /.exec(launch)![1];
  // It names the calls that say why, and the page the run left.
  assert.ok(
    launch.includes(`next: runs.cause ${run} | glance --run ${run} | snapshot.outline snap:${run}.failure`),
    launch,
  );
  // The run's own account says what the page said, and flags nothing that is not wrong: the site has no
  // icon, which the browser asks for by itself, and a page of one field and one button is no blank screen.
  const told = [await cli('runs', 'summary', '--run', run), await cli('runs', 'cause', run)].map((l) =>
    l.join('\n'),
  );
  for (const said of told) assert.match(said, /new on the page since step 2: "Card declined"/);
  assert.match(told[1], /^signal: none$/m);
  // What PlayBlocks' own work cost is told of any run where it passed its budget, as on a slow machine.
  assert.doesNotMatch(launch + told[0], /signals: (?!playblocks-slow ×\d+$)|first sign:/m);

  // What was on screen is what a person saw: not the words of the closed dialog.
  const seen = async (q: string) => ((await cli('shots', 'find', run, '--q', q)) as string[])[0]!;
  assert.match(await seen('Card declined'), /^first on screen at step 3 /);
  assert.match(await seen('Internal Server Error'), /was not seen on screen/);

  // What the click started is in the window at the failure: the picture kept as it appeared, by name.
  const window = (await cli('runs', 'window', run, '--at', 'failure')) as string[];
  const appeared = window.find((l) => /kind=pictures img:[0-9a-f]{12} appeared: .*"Card declined"/.test(l));
  assert.ok(appeared, window.join('\n'));
  assert.ok(
    window.some((l) => l.includes(`${run}/e`) && /Order placed" is not visible/.test(l)),
    window.join('\n'),
  );
  // Its picture and the failure's open as files.
  for (const ref of [/img:[0-9a-f]{12}/.exec(appeared)![0], `snap:${run}.failure`]) {
    const [file] = (await cli('shots', 'get', ref, '--as', 'file')) as string[];
    assert.ok(existsSync(file), file);
  }

  // The page it left, at a glance: at the step that failed, and at the click before it.
  const glance = (await cli('glance', '--run', run)) as string[];
  assert.match(glance[0]!, /^page: Checkout, step 3 ensure the "Order placed" Text is visible$/);
  assert.ok(
    glance.some((l) => /^! new n\d+ text "Card declined" turned red \(error\) since step 2 began$/.test(l)),
    glance.join('\n'),
  );
  const click = (await cli('glance', '--run', run, '--step', '2')) as string[];
  // The element the click acted on, as the page kept before it holds it.
  assert.match(click[0]!, /, step 2 click .*, acted on n\d+ \[\d+,\d+,\d+,\d+\]$/);
  assert.ok(
    click.some((l) => /"Card declined" turned red \(error\) since last step$/.test(l)),
    click.join('\n'),
  );

  // The record opens by the same pointer.
  const [record] = (await cli('records', 'open', run)) as { status: string; diagnosis: { text: string } }[];
  assert.equal(record.status, 'failed');
  assert.match(record.diagnosis.text, /Order placed/);

  // Its moments, and the page at the failure drawn as it was: what the person's flip book shows.
  const { id } = records.find((r) => r.status === 'failed')!;
  const at = id.indexOf('/');
  const [moments] = (await cli('runs.flip', '--launch', id.slice(0, at), '--dir', id.slice(at + 1))) as {
    pages: { frame: string; name?: string }[];
  }[];
  const last = moments.pages.at(-1)!;
  const [drawn] = (await cli('frames.page', '--launch', id.slice(0, at), '--frame', last.frame)) as {
    html: string;
  }[];
  assert.match(drawn.html, /Card declined/);

  // Every next call named on the way can be made as written; one with a <blank> is a form to fill in.
  const made = new Set<string>();
  const follow = async (items: unknown[]): Promise<void> => {
    for (const l of items) {
      const next = typeof l === 'string' && /(?:^| · )next: (.+)$/.exec(l);
      for (const call of next ? next[1].split(' | ') : [])
        if (!/<\w+>|"<text>"/.test(call) && !made.has(call)) {
          made.add(call);
          await follow(await cli(...words(call)));
        }
    }
  };
  for (const start of [
    ['runs', 'summary'],
    ['runs', 'cause', run],
    ['runs', 'window', run, '--at', 'failure'],
    ['shots', 'at', run, '--step', '2'],
    ['log', 'cut', run],
    ['signals', 'first', run],
  ])
    await follow(await cli(...start));
  assert.ok(made.size >= 5, [...made].join('\n'));
});
