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
        // However the name is written, and where a thing is looked for in it.
        'ensure {{`nobody`}} does not exist',
        'ensure {{`no.body`}} does not exist',
        'ensure {{2nd}} does not exist',
        'ensure {{zurück}} is empty',
        'ensure {{(nobody[name="Cy"].name)}} is empty',
        'ensure no Data Row in {{nobody}} contains "Zed"',
        'ensure no Data Row in {{nobody}} exists',
        // Among other words, on either side.
        'ensure "Hi {{nobody}}" is not "Zed"',
        'ensure "Hi" is not "{{nobody}} Zed"',
        'ensure "Hi {{nobody}}" is not the 1st Row',
        'ensure the 1st Row does not contain "Hi {{nobody}}"',
        'ensure no Row contains "Hi {{nobody}}"',
        'ensure no Data Row in {{orders}} contains "Hi {{nobody}}"',
        // In the words a thing is found by, and those of what it is placed by: it would be another thing.
        'ensure no "Hi {{nobody}}" Button exists',
        'ensure the "Hi {{nobody}}" Button is not visible',
        'ensure no Row containing "Hi {{nobody}}" exists',
        'ensure no "Pick" Button in the Row containing "Hi {{nobody}}" exists',
        'ensure no Button whose name contains "Hi {{nobody}}" exists',
        'ensure no Row containing ("Zed" or "Hi {{nobody}}") exists',
        'ensure no Data Row in {{orders}} containing "Hi {{nobody}}" exists',
        'ensure no "Hi {{nobody}}" Match in the Page',
        'ensure no "Hi {{orders[0].paid}}" Button exists',
        'if no "Hi {{nobody}}" Button exists, click the 1st "Pick" Button',
        'if no Row containing "Hi {{nobody}}" exists, click the 1st "Pick" Button',
        'click any "Hi {{nobody}}" Button',
        'for any Row containing "Hi {{nobody}}", click the 1st "Pick" Button',
      ])
        await assert.rejects(
          run(line),
          /the step needs a value, and \{\{.+\}\} found nothing/,
          `${where}: ${line}`,
        );
      await assert.rejects(run('ensure {{nobody}} is empty'), nothing, where);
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
      await run('ensure no "Hi {{$default(nobody, 7)}}" Button exists');
      await run('if {{nobody}} is not "Hi {{nobody}}", ensure {{names}} exists');
      await run('if {{nobody}} is not "Zed", ensure {{names}} exists');
      await run('if {{nobody}} does not exist, click the 3rd "Pick" Button');
      assert.equal(await pressed(), '001', where);
      await assert.rejects(run('ensure {{nobody}} exists'), /ensure \{\{nobody\}\} exists/, where);
      await run('if {{nobody}} exists, click the 1st "Pick" Button');
      await run('if {{nobody}}, click the 1st "Pick" Button');
      await run('if {{nobody}} has a value, click the 1st "Pick" Button');
      await run('if no Data Row in {{nobody}} contains "Zed", ensure {{names}} exists');
      await run('ensure no Data Row in {{orders}} contains "Zed"');
      // What was let go was there: that it is gone can be asked, of nothing else.
      for (const name of ['left', 'left over', 'left-over', '`left.over`']) {
        await run(`save "x" as "${name}"`);
        await assert.rejects(run(`ensure {{${name}}} does not exist`), /does not exist/, `${where}: ${name}`);
        await run(`forget "${name}"`);
        await run(`ensure {{${name}}} does not exist`);
        await run(`ensure {{${name}}} is empty`);
        await assert.rejects(run(`ensure {{${name}}} exists`), /it is not there/, `${where}: ${name}`);
      }
      await run('forget "nobody"');
      await assert.rejects(run('ensure {{nobody}} does not exist'), nothing, where);
      await assert.rejects(
        run('for {{none}}, click the 1st "Pick" Button'),
        (e: Error & { possibleCause?: string }) =>
          /^for \{\{none\}\}: there is nothing to repeat for/.test(e.message) &&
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
      // However the name is written, and where it says which place it is looked for in.
      for (const [name, ...refs] of [
        ['my-rows', 'my-rows', '`my-rows`', 'test: my-rows'],
        ['2nd', '2nd'],
        ['zurück', 'zurück', '`zurück`'],
        ['page.rows', 'page.rows', '`page`.rows'],
        ['`page.rows`', '`page.rows`'],
      ]) {
        await run(`save every Row as "${name}"`);
        for (const ref of refs) {
          await run(`for {{${ref}}} as "r", click the "Pick" Button in {{r}}`);
          assert.equal(await pressed(), '111', `${where}: {{${ref}}}`);
          await run(`ensure {{${ref}}}'s count is 3`);
        }
        if (name === 'page.rows') continue;
        // Looked in, they are all of them.
        for (const ref of refs) {
          await run(`click every "Pick" Button in {{${ref}}}`);
          assert.equal(await pressed(), '111', `${where}: in {{${ref}}}`);
        }
        // One thing is itself under it, never another with its words.
        await run(`save the 2nd "Pick" Button as "${name}"`);
        for (const ref of refs) {
          await run(`click {{${ref}}}`);
          assert.equal(await pressed(), '010', `${where}: click {{${ref}}}`);
        }
      }
      await run('save "Ada" as "who"');
      await run("ensure {{who}}'s count is 1");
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

const SPEC = `import { pb, step, test } from 'playblocks';
const HTML = '<div role="dialog" aria-label="Saving"><h2>Saving</h2></div><button onclick="document.title = 1">OK</button>';
const lines = [
  'ensure {{d}} does not exist',
  'ensure {{d}} exists',
  'if {{d}} does not exist, click the "OK" Button',
  'if {{d}} exists, click the "OK" Button',
  'ensure {{d}} is not visible',
  'click {{d}}',
  'if {{d}}, click the "OK" Button',
  'if {{d}} has no value, click the "OK" Button',
  'until {{d}} is false: click the "OK" Button',
  'if "{{d}}!", click the "OK" Button',
  'ensure {{\`d\`}} does not exist',
  'save {{d}} as "kept"',
  'wait for {{d}}',
  'ensure no "OK {{d}}" Button exists',
  'if no Row containing "Hi {{d}}" exists, click the "OK" Button',
];
for (const line of lines)
  test(line, async ({ page }) => {
    await page.setContent(HTML);
    await pb('ensure the "Saving" Dialog is visible as "d"');
    const e = await pb(line).then(() => undefined, (x) => x);
    test.expect(String(e?.message)).toMatch(/\\{\\{\`?d\`?\\}\\} found nothing[\\s\\S]*"d" was given with \`as\`/);
    test.expect(await page.title()).toBe('');
  });
test('the name a loop gives is over with the loop', async ({ page }) => {
  await page.setContent(HTML);
  await pb('for every Button as "b", ensure {{b}} exists');
  await test.expect(pb('ensure {{b}} does not exist')).rejects.toThrow(/"b" was given with \`as\`/);
});
test('pb.test asks no more than a line does', async ({ page }) => {
  await page.setContent(HTML);
  await pb('ensure the "Saving" Dialog is visible as "d"');
  for (const claim of ['{{d}} exists', '{{d}} does not exist', '{{nobody}} is visible'])
    await test.expect(pb.test(claim), claim).rejects.toThrow(/found nothing/);
  test.expect(await pb.test('{{nobody}} exists')).toBe(false);
  test.expect(await pb.test('{{nobody}} does not exist')).toBe(true);
});
const ROWS = '<table>' + ['Ada', 'Bob', 'Cy'].map((n) => '<tr><td>' + n +
  '</td><td><button onclick="document.title += \\' ' + n + '\\'">Pick</button></td></tr>').join('') + '</table>';
for (const [ref, keys] of [['rows', []], ['pay.rows', ['pay']], ['shop.pay.rows', ['pay', 'shop']]] as const)
  test('what is kept together is all of it under {{' + ref + '}}', async ({ page }) => {
    await page.setContent(ROWS);
    let save = () => pb('save every Row as "rows"');
    for (const name of keys) {
      const inner = save;
      save = () => step('Group', inner, { name });
    }
    await save();
    for (const [line, pressed] of [
      ['click every "Pick" Button in {{' + ref + '}}', 'Ada Bob Cy'],
      ['for every Row in {{' + ref + '}}, click the "Pick" Button in it', 'Ada Bob Cy'],
      ['for {{' + ref + '}} as "r", click the "Pick" Button in {{r}}', 'Ada Bob Cy'],
      ['click the "Pick" Button in {{' + ref + '[1]}}', 'Bob'],
      ['ensure every Row in {{' + ref + '}} is visible', ''],
      ["ensure {{" + ref + "}}'s count is 3", ''],
    ]) {
      await page.evaluate(() => (document.title = ''));
      await pb(line);
      test.expect((await page.title()).trim(), line).toBe(pressed);
    }
    await test.expect(pb('click the "Pick" Button in {{' + ref + '}}', { timeout: 300 })).rejects.toThrow(/3/);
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
