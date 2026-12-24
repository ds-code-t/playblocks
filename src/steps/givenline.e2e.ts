// A given line: what it names is looked for where the step that uses it starts, on the same line and on
// the one above it, in a test, in an app and on a live session; and what narrows `anything` holds on a page.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { RecordedUiaBackend, WindowsDriver } from '../driver-windows/index.ts';
import type { DriverHost } from './finder.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

const PAGE =
  '<button onclick="o.textContent += 1">Load</button><button onclick="o.textContent += 2">Other</button><label>Name <input></label><p id="o"></p>';

test('a given thing is used on its own line and on the next, and `anything` is narrowed', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { expect, pb, test } from 'playblocks';
test.beforeEach(({ page }) => page.setContent(${JSON.stringify(PAGE)}));
test('one line', async ({ page }) => {
  await pb('given "x" is the "Load" Button. click {{x}}.');
  await pb('click the "Other" Button. given "x" is the "Load" Button. click {{x}}.');
  await expect(page.locator('#o')).toHaveText('121');
  await pb('given "v" is "Ada". given "f" is the "Name" Textbox. enter "{{v}}" into {{f}}');
  await pb('ensure the "Name" Textbox is "Ada"');
  // Given anew on the line, it is the new one from there on.
  await pb('given "x" is the "Other" Button. click {{x}}. given "x" is the "Load" Button. click {{x}}');
  await expect(page.locator('#o')).toHaveText('12121');
});
test('the line above', async ({ page }) => {
  await pb('given "x" is the "Load" Button');
  await pb('click {{x}}');
  await expect(page.locator('#o')).toHaveText('1');
});
test('anything', async () => {
  await pb('ensure anything containing "Error" is hidden');
  await expect(pb('ensure anything containing "Other" is hidden', { timeout: 300 })).rejects.toThrow('is not hidden');
});
`,
  });
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 3 });
});

const ROWS =
  '<button onclick="o.textContent += 1">Load</button><button onclick="o.textContent = prompt(\'Who?\')">Ask</button><label>Name <input></label><p id="o"></p>' +
  '<table><tr><th>Who</th><th></th></tr><tr><td>Ada</td><td><button onclick="o.textContent += \'a\'">Pick</button></td></tr><tr><td>Bo</td><td><button onclick="o.textContent += \'b\'">Pick</button></td></tr></table>';

test('the steps nested in a given line run with its name, and so do a whenever line and its block', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { expect, pb, resolve, test } from 'playblocks';
test.beforeEach(({ page }) => page.setContent(${JSON.stringify(ROWS)}));
const all = (name) => (resolve('{{$all(' + name + ')}}') ?? []).map(String);
test('nested in it', async ({ page }) => {
  await pb('get the 1st Cell text in the 3rd Row');
  await pb('given "who" is "Ada"');
  await pb('given "r" is the 3rd Row', async () => {
    // What was given before the line is still \`it\` in it, and a name given above it is there too.
    await pb('enter it into the "Name" Textbox');
    await expect(page.locator('input')).toHaveValue('Bo');
    await pb('enter {{who}} into the "Name" Textbox');
    await pb('click the "Pick" Button in {{r}}');
    await pb('click the "Pick" Button in {{r}}');
  });
  await expect(page.locator('input')).toHaveValue('BoAda');
  await expect(page.locator('#o')).toHaveText('bb');
  await expect(pb('click the "Pick" Button in {{r}}', { timeout: 300 })).rejects.toThrow();
  const fails = pb('given "r" is the 3rd Row', async () => {
    await pb('ensure the "Nobody" Button is visible', { timeout: 300 });
  });
  await expect(fails).rejects.toThrow('Nobody');
});
test('over a whenever block', async ({ page }) => {
  await pb('given "c" is "Bo"');
  await pb('given "r" is the 3rd Row');
  await pb('whenever a phrase ends, save {{c}} as "flat"');
  await pb('whenever a step ends, click the "Pick" Button in {{r}}', async () => {
    await pb('enter {{c}} into the "Name" Textbox');
    await pb('click the "Load" Button');
  });
  await expect(page.locator('input')).toHaveValue('Bo');
  await expect(page.locator('#o')).toHaveText('b1b');
  expect(new Set(all('flat'))).toEqual(new Set(['Bo']));
  await pb('given "c" is "Al"');
  await pb('whenever the page is blocked, answer {{c}} to the Dialog', async () => {
    await pb('click the "Ask" Button');
  });
  await expect(page.locator('#o')).toHaveText('Al');
});
test('over a whenever line on its own', async ({ page }) => {
  await pb('given "c" is "Bo"');
  await pb('whenever a step ends, save {{c}} as "s"');
  await pb('whenever a step takes over 1 second, save {{c}} as "late"');
  // The step after takes the names as it does, and one of its own is none of the line's.
  await pb('given "d" is {{c}}');
  await pb('enter {{d}} into the "Name" Textbox');
  await expect(page.locator('input')).toHaveValue('Bo');
  await pb('given "c" is "Al"');
  await pb('enter {{c}} into the "Name" Textbox');
  await expect(page.locator('input')).toHaveValue('BoAl');
  expect(all('s')).toEqual(['Bo', 'Bo']);
  await pb('wait for the "Nope" Button or 3 seconds, then click the "Load" Button');
  expect(all('late')).toEqual(['Bo']);
  await expect(page.locator('#o')).toHaveText('');
});
`,
  });
  const s = await runTests(dir, {});
  assert.deepEqual([s.passed, s.failed], [3, 0], JSON.stringify(s.failures, null, 1));
});

