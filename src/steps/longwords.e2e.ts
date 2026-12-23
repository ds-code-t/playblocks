// Long words are read to their end: a card that is one link and says its price last, a button's value, a picture's
// text, words a style draws, an option, a class or an address a type is found by. Each line gives the answer it gives
// where the words are short, on a page, on a live session and in a check of the past.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { currentScope, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** The page, with so many words in front of what each thing says last. */
const pageOf = (many: number): string => {
  const say = (last: string) => `${'one more word of it, '.repeat(many)}${last}`;
  const classes = Array.from({ length: many * 2 }, (_, i) => `utility-class-${i}`).join(' ');
  return `<!doctype html><style>.pre::before { content: "${say('S1')}" } .note::after { content: "${say('S2')}" } .upper { text-transform: uppercase }</style>
<div id="all"><a href="#" style="display: block"><b>Lamp</b> ${say('L1')}</a>
<button>${say('B1')}</button><button class="upper">${say('b2')}</button><button class="pre">Pay</button>
<input type="button" value="${say('V1')}"><input type="button" class="upper" value="${say('v2')}">
<div role="tab">${say('T1')}</div><div role="menuitem">${say('M1')}</div>
<img src="${GIF}" width="40" height="40" alt="${say('I1')}">
<div role="dialog" aria-label="${say('D1')}">Sure?</div><p class="note">Drawn</p>
<ul role="listbox" aria-label="Plans"><li role="option">${say('O1')}</li></ul>
<label for="size">Size</label><select id="size"><option>${say('O2')}</option><option>${say('O3')}</option></select>
<button class="${classes} primary">Go</button><a href="#${'q'.repeat(many * 40)}-done">Receipt</a></div>`;
};

/** What says each of the last words. */
const THINGS = [
  ['Link', 'L1'],
  ['Button', 'B1'],
  ['Button', 'B2'],
  ['Button', 'S1'],
  ['Button', 'V1'],
  ['Button', 'V2'],
  ['Tab', 'T1'],
  ['Menu Item', 'M1'],
  ['Image', 'I1'],
  ['Dialog', 'D1'],
  ['Text', 'S2'],
  ['Option', 'O1'],
] as const;

for (const how of ['page', 'session'] as const)
  test(`words, classes and addresses are read to their end, however long (${how})`, async (t) => {
    registerCategory('Main Action', { roles: [], css: '.primary' });
    registerCategory('Receipt Link', { roles: [], css: 'a[href$="done"]', value: 'attribute:href' });
    t.after(() => ['Main Action', 'Receipt Link'].forEach(unregisterCategory));
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(() => browser.close());
    const wrong: string[] = [];
    for (const many of [1, 60]) {
      const page = await browser.newPage();
      await page.setContent(pageOf(many));
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      await withScope('test', 'long words', async () => {
        const run = (line: string) =>
          how === 'page' ? runSentence(page, line, { timeout: 0 }) : runOnDriver(host, line, { timeout: 0 });
        const must = async (line: string, want = true) => {
          const said = await run(line).then(
            () => '',
            (e: Error) => e.message.slice(0, 300),
          );
          if (!said !== want) wrong.push(`${many}: ${line} ${want ? `fails: ${said}` : 'holds'}`);
        };
        for (const [type, last] of THINGS) {
          await must(`ensure the ${type} containing "${last}" is visible`);
          await must(`ensure no ${type} containing "${last}" exists`, false);
        }
        await must(`ensure the 1st Link's label ends with "L1"`);
        await must(`ensure the 1st Button's name ends with "B1"`);
        await must('ensure the Main Action is visible');
        await must('ensure no Main Action exists', false);
        await must('ensure the Receipt Link value ends with "done"');
        // An option is chosen, read and saved by all it says.
        for (const last of ['O2', 'O3'])
          currentScope().set(last, `${'one more word of it, '.repeat(many)}${last}`);
        await must('ensure the "Size" Dropdown is "{{O2}}"');
        await must('select "{{O3}}" from the "Size" Dropdown');
        await must('ensure the "Size" Dropdown contains "O3"');
        await must('save the "Size" Dropdown as "size", then ensure "{{size}}" is "{{O3}}"');
        // As the page stood, too, which a live session does not keep.
        if (how === 'session') return;
        await page.evaluate("document.getElementById('all').remove()");
        // The past has a button's value in the letters it is written in, however short it is.
        for (const [type, last] of THINGS.filter(([, x]) => x !== 'V2')) {
          await must(`ensure the ${type} containing "${last}" was visible in the last 60 seconds`);
          await must(`ensure the ${type} containing "${last}" was not visible in the last 60 seconds`, false);
        }
        await must('ensure the Main Action was visible in the last 60 seconds');
      });
      await page.close();
    }
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });
