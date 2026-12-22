// Fields that hold a value and no text, worked by the steps: a date and a time by their parts, a
// slider by its keys, however far a key moves it and whichever way. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { filesLeft, freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<label>Due <input id="due" type="date"></label><label>At <input id="at" type="time"></label>
  <label>Volume <input id="volume" type="range"></label><label>Fine <input id="fine" type="range" max="1" step="0.05"></label>
  <label>Far <input id="far" type="range" max="1000"></label><label>Fours <input id="fours" type="range" step="4"></label>
  <label>Off <input id="off" type="range" disabled></label>
  <label>Slow <input id="slow" type="date"></label><label>Fixed <input id="fixed" type="date"></label>
  <span id="turned" role="slider" tabindex="0" aria-label="Turned" aria-valuemin="0" aria-valuemax="10" aria-valuenow="3" style="display:inline-block;width:20px;height:20px;background:#999"></span>
  <span id="stuck" role="slider" tabindex="0" aria-label="Stuck" aria-valuenow="3" style="display:inline-block;width:20px;height:20px;background:#999"></span>
  <script>
    // One a page is slow with, and writes back as it was after each key; one whose year it keeps.
    slow.oninput = () => {
      const [was, t] = [slow.value, performance.now()];
      while (performance.now() - t < 12);
      setTimeout(() => { slow.value = was; }, 5);
    };
    fixed.oninput = () => { fixed.value &&= '2000' + fixed.value.slice(-6); };
    turned.onkeydown = (e) => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (by) turned.setAttribute('aria-valuenow', Math.min(10, Math.max(0, +turned.getAttribute('aria-valuenow') + by)));
    };
  </script>`;

for (const how of ['page', 'session'] as const)
  test(`a date, a time and a slider hold what a step gives them (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.setContent(PAGE);
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    const run = (line: string, mode: 'human' | 'full' = 'human') =>
      how === 'page'
        ? runSentence(page, line, { timeout: 1500, mode })
        : runOnDriver(host, line, { timeout: 1500, mode });
    const value = (id: string) => page.locator(`#${id}`).inputValue();
    for (const [line, id, held] of [
      ['enter "2026-12-24" into the "Due" Date Box', 'due', '2026-12-24'],
      ['enter "13/01/2027" into the "Due" Date Box', 'due', '2027-01-13'],
      ['paste "2027-01-14" into the "Due" Date Box', 'due', '2027-01-14'],
      ['set the "Due" Date Box to "2027-01-15"', 'due', '2027-01-15'],
      ['in the "Due" Date Box, enter "2027-01-16"', 'due', '2027-01-16'],
      ['clear the "Due" Date Box', 'due', ''],
      ['enter "9:30 PM" into the "At" Textbox', 'at', '21:30'],
      ['set the "Volume" Slider to "80"', 'volume', '80'],
      ['set the "Volume" Slider to "79"', 'volume', '79'],
      ['set the "Volume" Slider to "0"', 'volume', '0'],
      ['set the "Fine" Slider to "0.15"', 'fine', '0.15'],
      ['set the "Far" Slider to "777"', 'far', '777'],
      ['set the "Fours" Slider to "44"', 'fours', '44'],
    ]) {
      await run(line);
      assert.equal(await value(id), held, line);
    }
    // Full access gives the date straight, in the field's own writing too.
    await run('enter "24/12/2026" into the "Due" Date Box', 'full');
    assert.equal(await value('due'), '2026-12-24');
    // A slider whose Up key lowers it.
    await run('set the "Turned" Slider to "7"');
    assert.equal(await page.locator('#turned').getAttribute('aria-valuenow'), '7');
    // A page that writes the field back while it is typed: what it undid is typed again, or the step says so.
    for (const day of ['2027-03-14', '2026-11-30', '2027-10-02']) {
      await run(`enter "${day}" into the "Slow" Date Box`);
      assert.equal(await value('slow'), day);
    }
    await assert.rejects(
      run('enter "2027-03-14" into the "Fixed" Date Box'),
      /did not take "2027-03-14": its year is 2000/,
    );
    // What cannot be is said, and never passes.
    await assert.rejects(run('enter "soon" into the "Due" Date Box'), /"soon" cannot be read as date/);
    await assert.rejects(run('set the "Volume" Slider to "loud"'), /"loud" cannot be read as number/);
    await assert.rejects(
      run('set the "Fours" Slider to "42"'),
      /never stands at 42: from 4\d it goes to 4\d/,
    );
    await run('set the "Volume" Slider to "100"');
    await assert.rejects(run('set the "Volume" Slider to "120"'), /stays at 100/);
    await assert.rejects(run('set the "Stuck" Slider to "5"'), /stays at 3: its keys do not move it/);
    await assert.rejects(run('set the "Off" Slider to "60"'), /it is disabled now/);
  });

test("a step's log says that the page emptied a date once it was whole, as a list of dates does", async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'days.spec.ts': `import { pb, test } from 'playblocks';
test('days', async ({ page }) => {
  await page.setContent('<label>Day <input id="day" type="date"></label><ul id="days"></ul><script>day.oninput = () => { if (day.value > "2000") { days.innerHTML += "<li>" + day.value + "</li>"; day.value = ""; } };</script>');
  await pb('enter "2027-03-14" into the "Day" Date Box');
  await pb('ensure the "2027-03-14" Text is visible');
});
`,
  });
  await runTests(dir, {});
  const lines = filesLeft(join(dir, 'playblocks-results'))
    .filter(([name]) => name.endsWith('log.jsonl'))
    .flatMap(([, text]) => text.trim().split('\n'))
    .map((l) => JSON.parse(l) as { msg?: string; level?: string; step?: string });
  const said = lines.filter((l) => /emptied the field/.test(l.msg ?? ''));
  assert.deepEqual(
    said.map((l) => l.msg),
    ['the page emptied the field once it held "2027-03-14"'],
    JSON.stringify(lines, null, 1),
  );
});
