// A name an outline cut short (`…`) is told in full by whatever is asked of it, a check that it is gone
// among them, which would hold with the thing on the page; and a thing with no name in a row is told by
// the row, so one in a row that is not there is nowhere. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { outline } from '../snapshot/index.ts';
import { pageFrame } from './capture.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const WORDS =
  'the snow keeps falling, and roads are shut from the coast to the hills while crews wait for the wind to drop ';
const LONG = `Trains stand still for a third day as ${WORDS}`.trim();
const LONGER = `Ferries stay in port as ${WORDS.repeat(4)}`.trim();
const LONGEST = `Buses run to the airport alone as ${WORDS.repeat(6)}`.trim();
/** An outline says a paragraph's own words, and leaves out those of a link among them. */
const LINKED = `In the north <a href="#">the mayor</a> said that ${WORDS}`.trim();
const PAGE = `<main>
  ${[LONG, LONGER, LONGEST].map((t) => `<p><a href="#" onclick="document.title += this.textContent.slice(0, 2)">${t}</a></p>`).join('')}
  <p><button>Loading…</button> <button>Loading all of it</button></p>
  <p>${LINKED}</p>
  <label>Note <input value="${WORDS.trim()}"></label>
  <table><tr><th>Story</th><th>Go</th></tr><tr><td>Told: ${LONG}</td><td><button onclick="document.title += 'P'">Pick</button></td></tr></table>
  ${['Ada', 'Di'].map((n) => `<div style="display:flex"><div style="width:90px">${n}</div><button onclick="document.title += '${n}'">Pick</button></div>`).join('')}
</main>`;

test('a name cut short is told in full, and a row that is not there holds nothing', async (t) => {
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
        ? runSentence(page, line, { timeout: 400 })
        : runOnDriver(host, line, { timeout: 400 });
    /** What a refusal says the name is. */
    const why = async (line: string): Promise<string> =>
      run(line).then(
        () => assert.fail(`${where}: "${line}" passes`),
        (e: Error & { possibleCause?: string }) => `${e.possibleCause}`,
      );
    await withScope('test', where, async () => {
      // As an outline of the page writes it.
      const cut = /link "(Trains[^"]*…)"/.exec(outline((await pageFrame(page)).snap))?.[1];
      assert.equal(cut, `${LONG.slice(0, 80)}…`);
      const whole = `the name is cut short: the page has "${LONG}"`;
      for (const line of [
        `click the "${cut}" Link`,
        `ensure the "${cut}" Link is visible`,
        `ensure the "${cut}" Link exists`,
        `ensure the "${cut}" Link contains "snow"`,
        `wait for the "${cut}" Link`,
        `for every "${cut}" Link, click it`,
        `ensure the "${cut}" Link does not exist`,
        `ensure the "${cut}" Link is not visible`,
        `ensure no "${cut}" Link is visible`,
        `if the "${cut}" Link is visible, click the 1st "Pick" Button`,
        // Without its mark, a check that it is there says so too.
        `ensure the "${LONG.slice(0, 80)}" Link is visible`,
      ])
        assert.equal(await why(line), whole, `${where}: ${line}`);
      assert.match(
        await why(`click the 1st Button in the Row containing "Told: ${LONG.slice(0, 74)}…"`),
        /^the name is cut short: the page has "Told: Trains/,
      );

      // The words right on a paragraph, without those of the link in it.
      const parted = /text "(In the north said[^"]*…)"/.exec(outline((await pageFrame(page)).snap))?.[1];
      const all = `the name is cut short: the page has "${LINKED.replace(/<[^>]+>/g, '')}"`;
      for (const line of [
        `ensure the "${parted}" Text does not exist`,
        `ensure no "${parted}" Text is visible`,
        `ensure no Text contains "${parted}"`,
      ])
        assert.equal(await why(line), all, `${where}: ${line}`);
      // A text that a claim is held against: nothing says the cut one, whatever is there.
      for (const line of [
        `ensure no Text contains "${cut}"`,
        `ensure no Text containing "${cut}" exists`,
        `ensure no Link is "${cut}"`,
        `ensure the 1st Link is not "${cut}"`,
        `ensure the 1st Link does not contain "${cut}"`,
        `ensure the 1st Link contains "${cut}"`,
        `if the 1st Link is not "${cut}", click the 1st "Pick" Button`,
      ])
        assert.equal(await why(line), whole, `${where}: ${line}`);
      // What a field holds is cut there too.
      const held = /="(the snow[^"]*…)"/.exec(outline((await pageFrame(page)).snap))?.[1];
      for (const line of [
        `ensure the "Note" Textbox is not "${held}"`,
        `ensure the "Note" Textbox does not contain "${held}"`,
      ])
        assert.equal(await why(line), `the name is cut short: the page has "${WORDS.trim()}"`, line);
      await run('ensure no Text contains "Trains run on time again…"');
      await run('ensure no Button is "Loading al…"');

      // The whole one is one a step takes, up to 500 letters of it; a longer one is found by how it begins.
      const full = /the page has "(Ferries.*)"$/.exec(
        await why(`click the "${LONGER.slice(0, 80)}…" Link`),
      )?.[1];
      assert.equal(full, LONGER);
      await run(`click the "${full}" Link`);
      const starts = /`(whose name starts with "Buses[^"]*")`/.exec(
        await why(`ensure no "${LONGEST.slice(0, 80)}…" Link exists`),
      )?.[1];
      await run(`click the Link ${starts}`);
      assert.equal(await page.title(), 'FeBu');
      // A Cell under a heading is called by that, so its own words are said the way that finds it.
      const cell = /(the Cell containing "[^"]*")/.exec(
        await why(`ensure the "${`Told: ${LONG}`.slice(0, 80)}…" Cell does not exist`),
      )?.[1];
      await run(`ensure ${cell} is visible`);
      assert.match(
        await why(`click the "Told: ${LONG}" Cell`),
        /^a Cell under a heading is called by that heading: .*`the Cell containing "Told: /,
      );
      // A page's own dots are a part of a name.
      await run('ensure the "Loading…" Button is visible');
      await run('ensure no "Loading al…" Button is visible');

      // Rows with markup and without, and none of that name.
      await page.evaluate(() => (document.title = ''));
      await run('click the Button in the Row containing "Told"');
      await run('click the Button in the "Di" Row');
      for (const line of [
        'click the Button in the Row containing "Zed"',
        'click the 1st Button in the "Zed" Row',
      ])
        assert.match(await why(line), /./, line);
      await assert.rejects(run('ensure the 1st Button in the "Zed" Row is visible'), /is not visible/);
      await run('ensure no Button in the Row containing "Zed" is visible');
      assert.equal(await page.title(), 'PDi');
    });
    await page.close();
  }
});
