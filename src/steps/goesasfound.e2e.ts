// A thing that goes at the very moment a line has found it and takes hold of it for the phrase after. A check
// that it is not there, or not shown, holds at once: that it went is the answer. One that it is there looks
// again. What a look has seen was there for that look: the line goes on, and `it` is gone. One the page draws
// anew right then is the same thing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags } from '../records/index.ts';
import { runSentence } from './run.ts';

/** What stands on the page, in the tab's own or in a frame, and what a press on it leaves. */
const WHERE = {
  'on the page': `<div id="at"></div><script>
    const words = (t) => { at.innerHTML = '<b onclick="document.title = \\'pressed\\'">' + t + '</b>'; };
    const goes = () => { at.innerHTML = ''; };
  </script>`,
  'in a frame': `<div id="at"></div><script>
    const words = (t) => {
      const f = at.firstChild ?? at.appendChild(document.createElement('iframe'));
      f.contentDocument.body.innerHTML = '<b onclick="top.document.title = \\'pressed\\'">' + t + '</b>';
    };
    const goes = () => { at.innerHTML = ''; };
  </script>`,
};

const SEEN = 'ensure the "Saving" Text is visible and is not hidden';
/** A line, what becomes of the thing once it is found, and how the line ends: `true` where it holds. */
const LINES: [line: string, then: 'goes' | 'drawn anew', ends: true | RegExp][] = [
  ['ensure no "Saving" Text exists', 'goes', true],
  ['ensure the "Saving" Text does not exist', 'goes', true],
  ['ensure the "Saving" Text is not visible', 'goes', true],
  ['ensure the "Saving" Text is hidden', 'goes', true],
  ['ensure the "Saving" Text is visible', 'goes', /is not visible/],
  ['ensure the "Saving" Text exists', 'goes', /nothing matches it/],
  [SEEN, 'goes', true],
  [`${SEEN}, then ensure it does not exist`, 'goes', true],
  [`${SEEN}, then click it`, 'goes', /it was removed/],
  ['wait for the "Saving" Text or the "Saved" Text', 'goes', true],
  ['wait for the "Saving" Text or the "Saved" Text, then ensure it does not exist', 'goes', true],
  ['ensure the "Saving" Text is visible, then click it', 'drawn anew', true],
  [`${SEEN}, then click it`, 'drawn anew', true],
  ['ensure no "Saving" Text exists', 'drawn anew', /holds for 1 of 1|it shows "Saving"/],
];

for (const [where, html] of Object.entries(WHERE))
  test(`a thing that goes as it is taken hold of, ${where}`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    const { ask } = BrowserDriver.prototype;
    t.after(async () => {
      BrowserDriver.prototype.ask = ask;
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    // Right as the first element is taken hold of, which is the first thing asked of one.
    let becomes: string | undefined;
    BrowserDriver.prototype.ask = async function (...of) {
      const now = becomes;
      becomes = undefined;
      if (now) await page.evaluate(now);
      return ask.apply(this, of);
    };
    const wrong: string[] = [];
    // The first line loads what every line uses.
    await page.setContent(html);
    await withScope('test', 'goes', () => runSentence(page, LINES[0]![0], {}));
    for (const [line, then, ends] of LINES) {
      await page.goto('about:blank');
      await page.setContent(html);
      await page.evaluate("words('Saving')");
      becomes = then === 'goes' ? 'goes()' : "words('Saving')";
      const at = Date.now();
      const got = await withScope('test', 'goes', () => runSentence(page, line, { timeout: 1500 })).then(
        () => 'it held',
        (e: Error) => e.message,
      );
      const said = `${line} (${then})`;
      if (becomes) wrong.push(`${said}: nothing was taken hold of`);
      becomes = undefined;
      if (ends === true ? got !== 'it held' : !ends.test(got)) wrong.push(`${said}: ${got}`);
      if (ends === true && Date.now() - at > 1200) wrong.push(`${said}: held after ${Date.now() - at} ms`);
      if (then !== 'goes' && ends === true && (await page.title()) !== 'pressed')
        wrong.push(`${said}: not pressed`);
    }
    assert.deepEqual(wrong, []);
  });
