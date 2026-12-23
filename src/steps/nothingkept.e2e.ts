// A reference on its own where a line goes through things, or asks one: a list a step saved is gone
// through item by item, what a line saved is all gone through, a kept element is the one place, and a name
// nothing was saved as is told as that, never as a value: a check that it is not there stops, since it could
// never fail. On a page and on a live session alike, and in a test, where a name given with `as` is its line's.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { data, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const row = (name: string) =>
  `<tr><td>${name}</td><td><button onclick="this.dataset.n = 1 + Number(this.dataset.n ?? 0)">Pick</button></td></tr>`;
const PAGE = `<main><table>${row('Ada')}${row('Bob')}${row('Cy')}</table></main>`;

test('a loop over a reference, and a name nothing was saved as', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  for (const where of ['a page', 'a live session']) {
    const page = await browser.newPage();
    await page.setContent(PAGE);
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    const run = (line: string) =>
      where === 'a page'
        ? runSentence(page, line, { timeout: 300 })
        : runOnDriver(host, line, { timeout: 300 });
    /** How often each Pick was pressed since the last look. */
    const pressed = () =>
      page.locator('button').evaluateAll((all) =>
        all
          .map((b) => {
            const n = (b as HTMLElement).dataset.n ?? '0';
            delete (b as HTMLElement).dataset.n;
            return n;
          })
          .join(''),
      );
    await withScope('test', where, async () => {
      data.set('names', ['Bob', 'Cy']);
      data.set('orders', [{ name: 'Cy' }, { name: 'Cy' }]);
      data.set('none', []);
      await run('ensure the 2nd Row is visible as "kept"');
      await run('for {{names}}, click the "Pick" Button in the Row containing "{{$current}}"');
      assert.equal(await pressed(), '011', where);
      await run('for {{orders}} as "order", click the "Pick" Button in the Row containing "{{order.name}}"');
      assert.equal(await pressed(), '002', where);
      // One element is one pass, in it.
      await run('for {{kept}}, click the "Pick" Button');
      assert.equal(await pressed(), '010', where);
      await run('ensure {{kept}} exists');
      await run('ensure {{names}} exists');

      const nothing = /the step needs a value, and \{\{nobody\}\} found nothing/;
      for (const line of [
        'for {{nobody}}, click the 1st "Pick" Button',
        'in {{nobody}}, click the 1st "Pick" Button',
        'click {{nobody}}',
        'ensure {{nobody}} is visible',
        'ensure {{nobody}} is not visible',
        'if {{nobody}} is visible, click the 1st "Pick" Button',
        'ensure {{nobody}} does not exist',
        'ensure {{names}} and {{nobody}} do not exist',
        'ensure {{nobody}} is empty',
        'ensure "{{nobody}}" equals ""',
        'ensure {{nobody}} is not "Zed"',
        'ensure "{{nobody}}" does not contain "Zed"',
      ])
        await assert.rejects(run(line), nothing, `${where}: ${line}`);
      await assert.rejects(
        run('ensure {{$USER.name}} is empty'),
        /\{\{\$USER\.name\}\} found nothing/,
        where,
      );
      // A part that is not there is asked of a value that is, and a question may be about any name.
      await run('ensure {{orders[0].paid}} does not exist');
      await run('ensure {{orders[0].paid}} is empty');
      await run('ensure {{nobody}} has no value');
      await run('ensure {{$default(nobody, "")}} is empty');
      await run('if {{nobody}} is not "Zed", ensure {{names}} exists');
      await run('if {{nobody}} does not exist, click the 3rd "Pick" Button');
      assert.equal(await pressed(), '001', where);
      await assert.rejects(run('ensure {{nobody}} exists'), /ensure \{\{nobody\}\} exists/, where);
      await run('if {{nobody}} exists, click the 1st "Pick" Button');
      await assert.rejects(
        run('for {{none}}, click the 1st "Pick" Button'),
        (e: Error & { possibleCause?: string }) =>
          /for all of \{\{none\}\}: there is nothing to repeat for/.test(e.message) &&
          /"for any of \{\{none\}\}"/.test(e.possibleCause ?? ''),
        where,
      );
      await assert.rejects(
        run('for "Save", click the 1st "Pick" Button'),
        /a loop goes through things/,
        where,
      );
      assert.equal(await pressed(), '000', where);

      // A value names no place and no thing: that none is there, or in it, cannot be asked.
      data.set('map', { a: 1 });
      data.set('blank', '');
      for (const [line, why] of [
        ['ensure no "Pick" Button in {{names}} is visible', /\{\{names\}\} holds a value \(\["Bob","Cy"\]\)/],
        ['ensure no "Pick" Button in {{map}} is visible', /\{\{map\}\} holds a value/],
        ['ensure no "Pick" Button in {{blank}} is visible', /\{\{blank\}\} holds an empty text/],
        ['wait for {{blank}}', /holds an empty text, which names no thing/],
        ['click {{blank}}', /holds an empty text/],
        [
          'click the "Pick" Button in the Row containing "{{blank}}"',
          /holds an empty text, which names no Row/,
        ],
        ['in {{names}}, click the 1st "Pick" Button', /a value \(\["Bob","Cy"\]\) is nothing on the page/],
        [
          'for {{orders[0].name}}, click the 1st "Pick" Button',
          /it holds one value \("Cy"\), and a loop goes/,
        ],
        [
          'for 3 of {{names}}, click the 1st "Pick" Button',
          /for 3 of \{\{names\}\}: 2 found, and it needs 3/,
        ],
      ] as const)
        await assert.rejects(run(line), why, `${where}: ${line}`);
      await run('for 1 of {{names}}, click the "Pick" Button in the Row containing "{{$current}}"');
      assert.equal(await pressed(), '010', where);
      await run('for {{orders[name="Cy"].name}}, click the "Pick" Button in the Row containing "Ada"');
      assert.equal(await pressed(), '200', where);

      // What a line saved more than once, or of several things, is gone through whole.
      await run('save every Row as "rows"');
      for (const line of [
        'for {{rows}} as "r", click the "Pick" Button in {{r}}',
        'for all of {{rows}}, click the "Pick" Button',
        'for any of {{rows}} as "r", click the "Pick" Button in {{r.query}}',
      ]) {
        await run(line);
        assert.equal(await pressed(), '111', `${where}: ${line}`);
      }
      await run('for {{rows[1]}}, click the "Pick" Button');
      assert.equal(await pressed(), '010', where);
      await run('save "Ada" as "who"');
      await run('save "Cy" as "who"');
      await run('for {{who}} as "x", click the "Pick" Button in the Row containing "{{x}}"');
      assert.equal(await pressed(), '101', where);
      // One that is gone is passed over.
      await page.evaluate(() => document.querySelector('tr')!.remove());
      await run('for {{rows}} as "r", click the "Pick" Button in {{r}}');
      assert.equal(await pressed(), '11', where);
    });
    await page.close();
  }
});

