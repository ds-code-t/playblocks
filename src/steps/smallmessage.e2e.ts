// A form's message is small, and its line is often there before it: the bell names it all the same, in
// a line kept free for it, in place of another text, under a field in red or in grey, and where it only
// pushes the text below it down. A clock that ticks beside it is not what appeared.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';

/** Each shape: the style of the message's line, and what it says before. */
const SHAPES: Record<string, [style: string, before: string]> = {
  'a line that takes no room': ['font-size:12px;color:#c00', ''],
  'a line kept free': ['font-size:12px;color:#c00;height:18px', ''],
  'a line held open by a space': ['font-size:12px;color:#c00', '&nbsp;'],
  'grey on white': ['font-size:12px;color:#888;height:18px', ''],
  'in place of another text': ['font-size:12px', 'Checking your card'],
};

const SPEC = `import { pb, test } from 'playblocks';
const shapes = ${JSON.stringify(SHAPES)} as Record<string, [string, string]>;
for (const [name, [style, before]] of Object.entries(shapes))
  test(name, async ({ page }) => {
    await page.setContent('<!doctype html><h1>Pay</h1><label>Card <input></label> <button onclick="setTimeout(() => { document.getElementById(\\'m\\').textContent = \\'Card declined\\' }, 300)">Pay</button>' +
      '<p id="m" style="margin:0;' + style + '">' + before + '</p><p style="margin:0">We take every card.</p><p id="clock" style="position:fixed;right:0;bottom:0">1</p>' +
      '<script>setInterval(() => { const c = document.getElementById("clock"); c.textContent = String(Number(c.textContent) + 1); }, 1000)</script>');
    await pb('enter "4000" into the "Card" Textbox');
    await pb('click the "Pay" Button');
    await pb('ensure the "Order placed" Text is visible', { timeout: 1500 });
  });
`;

test('the bell names a small message, whatever stood in its line', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'pay.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}), /5 failed/);
  const cli = async (...argv: string[]) =>
    ((await main(argv, { out: () => {}, cwd: dir, env: {} })).items ?? []) as unknown[];
  const runs = (await cli('records', 'list')) as { id: string; title: string }[];
  assert.deepEqual(runs.map((r) => r.title).sort(), Object.keys(SHAPES).sort());
  for (const { id, title } of runs) {
    const window = (await cli('runs', 'window', id, '--at', 'failure')) as string[];
    const appeared = window.filter((l) => /kind=pictures img:\w+ appeared: /.test(l));
    assert.equal(appeared.length, 1, `${title}:\n${window.join('\n')}`);
    assert.match(appeared[0]!, /appeared: \w+ "Card declined"$/, title);
  }
});
