// `if <step>` and `if able to <step>` (held, Dan, voice, 2026-12-12 03:18 to 03:20): a bare step runs
// for real and its result is the condition (its returned value, else true); `if able to` catches a
// failure and gives false.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { resolve } from '../template/index.ts';
import { runSentence } from './run.ts';

test('if <step> reads the step result; if able to <step> catches its failure', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(process.env.CHR ? { executablePath: process.env.CHR } : {}),
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<button onclick="this.textContent = \'Done\'">OK</button>');
  const run = (s: string) => runSentence(page, s, { timeout: 800 });
  // A step that returns nothing is true.
  await run('if click the "OK" Button, save "ran" as "a", else save "not" as "a"');
  assert.equal(resolve('{{a}}'), 'ran');
  // A step that returns a value: that value, read as true or false.
  await run('if save "" as "blank", save "yes" as "b", else save "no" as "b"');
  assert.equal(resolve('{{b}}'), 'no');
  await run('if save "x" as "full", save "yes" as "c", else save "no" as "c"');
  assert.equal(resolve('{{c}}'), 'yes');
  // A bare step that fails fails the step; if able to gives false instead.
  await assert.rejects(run('if click the "Absent" Button, save "yes" as "d"'));
  await run('if able to click the "Absent" Button, save "yes" as "e", else save "no" as "e"');
  assert.equal(resolve('{{e}}'), 'no');
});

test('enter with no target: the context gives it, else the Active Element (held 2026-12-12 02:43)', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(process.env.CHR ? { executablePath: process.env.CHR } : {}),
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<label>Name <input></label><label>Notes <textarea></textarea></label>');
  const run = (s: string) => runSentence(page, s, { timeout: 800 });
  await run('click the "Name" Textbox, then enter "Ada"');
  assert.equal(await page.locator('input').inputValue(), 'Ada');
  await run('in the "Notes" Text Area, enter "hello"');
  assert.equal(await page.locator('textarea').inputValue(), 'hello');
  await run('ensure the Active Element is the "Notes" Text Area');
  await run('enter " there" into the Active Element');
  assert.equal(await page.locator('textarea').inputValue(), 'hello there');
});
