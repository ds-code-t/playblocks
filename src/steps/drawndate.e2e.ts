// A date and a time a page draws in parts, as Material UI and React Aria draw them: a group of parts
// that each take the keys, hand them on once they are full, and tell their number. Worked as one field,
// in a test and on a live session.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<!doctype html><style>[role=group] { display: inline-flex; border: 1px solid; padding: 4px }</style>
<h1>Trip</h1><div id="fields"></div><p id="said"></p><script>
const PARTS = { month: [1, 12, 'MM'], day: [1, 31, 'DD'], year: [0, 9999, 'YYYY'], yy: [0, 99, 'YY'], hour: [1, 12, 'hh'], minute: [0, 59, 'mm'], half: [0, 1, 'aa'] };
const told = {};
function field(label, kinds, { off, keeps } = {}) {
  const group = document.createElement('div');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', 'l-' + label);
  const drawn = kinds.map((kind, i) => {
    const [min, max, empty] = PARTS[kind];
    const part = document.createElement('span');
    const say = (n) => {
      if (n === undefined) part.removeAttribute('aria-valuenow');
      else part.setAttribute('aria-valuenow', n);
      part.textContent = n === undefined ? empty : kind === 'half' ? ['AM', 'PM'][n] : String(n).padStart(2, '0');
      told[label] = drawn?.map((p) => p.getAttribute('aria-valuenow') ?? '-').join(' ');
      said.textContent = JSON.stringify(told);
    };
    for (const [k, v] of Object.entries({ role: 'spinbutton', 'aria-label': kind, 'aria-valuemin': min, 'aria-valuemax': max, contenteditable: !off, tabindex: 0, ...(off ? { 'aria-disabled': true } : {}) }))
      part.setAttribute(k, v);
    part.textContent = empty;
    let typed = '';
    part.onfocus = () => { typed = ''; };
    part.onkeydown = (e) => {
      const now = part.getAttribute('aria-valuenow');
      if (e.key === 'Tab') return;
      e.preventDefault();
      if (off) return;
      if (e.key === 'ArrowUp') say(now === null ? min : now >= max ? min : +now + 1);
      // One digit at a time, as React Aria takes them away.
      if (e.key === 'Backspace') say(now === null || now.length < 2 ? undefined : +now.slice(0, -1));
      if (!/^\\d$/.test(e.key) || kind === 'half') return;
      typed = +(typed + e.key) > max ? e.key : typed + e.key;
      if (+typed >= min) say(keeps === kind ? 1 : +typed);
      if (typed.length === String(max).length || typed * 10 > max) drawn[i + 1]?.focus();
    };
    return part;
  });
  drawn.forEach((p, i) => group.append(...(i ? ['/'] : []), p));
  const name = Object.assign(document.createElement('span'), { id: 'l-' + label, textContent: label });
  const row = document.createElement('div');
  row.append(name, ' ', group);
  fields.append(row);
}
field('Start', ['month', 'day', 'year']);
field('Geburt', ['day', 'month', 'year']);
field('Card', ['month', 'yy']);
field('Alarm', ['hour', 'minute', 'half']);
field('Meeting', ['month', 'day', 'year', 'hour', 'minute', 'half']);
field('Locked', ['month', 'day', 'year'], { off: true });
field('Fixed', ['month', 'day', 'year'], { keeps: 'day' });
field('Stay', ['month', 'day', 'year', 'month', 'day', 'year']);
</script>`;

for (const how of ['page', 'session'] as const)
  test(`a date a page draws in parts is typed and read as one field (${how})`, async (t) => {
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
    const told = async (label: string) =>
      (JSON.parse((await page.locator('#said').textContent()) || '{}') as Record<string, string>)[label];
    for (const [line, label, held] of [
      ['enter "2027-03-14" into the "Start" Date Box', 'Start', '3 14 2027'],
      // Over what it held, with a zero at the end of a part.
      ['set the "Start" Date Box to "2028-10-20"', 'Start', '10 20 2028'],
      ['enter "2027-03-14" into the "Geburt" Date Box', 'Geburt', '14 3 2027'],
      ['enter "2027-12" into the "Card" Date Box', 'Card', '12 27'],
      ['enter "0:07" into the "Alarm" Textbox', 'Alarm', '12 7 0'],
      ['enter "9:30 PM" into the "Alarm" Textbox', 'Alarm', '9 30 1'],
      ['enter "2027-03-14 21:05" into the "Meeting" Date Box', 'Meeting', '3 14 2027 9 5 1'],
      ['clear the "Meeting" Date Box', 'Meeting', '- - - - - -'],
      ['enter "7" into the "day" Textbox in the "Meeting" Date Box', 'Meeting', '- 7 - - - -'],
    ] as const) {
      await run(line);
      assert.equal(await told(label), held, line);
    }
    await run('ensure the "Start" Date Box is "2028-10-20"');
    await run('ensure the "Alarm" Textbox is "21:30"');
    await run('ensure the "Start" Date Box date is after "2028-10-19"');
    // Empty while a part of it is.
    await run('ensure the "Meeting" Date Box is empty');
    await run('ensure the "Locked" Date Box is disabled');
    await assert.rejects(run('enter "2027-03-14" into the "Locked" Date Box'), /disabled|read-only/);
    await assert.rejects(
      run('enter "2027-03-14" into the "Fixed" Date Box'),
      /the field did not take "2027-03-14": its day is 1/,
    );
    // Two dates in one group are no one date: each part is a field of its own there.
    await assert.rejects(run('enter "2027-03-14" into the "Stay" Date Box'), /the field holds no one date/);
    await run('enter "2026-01-02" into the "Start" Date Box', 'full');
    assert.equal(await told('Start'), '1 2 2026');
  });
