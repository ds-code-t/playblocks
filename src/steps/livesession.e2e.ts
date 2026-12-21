// A line on a live session (`npx playblocks step`, the Workbench's Try a step) means what it means in
// a test: a value is checked by the one evaluator, a line's mode word says what its failure does, and a
// condition may ask a value.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import type { DriverHost } from './finder.ts';
import { runOnDriver } from './ondriver.ts';
import './run.ts';

test('a line on a live session checks values, counts and options, and heeds its mode word', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    '<label>Email <input value="a@b.c"></label><label>Colour <select><option>Red</option><option>Blue</option></select></label>' +
      '<button onclick="o.textContent = \'Pressed\'">Go</button><p id="o"></p><ul><li>One</li><li>Two</li></ul>',
  );
  const driver = new BrowserDriver(page);
  const h: DriverHost = {
    driver,
    kind: 'browser',
    cwd: process.cwd(),
    page,
    async snap() {
      h.last = new Snapshot(await driver.snapshot());
      return h.last;
    },
    input: (fn) => fn(),
  };
  const said: string[] = [];
  const run = (line: string) =>
    runOnDriver(h, line, { timeout: 600, log: (m) => said.push(m) }).then((r) => r.done);

  assert.deepEqual(await run('ensure the "Email" Textbox value is "a@b.c"'), ['ensure']);
  await assert.rejects(run('ensure the "Email" Textbox value contains "zz"'), /holds for 0 of 1/);
  assert.deepEqual(await run('select "Blue" from the "Colour" Dropdown'), ['select']);
  assert.deepEqual(await run('ensure the "Colour" Dropdown value is "Blue"'), ['ensure']);
  assert.deepEqual(await run('ensure the "Colour" Dropdown options equal "Red" and "Blue"'), ['ensure']);
  assert.deepEqual(await run('ensure the List Items count is 2'), ['ensure']);
  await assert.rejects(run('ensure the List Items count is 3'));
  // A value is no element: `it` stays what the phrase before it found.
  assert.deepEqual(
    await run(
      'ensure the "Email" Textbox is visible, ensure the "Colour" Dropdown value is "Blue", then clear it',
    ),
    ['ensure', 'ensure', 'clear'],
  );
  assert.deepEqual(await run('if the "Email" Textbox value is "", click the "Go" Button'), [
    'if:held',
    'click',
  ]);
  assert.deepEqual(await run('ensure the "Pressed" Text is visible'), ['ensure']);

  // A failure stops the line, unless its mode word says otherwise; then the log says what failed.
  await assert.rejects(run('click the "Missing" Button'));
  said.length = 0;
  await run('try click the "Missing" Button');
  await run('verify click the "Missing" Button');
  await run('verify the "Email" Textbox value is "x"');
  assert.match(said[0], /^did not work: .*Missing/);
  assert.match(said[1], /^soft failure: .*Missing/);
  assert.match(said[2], /^soft failure: .*holds for 0 of 1/);
});
