// A claim held against a list with a thing that is not there: the others decide it where they can, whatever the
// one that is not there would say; where they cannot, the claim does not hold, with `not` or without. So it is
// under a how-many word too, in a check and in a condition. In a test and on a live session.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const section = (name: string, says: string) => `<section aria-label="${name}"><p>${says}</p></section>`;
// There is no X Section.
const PAGE = `<!doctype html><title>Lists</title>${section('A', 'one two')}${section('B', 'two')}${section('C', 'three')}
<label for="s">Size</label><select id="s"><option>Small</option><option>Large</option></select>
<table><tr><td>Ada</td></tr></table>`;
const A = 'the "A" Section text';
const B = 'the "B" Section text';
const C = 'the "C" Section text';
const X = 'the "X" Section text';

const HOLD = [
  `${A} contains (${B} or ${X})`,
  // C is not in it, so all of them are not, whatever X says.
  `${A} does not contain (${C} and ${X})`,
  `${A} is not (${C} and ${X})`,
  `${A} does not contain (a number and ${X})`,
  `the "Size" Dropdown's options do not contain ("Huge" and ${X})`,
  `${A} contains any of (${B} or ${X})`,
  `${A} contains at least 1 of (${B} and ${X})`,
  `any of (${A} and ${X}) contains "one"`,
];
const FAIL = [
  `${A} contains (${C} or ${X})`,
  `${A} does not contain (${B} and ${X})`,
  `${A} does not contain (${C} or ${X})`,
  `${A} is not ("one two" and ${X})`,
  `the "Size" Dropdown's options do not contain ("Small" and ${X})`,
  `${A} contains any of (${C} or ${X})`,
  `${A} contains none of (${C} and ${X})`,
  `${A} contains none of (${B} and ${X})`,
  `${A} contains exactly 1 of (${B} and ${X})`,
  `any of (${A} and ${X}) contains "nine"`,
  `none of (${A} and ${X}) contains "nine"`,
  `exactly 1 of (${A} and ${X}) contains "one"`,
];

test('the others of a list decide a claim where they can, and else it does not hold', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const host = driverHost(new BrowserDriver(page, { timeout: 300 }), process.cwd());
  for (const [way, run] of [
    ['test', (line: string) => runSentence(page, line, { timeout: 300 })],
    ['session', (line: string) => runOnDriver(host, line, { timeout: 300 })],
  ] as const) {
    for (const claim of HOLD) await assert.doesNotReject(run(`ensure ${claim}`), `${way}: ${claim}`);
    for (const claim of FAIL)
      await assert.rejects(run(`ensure ${claim}`), { code: 'E_ASSERT' }, `${way}: ${claim}`);
    // In a condition it is a yes or a no, and stops nothing.
    await run(`if ${A} contains any of (${C} or ${X}), click the "Nope" Button`);
    await run(`if any of (${A} and ${X}) contains "nine", click the "Nope" Button`);
  }
});

test('a check that nothing is as described warns where what it is held against is not there', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts': "import { defineConfig } from 'playblocks';\nexport default defineConfig({});\n",
    'warns.spec.ts': `import { pb, test } from 'playblocks';
test('warns', async ({ page }) => {
  await page.setContent('<table><tr><td>Ada</td></tr></table>');
  await pb('ensure no Row that contains the "Nope" Cell text exists');
});
`,
  });
  const s = await runTests(dir, {});
  assert.equal(s.passed, 1, JSON.stringify(s.failures));
  const warned = filesLeft(join(dir, 'playblocks-results'))
    .filter(([name]) => name.endsWith('log.jsonl'))
    .flatMap(([, text]) => text.trim().split('\n'))
    .map((l) => JSON.parse(l) as { msg?: string; lvl?: string })
    .filter((l) => l.lvl === 'warn');
  assert.ok(
    warned.some(
      (l) => l.msg === 'no Row is as described, and the "Nope" Cell it is held against is not there',
    ),
    JSON.stringify(warned),
  );
});
