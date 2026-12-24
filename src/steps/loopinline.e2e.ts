// A loop written in a line, in a test on a page: a value kept for a pass is one for each pass, for the line's own
// phrases and the steps nested under it alike, and a whenever line on loops ends it as it ends a `repeat`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const HEAD = `import { appendFileSync } from 'node:fs';
import { cache, data, defineValue, flow, pb, repeat, resolve, test as base } from 'playblocks';
let made = 0;
defineValue('ticket', cache.oncePerPass(() => ++made));
defineValue('slow', cache.oncePerPass(async () => ++made));
const PAGE = 'data:text/html,' + encodeURIComponent(\`<table><tbody>\${['Ada', 'Bob', 'Cyd', 'Dan', 'Eve'].map((x) => '<tr><td>' + x + '</td></tr>').join('')}</tbody></table>
<button onclick="document.title = n.textContent += '1'">Tick</button><p id="n"></p>\`);
/** A test on the page, whose last word is told. */
const test = (title, fn) => base(title, async ({ page }) => {
  await page.goto(PAGE);
  made = 0;
  const out = await fn(page);
  appendFileSync('told.jsonl', JSON.stringify([title, out]) + '\\n');
});
const all = (name) => resolve('{{$all(' + name + ')}}');
const ticks = (page) => page.locator('#n').textContent();
`;

test('a value kept for a pass, and the limits on loops, in a loop of a line on a page', async (t) => {
  const spec = `
const LOOPS = ['3 times', 'for the first 3 Rows as "row"', 'for every Data Row in {{rows}}', 'until "{{$loop}}" is "4"'];
for (const loop of LOOPS) {
  test('own phrases: ' + loop, async () => {
    data.set('rows', [{ id: 1 }, { id: 2 }, { id: 3 }]);
    await pb(loop + ', save "{{ticket}}" as "a", then save "{{slow}}" as "b", then save "{{ticket}}{{slow}}" as "c"');
    return [all('a'), all('b'), all('c')];
  });
  test('nested steps: ' + loop, async () => {
    data.set('rows', [{ id: 1 }, { id: 2 }, { id: 3 }]);
    const seen = [];
    await pb(loop + ':', async () => {
      await pb('save "{{ticket}}" as "a"');
      seen.push(resolve('{{ticket}}'));
    });
    return [all('a'), seen];
  });
}
for (const loop of ['6 times', 'for every Row', 'for the first 5 Rows', 'for every Data Row in {{rows}}', 'until "{{$loop}}" is "9"'])
  test('ended: ' + loop, async (page) => {
    data.set('rows', [1, 2, 3, 4, 5].map((id) => ({ id })));
    // The line's step is done on the page the steps are on, once for each loop that ran on.
    let out;
    await pb('whenever a loop runs over 3 passes, click the "Tick" Button', async () => {
      out = await pb(loop + ', save "{{$loop}}" as "own"');
      await pb(loop + ':', async () => pb('save "{{$loop}}" as "under"'));
    });
    return [all('own'), all('under'), await ticks(page), out ?? null];
  });
test('failed', async () => {
  const why = await pb('whenever a loop runs over 3 passes, fail the test with "it ran on"', async () => {
    await pb('6 times, save "{{$loop}}" as "own"');
  }).catch((e) => e.message.split('\\n')[0]);
  return [all('own'), why];
});
flow('Sweep', async () => repeat(5, async () => pb('5 times, save "s" to the test as "swept"')));
test('its own step', async () => {
  await pb('whenever a loop runs over 3 passes, run "Sweep"', async () => pb('6 times, save "{{$loop}}" as "own"'));
  return [all('own'), all('swept').length];
});
test('in another browser', async (page) => {
  data.set('address', PAGE);
  await pb('open a new Browser as "Other", then navigate to "{{address}}", then switch to the 1st Browser');
  await pb('whenever a loop runs over 3 passes, click the "Tick" Button', async () => {
    await pb('in the "Other" Browser, 6 times, save "{{$loop}}" as "own"');
  });
  return [all('own'), await ticks(page), await pb('in the "Other" Browser, get the title')];
});
test('once', async () => {
  await pb('whenever a loop runs over 3 passes, save "yes" to the test as "cut" once', async () => {
    await pb('6 times, save "{{$loop}}" as "own"');
    await pb('6 times, save "{{$loop}}" as "under"');
  });
  return [all('own').length, all('under').length, all('cut')];
});
test('one gone by its turn is no pass', async (page) => {
  await pb('whenever a loop runs over 3 passes, save "yes" to the test as "cut"', async () => {
    await pb('for every Row:', async () => {
      await pb('save "{{$current.text}}" as "own"');
      if (resolve('{{$loop}}') === 1) await page.evaluate(() => document.querySelectorAll('tr')[1].remove());
    });
  });
  return [all('own'), data.test.get('cut')];
});
test('its own limit', async () => [
  await pb('until "a" is "b", or the Step\\'s round is greater than 2 then save "{{$loop}}" as "own"'),
  await pb('until "{{$loop}}" is "3", or the Step\\'s round is greater than 2 then save "{{$loop}}" as "own"'),
  all('own'),
]);
`;
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/a.spec.ts': HEAD + spec,
  });
  let failed = '';
  await runTests(dir, {}).catch((e) => {
    failed = (e as Error).message;
  });
  assert.equal(failed, '');
  const told = Object.fromEntries(
    readFileSync(join(dir, 'told.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as [string, unknown]),
  );
  const loops = [
    '3 times',
    'for the first 3 Rows as "row"',
    'for every Data Row in {{rows}}',
    'until "{{$loop}}" is "4"',
  ];
  const ended = ['for every Row', 'for the first 5 Rows', 'for every Data Row in {{rows}}'];
  assert.deepEqual(told, {
    ...Object.fromEntries(
      loops.flatMap((loop) => [
        [
          `own phrases: ${loop}`,
          [
            [1, 3, 5],
            [2, 4, 6],
            ['12', '34', '56'],
          ],
        ],
        [
          `nested steps: ${loop}`,
          [
            [1, 2, 3],
            [1, 2, 3],
          ],
        ],
      ]),
    ),
    'ended: 6 times': [[1, 2, 3], [1, 2, 3], '11', 3],
    ...Object.fromEntries(ended.map((loop) => [`ended: ${loop}`, [[1, 2, 3], [1, 2, 3], '11', null]])),
    'ended: until "{{$loop}}" is "9"': [[1, 2, 3], [1, 2, 3], '11', false],
    failed: [[1, 2, 3], 'it ran on'],
    'its own step': [[1, 2, 3], 25],
    // The line's step is done in the browser the loop is in.
    'in another browser': [[1, 2, 3], '', '1'],
    once: [3, 6, ['yes']],
    'one gone by its turn is no pass': [['Ada', 'Cyd', 'Dan'], 'yes'],
    'its own limit': [false, true, [1, 2, 1, 2]],
  });
});
