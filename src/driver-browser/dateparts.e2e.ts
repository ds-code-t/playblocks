// A date, a month, a week and a time typed into the fields a browser draws in parts: whole, in the
// order the browser's language gives the parts, by ref as an agent acts and by locator as a step does;
// and what holds on a page that writes such a field itself.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { filesLeft, tempDir } from '../../scripts/testkit.ts';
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

test('what a page writes into a field while its value is typed is not taken for the value', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  /** Type into a field the page handles as `js` says; `held` is what it holds a while after. */
  const on = async (js: string, value = '2025-06-07', type = 'date') => {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.setContent(`<label>Day <input id="day" type="${type}" value="${value}"></label>
      <script>const taken = []; ${js}</script>`);
    const driver = new BrowserDriver(page);
    const ref = /<input[^>]*data-pb-id="([^"]*)"/.exec((await driver.snapshot()).html)?.[1] ?? '';
    const heard: string[] = [];
    return {
      page,
      heard,
      type: (text: string) =>
        driver.act(ref, { text, how: 'replace', noted: (said) => void heard.push(said) }),
      held: async () => {
        const at = await page.locator('#day').inputValue();
        await page.waitForTimeout(400);
        assert.equal(
          await page.locator('#day').inputValue(),
          at,
          'the step is over once the field holds still',
        );
        return at;
      },
    };
  };

  // Written back as it was after each key, so late that the next keys are typed by then.
  for (const late of [5, 30, 120]) {
    const slow = await on(`day.oninput = () => {
      const [was, t] = [day.value, performance.now()];
      while (performance.now() - t < 12);
      setTimeout(() => { day.value = was; }, ${late});
    };`);
    for (const day of ['2026-11-30', '2027-10-02', '']) {
      await slow.type(day);
      assert.equal(await slow.held(), day, `written back after ${late} ms`);
    }
    assert.deepEqual(slow.heard, [], 'one that a step empties is not emptied by the page');
  }

  // A last part that ends in 0: typed alone into a part the page has just written, the 0 empties it,
  // and the page writes the empty field back.
  const store = (late: number) => `day.oninput = () => {
    const was = day.value; setTimeout(() => { day.value = was; }, ${late});
  };`;
  for (const [type, had, value] of [
    ['date', '2025-06-07', '2030-03-14'],
    ['month', '2025-06', '2030-10'],
    ['week', '2025-W06', '2020-W20'],
  ] as const)
    for (const late of [1, 8, 45, 190])
      for (const from of ['', had]) {
        const back = await on(store(late), from, type);
        await back.type(value);
        assert.equal(await back.held(), value, `over "${from}", written back after ${late} ms`);
        await back.page.close();
      }

  // One that goes on to the next field once the date is whole: every digit is in by then.
  const next = await on(`const next = document.body.appendChild(document.createElement('input'));
    day.oninput = () => { if (day.value > '1900') setTimeout(() => next.focus(), 80); };`);
  await next.type('2030-03-14');
  assert.equal(await next.held(), '2030-03-14');
  assert.equal(await next.page.evaluate('next.value'), '');

  // The year typed over makes the 29th of February no day, so the page empties the field: that it was
  // whole before the last keys is not that the page took it.
  const leap = await on(store(3));
  await assert.rejects(leap.type('2000-02-29'), /did not take "2000-02-29": its month is empty/);

  // One that writes over the year before its last 0, which then empties it, and empties the rest.
  const wiped = await on(`let once = true; day.oninput = () => {
    if (day.value.startsWith('0200-') && once) setTimeout(() => { once = false; day.value = '2011-11-11'; }, 5);
    if (!day.value) setTimeout(() => { day.value = ''; }, 5);
  };`);
  await wiped.type('2000-06-05');
  assert.equal(await wiped.held(), '2000-06-05', 'empty is not what was typed');

  // One that lets nothing in: its own value comes back once all is typed, or emptied.
  const shut = await on(`let end; day.oninput = () => {
    clearTimeout(end);
    end = setTimeout(() => { day.value = '2025-06-07'; }, 120);
  };`);
  await assert.rejects(shut.type('2027-03-14'), /did not take "2027-03-14": its month is 6/);
  await assert.rejects(shut.type(''), /was not emptied: its month is 6/);

  // One that never holds still.
  const restless = await on(`let n = 0; day.oninput = () => {
    day.oninput = null;
    setInterval(() => { day.value = '2025-06-0' + (1 + (n++ % 9)); }, 50);
  };`);
  await assert.rejects(restless.type('2027-03-14'), /does not hold still/);

  // One that takes the value and empties the field, at once or a moment later: typed once, and left alone.
  for (const js of [
    `if (day.value > '2000') { taken.push(day.value); day.value = ''; }`,
    `clearTimeout(day.end); day.end = setTimeout(() => { taken.push(day.value); day.value = ''; }, 60);`,
  ]) {
    const list = await on(`day.oninput = () => { ${js} };`, '');
    await list.type('2027-03-14');
    assert.equal(await list.held(), '');
    assert.deepEqual(await list.page.evaluate('taken'), ['2027-03-14'], js);
    assert.deepEqual(list.heard, ['the page emptied the field once it held "2027-03-14"'], js);
  }

  // One that goes on, or takes the field away, once it has the value.
  for (const js of [`location.reload()`, `day.remove()`]) {
    const gone = await on(`day.oninput = () => { if (day.value > '2000') ${js}; };`, '');
    await gone.type('2027-03-14');
    assert.equal(await gone.page.locator('#day').count(), 0, js);
    assert.deepEqual(gone.heard, ['the page took the field away as "2027-03-14" was typed into it'], js);
  }
});

test('a masked date is told in no call of Playwright', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  // Taken and emptied, so that the field is asked what the last key left in it too.
  await page.setContent(`<label>Born <input id="day" type="date"></label>
    <script>day.oninput = () => { if (day.value > '1900') day.value = ''; };</script>`);
  const driver = new BrowserDriver(page);
  const ref = /<input[^>]*data-pb-id="([^"]*)"/.exec((await driver.snapshot()).html)?.[1] ?? '';
  const dir = tempDir(t, 'pb-dateparts-');
  await context.tracing.start();
  await driver.act(ref, { text: '1987-03-10', how: 'replace', untold: true });
  await context.tracing.stop({ path: join(dir, 'trace.zip') });
  const told = filesLeft(dir)
    .map(([, text]) => text)
    .join('\n');
  assert.match(told, /isEditable/, 'the trace tells the calls');
  assert.doesNotMatch(told, /1987/);
});