/** The recorded window of an app (a tree of UI Automation), so an app is there on every machine. */
const ORDERS = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');

test('given lines in an app of a test', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { expect, pb, resolve, test } from 'playblocks';
test('in an app', async () => {
  await pb('open the "Orders" App');
  await pb('given "c" is the 1st Cell');
  await pb('save {{c}} as "v"');
  expect(String(resolve('{{v}}'))).toBe('Bread');
  await pb('given "r" is the 2nd Row. save the 1st Cell in {{r}} as "w"');
  await pb('save the 1st Cell in the 2nd Row as "x"');
  expect(String(resolve('{{w}}'))).toBe(String(resolve('{{x}}')));
  await pb('given "n" is "5"');
  await pb('ensure "{{n}}" is "5"');
});
test('wherever a step of an app reads it', async () => {
  await pb('open the "Orders" App');
  const c = 'given "c" is the 1st Cell';
  await pb(c);
  await pb('log {{c}}');
  await pb(c);
  await pb('if {{c}} is "Bread" then save "yes" as "a", else save "no" as "a"');
  expect(resolve('{{a}}')).toBe('yes');
  await pb(c);
  await pb('if {{c}} is "Milk" then save "yes" as "a", else save "no" as "a"');
  expect(resolve('{{a}}')).toBe('no');
  await pb(c);
  expect(String(await pb('return {{c}}'))).toBe('Bread');
  await pb('given "n" is the Rows');
  await pb('for all of {{n}} as "r", save the 1st Cell in {{r}} as "first"');
  expect((resolve('{{$all(first)}}') as unknown[]).map(String)).toEqual(['Bread', 'Milk', 'Eggs']);
  await pb('given "z" is the "Nope" Button');
  await pb('ensure {{z}} does not exist');
});
`,
  });
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: ORDERS });
  assert.deepEqual([s.passed, s.failed], [2, 0], JSON.stringify(s.failures, null, 1));
});

/** Lines one after the other on a live session, and how the last one fails. */
const session = (host: DriverHost, lines: string[]): Promise<string | undefined> =>
  withScope('test', 'given', async () => {
    for (const line of lines)
      try {
        await runOnDriver(host, line, { timeout: 600 });
      } catch (e) {
        return `${line}: ${(e as Error).message}`;
      }
    return undefined;
  });

test('a given line on a live session names it for the lines after, until it is given anew', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const on = async (lines: string[]) => {
    await page.setContent(PAGE);
    return [
      await session(driverHost(new BrowserDriver(page), process.cwd(), page), lines),
      await page.textContent('#o'),
    ];
  };
  // It runs nothing: what it names may come later, and is found when a line uses it.
  assert.deepEqual(await on(['given "x" is the "Nope" Button']), [undefined, '']);
  assert.deepEqual(await on(['given "x" is the "Load" Button', 'click {{x}}', 'click {{x}}']), [
    undefined,
    '11',
  ]);
  assert.deepEqual(await on(['given "x" is the "Load" Button. click {{x}}']), [undefined, '1']);
  assert.deepEqual(
    await on([
      'given "x" is the "Load" Button',
      'click {{x}}',
      'given "x" is the "Other" Button',
      'click {{x}}',
    ]),
    [undefined, '12'],
  );
  // One the evaluator reads, looked for where the line starts and not in the place it is used in.
  assert.deepEqual(
    await on(['given "x" is (the 2nd Button) containing "Other"', 'below the "Load" Button, click {{x}}']),
    [undefined, '2'],
  );
  const [failed] = await on(['given "x" is the "Nope" Button', 'click {{x}}']);
  assert.match(failed!, /click \{\{x\}\}: nothing matches Button "Nope"/);
  // A value is worked out when it is used.
  assert.deepEqual(
    await on([
      'given "v" is "{{late}}"',
      'save "Ada" as "late"',
      'enter "{{v}}" into the "Name" Textbox',
      'ensure the "Name" Textbox is "Ada"',
    ]),
    [undefined, ''],
  );
});

test("a given line on a live session of an app's window", async () => {
  const states = JSON.parse(readFileSync(ORDERS, 'utf8'));
  const driver = await new WindowsDriver(new RecordedUiaBackend([states].flat()), {
    app: 'orders.exe',
  }).attach();
  const failed = await session(driverHost(driver), [
    'given "c" is the 1st Cell',
    'ensure {{c}} is visible',
    'save {{c}} as "v"',
    'ensure "{{v}}" is "Bread"',
  ]);
  assert.equal(failed, undefined);
});
