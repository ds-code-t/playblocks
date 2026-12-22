// A date, a month, a week and a time typed into the fields a browser draws in parts: whole, in the
// order the browser's language gives the parts, by ref as an agent acts and by locator as a step does.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from './index.ts';

const PAGE = `<label>Day <input id="date" type="date"></label>
  <label>Last day <input id="last" type="date" max="2030-12-31" value="2020-02-29"></label>
  <label>Moment <input id="moment" type="datetime-local" value="2020-02-29T13:14"></label>
  <label>Night <input id="night" type="datetime-local"></label>
  <label>Clock <input id="clock" type="time"></label>
  <label>Exact <input id="exact" type="time" step="1"></label>
  <label>Month <input id="month" type="month"></label>
  <label>Week <input id="week" type="week"></label>
  <label>Fixed <input id="fixed" type="date" readonly></label>`;

const VALUES = {
  date: '2026-12-24',
  last: '2029-01-02',
  moment: '2026-07-08T00:30',
  night: '2026-12-24T21:05',
  clock: '12:05',
  exact: '09:05:07',
  month: '2026-12',
  week: '2026-W52',
};

// The first three write the day, the month and the year in three orders; the last reads right to left.
for (const lang of ['en', 'de', 'ja', 'he'])
  test(`every kind of field takes its value whole, in a browser in "${lang}"`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
      args: [`--lang=${lang}`],
      env: { ...(process.env as Record<string, string>), LANGUAGE: lang },
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.setContent(PAGE);
    const driver = new BrowserDriver(page);
    const file = await driver.snapshot();
    const refs = Object.fromEntries(
      [...file.html.matchAll(/<input[^>]*>/g)].map(([tag]) => [
        /\sid="([^"]*)"/.exec(tag)?.[1],
        /data-pb-id="([^"]*)"/.exec(tag)?.[1] ?? '',
      ]),
    );
    for (const [id, value] of Object.entries(VALUES)) {
      await driver.act(refs[id], { text: value, how: 'type' });
      assert.equal(await page.locator(`#${id}`).inputValue(), value, id);
    }
    // Typed over, from the part the keys are left in; then emptied.
    await driver.act(refs.week, { text: '2027-W03', how: 'replace' });
    assert.equal(await page.locator('#week').inputValue(), '2027-W03');
    await driver.act(refs.week, { text: '', how: 'replace' });
    assert.equal(await page.locator('#week').inputValue(), '');
    await assert.rejects(
      driver.act(refs.date, { text: 'soon', how: 'type' }),
      /not written as a date field holds it \(2026-12-24\)/,
    );
    await assert.rejects(
      driver.act(refs.clock, { text: '10:11:12', how: 'type' }),
      /has a second, and the field shows none/,
    );
    await assert.rejects(driver.act(refs.fixed, { text: '2026-12-24', how: 'type' }), /read-only/);
  });
