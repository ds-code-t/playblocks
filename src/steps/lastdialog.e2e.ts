// What the browser's own dialog said (an alert, answered at once) is what `the Dialog` says where the page
// shows none: in a check by every comparing word, with an adverb and without, of one and of how many, and in a
// condition. Whether a dialog is there or shows is the page's alone, and one on the page comes first.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { pb, profile, test } from 'playblocks';

const holds = async (lines) => {
  const out = [];
  for (const line of lines)
    if (await pb('ensure ' + line, { timeout: 0 }).then(() => true, () => false)) out.push(line);
  return out;
};
test.beforeEach(async ({ page }) => {
  await page.setContent(\`<button onclick="alert('Order KEPT for Ada')">Keep</button>
    <button onclick="document.body.insertAdjacentHTML('beforeend', '<div role=dialog>Shown now</div>')">Show</button>
    <button onclick="alert('word '.repeat(150) + 'Zebra')">Tell all</button>\`);
});

const SAID = [
  'the Dialog contains "Order"', 'the Dialog is "Order KEPT for Ada"', 'the Dialog starts with "Order"',
  'the Dialog ends with "Ada"', 'the Dialog is /Order .*/', 'the Dialog contains "Order" and "Ada"',
  'the Dialog is "x" or "Order KEPT for Ada"', 'the Dialog contains "Order" and is not "x"',
  'the Dialog loosely contains "order"', 'the Dialog precisely contains "Order"',
  'any Dialog contains "Order"', 'every Dialog starts with "Order"', 'exactly 1 Dialog contains "Order"',
];
const NOT_SAID = [
  'the Dialog does not contain "Order"', 'the Dialog does not start with "Order"', 'the Dialog ends with "Order"',
  'no Dialog contains "Order"', 'no Dialog starts with "Order"', 'no Dialog loosely contains "order"',
];
const OF_THE_PAGE = ['no Dialog exists', 'the Dialog is not visible', 'no Dialog is visible'];

test('what it said', async () => {
  expect(await holds(SAID), 'none was open yet').toEqual([]);
  await pb('click the "Keep" Button');
  expect(await holds([...SAID, ...NOT_SAID, ...OF_THE_PAGE])).toEqual([...SAID, ...OF_THE_PAGE]);
  await pb('if the Dialog starts with "Order", save "yes" as "asked"');
  await pb('ensure "{{asked}}" is "yes"');
  await expect(pb('ensure no Dialog contains "Order"', { timeout: 0 })).rejects.toThrow('the last dialog said "Order KEPT for Ada"');
  // Of a long one that was not to say it, where it does.
  await pb('click the "Tell all" Button');
  for (const line of ['no Dialog contains "Zebra"', 'the Dialog does not contain "Zebra"'])
    await expect(pb('ensure ' + line, { timeout: 0 })).rejects.toThrow(' letters) (it is there from letter 751 on)');
});

test('one on the page comes first', async () => {
  await pb('click the "Keep" Button, then click the "Show" Button');
  expect(await holds(SAID)).toEqual([]);
  await pb('ensure the Dialog starts with "Shown", and ensure no Dialog contains "Order"');
});

test('a word means there what the profile says it means for a Dialog', async () => {
  profile('Starts');
  await pb('click the "Keep" Button');
  const all = (word) => ['the Dialog contains', 'any Dialog contains', 'the Dialog tidily contains'].map((x) => x + ' "' + word + '"');
  expect(await holds([...all('Order'), ...all('KEPT')])).toEqual(all('Order'));
});
`;

test("a check of what a Dialog says is asked of the browser's own where the page shows none", async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/dialog.spec.ts': SPEC,
  });
  const meaning = { like: 'starts with', type: 'Dialog' };
  defineIn(dir, 'comparing word', 'contains', { above: true, meaning }, 'Starts');
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 3 });
});