const SPEC = `import { pb, test } from 'playblocks';
const HTML = '<div role="dialog" aria-label="Saving"><h2>Saving</h2></div><button onclick="document.title = 1">OK</button>';
const lines = [
  'ensure {{d}} does not exist',
  'ensure {{d}} exists',
  'if {{d}} does not exist, click the "OK" Button',
  'if {{d}} exists, click the "OK" Button',
  'ensure {{d}} is not visible',
  'click {{d}}',
];
for (const line of lines)
  test(line, async ({ page }) => {
    await page.setContent(HTML);
    await pb('ensure the "Saving" Dialog is visible as "d"');
    const e = await pb(line).then(() => undefined, (x) => x);
    test.expect(String(e?.message)).toMatch(/\\{\\{d\\}\\} found nothing[\\s\\S]*"d" was given with \`as\`/);
    test.expect(await page.title()).toBe('');
  });
test('kept by a line of its own, and known to the steps nested under its line', async ({ page }) => {
  await page.setContent(HTML);
  await pb('ensure the "Saving" Dialog is visible as "d":', async () => {
    await pb('ensure {{d}} exists');
  });
  await pb('save the "Saving" Dialog as "kept"');
  await pb('ensure {{kept}} exists');
  await page.setContent('<p>Done</p>');
  await pb('ensure {{kept}} does not exist');
});
`;

test('a name given with `as` is over with its line, and whatever asks for it says so', async (t) => {
  const dir = freshProject(t, { 't.spec.ts': SPEC });
  const { ok } = await runTests(dir, {}).then(
    () => ({ ok: true }),
    (e) => ({ ok: String((e as Error).message) }),
  );
  assert.equal(ok, true);
});
