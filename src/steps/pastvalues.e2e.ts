// A check of the past asks a claim of each moment, and passes over one whose value is plainly none of the kind
// it is read as: a total that says `Loading` between two numbers. A value that could be two leaves the answer
// open, and where no moment tells, the check stops. And what a claim says beside its value holds then as now:
// how near it has to be, and that each of a list is asked by itself.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const CONFIG = "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2 });\n";

const HEAD = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const section = (name, says) => '<section aria-label="' + name + '"><p>' + says + '</p></section>';
const PAGE = '<!doctype html><title>Order</title><h1>Order</h1>'
  + section('Total', 'Loading') + section('Never', 'Loading') + section('Rate', '5') + section('Units', '12')
  + '<table><tr><td>N/A</td><td id="cell">Loading</td></tr></table><div id="note"></div>';
test.beforeEach(async ({ page }) => {
  await page.setContent(PAGE);
  await page.waitForTimeout(150);
});
/** What a section, or the last cell, says for a moment each. */
const says = async (page, where, ...words) => {
  for (const w of words) {
    await page.locator(where === 'cell' ? '#cell' : 'section[aria-label="' + where + '"] p').evaluate((e, x) => { e.textContent = x; }, w);
    await page.waitForTimeout(80);
  }
};
const LAST = 'in the last minute, ensure ';
const holds = (line) => pb(LAST + line);
const no = (line) => expect(pb(LAST + line), line).rejects.toThrow(/: no(?:, it did)? \\(looked/);
const stops = (line, why) => expect(pb(LAST + line), line).rejects.toThrow(why);
`;

const run = async (t: TestContext, spec: string) => {
  const s = await runTests(
    freshProject(t, { 'playwright.config.ts': CONFIG, 'values.spec.ts': HEAD + spec }),
    {},
  );
  assert.equal(s.failed + s.flaky, 0, JSON.stringify(s.failures, null, 1));
  assert.ok(s.passed > 0);
};

test('a moment whose value is no number is passed over, and one that could be two leaves it open', async (t) => {
  await run(
    t,
    `
test('a total that loads, shows, and loads again', async ({ page }) => {
  await says(page, 'Total', '40', '', 'N/A', '$90', 'Loading');
  await holds('the "Total" Section number was greater than 30');
  await holds('the "Total" Section number was not greater than 50');
  await no('the "Total" Section number was not greater than 30');
  await no('the "Total" Section number was less than 10');
  // Of one that never was a number, nobody can say.
  await stops('the "Never" Section number was greater than 30', /"Loading" cannot be read as number/);
  await stops('the "Never" Section number was not greater than 30', /"Loading" cannot be read as number/);
  await says(page, 'cell', '40', 'Loading');
  await holds('any Cell number was greater than 30');
  await no('no Cell number was greater than 30');
  // A filter in which no cell could be compared at that moment tells nothing of it either.
  await holds('any Row that contains a Cell number that is greater than 30 was visible');
  await no('any Row that contains a Cell number that is greater than 50 was visible');
});
test('a number that could be two', async ({ page }) => {
  await says(page, 'Rate', '1,234', '6');
  await holds('the "Rate" Section number was greater than 5');
  await stops('the "Rate" Section number was greater than 30', /it could be 1234 or 1\\.234/);
  await stops('the "Rate" Section number was not greater than 30', /it could be 1234 or 1\\.234/);
  // Either way it was not that much.
  await holds('the "Rate" Section number was not greater than 3000');
});
`,
  );
});

test('a margin holds for the past, each of a list is asked by itself, and a kept thing is itself looked back at', async (t) => {
  await run(
    t,
    `
test('how near a value has to be', async ({ page }) => {
  await says(page, 'Units', '30');
  await holds('the "Units" Section was "13" within 2');
  await no('the "Units" Section was "20" within 2');
});
test('no of one and no of another', async ({ page }) => {
  await page.evaluate(() => { note.innerHTML = '<p>Ada</p>'; });
  await page.waitForTimeout(80);
  await page.evaluate(() => { note.innerHTML = ''; });
  await holds('no "Bo" Text and no "Cy" Text was visible');
  await no('no "Bo" Text and no "Ada" Text was visible');
  await no('no "Ada" Text and no "Bo" Text was visible');
  await holds('no "Ada" Text or no "Bo" Text was visible');
});
test('a kept thing', async ({ page }) => {
  await says(page, 'Total', '40');
  await pb('save the "Total" Section as "total"');
  await says(page, 'Total', '50', 'Loading', '55');
  await holds('{{total}} was "50"');
  // Read as a number too, it is what stood on the page, and not the 40 that was kept.
  await holds('{{total}} number was greater than 45');
  await no('{{total}} number was not greater than 45');
  await holds('{{total}} number was not greater than 60');
  await no('{{total}} text number was greater than 60');
});
`,
  );
});

test('a pressed button is told as a Toggle was, and a box by its label, kept or not', async (t) => {
  await run(
    t,
    `
test('pressed for a moment', async ({ page }) => {
  await page.setContent('<button aria-pressed="false">Bold</button><button aria-pressed="false">Never</button>'
    + '<label><input type="checkbox">News</label>');
  await page.waitForTimeout(150);
  await pb('save the "Bold" Button as "bold"');
  await pb('save the "Never" Button as "never"');
  const set = (on) => page.evaluate((x) => {
    document.querySelector('button').setAttribute('aria-pressed', String(x));
    document.querySelector('input').checked = x;
  }, on);
  await set(true);
  await page.waitForTimeout(150);
  await set(false);
  await page.waitForTimeout(150);
  for (const what of ['the "Bold" Toggle', '{{bold}}', 'the "News" Checkbox'])
    for (const how of ['checked', 'filled', 'unchecked']) await holds(what + ' was ' + how);
  for (const what of ['the "Never" Toggle', '{{never}}']) {
    await holds(what + ' was unchecked');
    for (const how of ['checked', 'filled']) await no(what + ' was ' + how);
  }
  await holds('the "News" Checkbox contained "News"');
  await no('no Checkbox contained "News"');
});
`,
  );
});
