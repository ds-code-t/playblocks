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
const told = {}, taken = [];
function field(label, kinds, { off, keeps, late, takes, slips, anew } = {}, at) {
  const group = document.createElement('div');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', 'l-' + label);
  // One that keeps the date as one value, none while a part is missing, and writes it back \`late\` ms after each key.
  let whole = false;
  const store = () => {
    const held = drawn.map((p) => p.getAttribute('aria-valuenow'));
    const [was, now] = [whole, held.every(Boolean)];
    whole = now;
    if (was || now) setTimeout(() => drawn.forEach((p, i) => p.write(now ? held[i] : null)), late);
  };
  // One that puts a whole date on a list and empties itself, in one go or \`takes\` ms later.
  const list = () => {
    const held = drawn.map((p) => p.getAttribute('aria-valuenow'));
    if (!held.every(Boolean) || held[2] < 1000) return;
    taken.push(held.join(' '));
    const empty = () => drawn.forEach((p) => p.write(null));
    if (takes) setTimeout(empty, takes);
    else empty();
  };
  const drawn = kinds.map((kind, i) => {
    const [least, max, empty] = PARTS[kind];
    const min = late ? 1 : least;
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
    part.write = (n) => {
      if (part.getAttribute('aria-valuenow') === n) return;
      typed = '';
      // Written back between two digits, the first try is lost already: one more slip would lose the second.
      slips = false;
      say(n ?? undefined);
    };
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
      // One drawn anew at a moment of its filling: the field is another before its number is written.
      if (anew && kind === anew.kind && typed.length === anew.at) {
        const held = drawn.map((p, k) => (k === i ? typed : p.getAttribute('aria-valuenow')));
        if (held.every(Boolean)) taken.push(held.join(' '));
        return field(label, kinds, { anew }, row);
      }
      if (+typed >= min) say(keeps === kind ? 1 : +typed);
      else if (late) say();
      if (late) store();
      // The part forgets once what was typed into it, so that the next digit is its first.
      if (slips && typed === '203') {
        slips = false;
        typed = '';
      }
      if (takes !== undefined) list();
      if (typed.length === String(max).length || typed * 10 > max) drawn[i + 1]?.focus();
    };
    return part;
  });
  drawn.forEach((p, i) => group.append(...(i ? ['/'] : []), p));
  const name = Object.assign(document.createElement('span'), { id: 'l-' + label, textContent: label });
  const row = document.createElement('div');
  row.append(name, ' ', group);
  if (at) at.replaceWith(row);
  else fields.append(row);
}
field('Start', ['month', 'day', 'year']);
field('Geburt', ['day', 'month', 'year']);
field('Card', ['month', 'yy']);
field('Alarm', ['hour', 'minute', 'half']);
field('Meeting', ['month', 'day', 'year', 'hour', 'minute', 'half']);
for (const late of [1, 3, 8, 45, 190]) field('Back ' + late, ['month', 'day', 'year'], { late });
field('Slips', ['month', 'day', 'year'], { late: 5, slips: true });
for (const takes of [0, 60]) field('List ' + takes, ['month', 'day', 'year'], { takes });
field('Anew', ['month', 'day', 'year'], { anew: { kind: 'year', at: 4 } });
field('Early', ['month', 'day', 'year'], { anew: { kind: 'day', at: 2 } });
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
        : runOnDriver(host, line, { timeout: 1500, mode, noted: (said) => void noted.push(said) });
    const noted: string[] = [];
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
    // Written back a moment after each key: a 0 typed alone empties its part, and the page then the rest.
    for (const late of [1, 3, 8, 45, 190])
      for (const [date, held] of [
        ['2030-10-20', '10 20 2030'],
        ['2000-03-10', '3 10 2000'],
      ]) {
        await run(`enter "${date}" into the "Back ${late}" Date Box`);
        await page.waitForTimeout(300);
        assert.equal(await told(`Back ${late}`), held, `${date}, written back after ${late} ms`);
      }
    // Emptied by the page while the year was not whole: that is no taking, so it is typed again.
    await run('enter "2030-10-20" into the "Slips" Date Box');
    assert.equal(await told('Slips'), '10 20 2030');
    // Taken, and typed once.
    for (const takes of [0, 60]) {
      await run(`enter "2027-03-14" into the "List ${takes}" Date Box`);
      assert.equal(await told(`List ${takes}`), '- - -');
      assert.deepEqual(await page.evaluate('taken.splice(0)'), ['3 14 2027'], `emptied after ${takes} ms`);
      const emptied = 'the page emptied the field once it held "2027-03-14"';
      if (how === 'session') assert.deepEqual(noted.splice(0), [emptied], `emptied after ${takes} ms`);
    }
    // Drawn anew for the next date as its last key is typed: it has the date, and it is typed once.
    await run('enter "2030-10-10" into the "Anew" Date Box');
    assert.deepEqual(await page.evaluate('taken.splice(0)'), ['10 10 2030']);
    await run('ensure the "Anew" Date Box is empty');
    if (how === 'session')
      assert.match(noted.splice(0).join(), /the page took the field away as "2030-10-10" was typed into it/);
    // Drawn anew before that, nobody can type the rest of it, and the failure says why.
    await assert.rejects(
      run('enter "2030-10-12" into the "Early" Date Box'),
      /the page took the field away before its year was typed/,
    );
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
