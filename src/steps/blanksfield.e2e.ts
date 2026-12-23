// A field whose mask shows its blanks (`____ ____`) takes a text where its mask puts the caret, and a field
// that took none of the text given to it fails the step, on a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const field = (id: string, label: string, value = '', more = '') =>
  `<p><label>${label} <input id="${id}" value="${value}" ${more}></label></p>`;
/** Each mask as the usual scripts keep one: a press puts the caret at the first blank, and past it no key is taken. */
const PAGE = `<main>
  ${field('card', 'Card')}${field('phone', 'Phone')}${field('begun', 'Begun')}
  ${field('stars', 'Stars', '***')}${field('name', 'Name', 'foo_')}${field('full', 'Full', 'abc', 'maxlength="3"')}
  ${field('money', 'Money', '0.00')}${field('num', 'Amount', '', 'type="number"')}${field('tags', 'Tags')}
  <ul></ul></main>
<script>
  function mask(el, blanks, digits = '') {
    const show = () => { let i = 0; el.value = blanks.replace(/_/g, () => digits[i++] ?? '_'); };
    const next = () => (el.value.includes('_') ? el.value.indexOf('_') : el.value.length);
    const at = (n) => el.setSelectionRange(n, n);
    show();
    el.addEventListener('click', () => at(next()));
    el.addEventListener('beforeinput', (e) => {
      e.preventDefault();
      if (el.selectionStart !== el.selectionEnd || e.inputType.startsWith('delete')) { digits = ''; show(); at(next()); }
      if (el.selectionStart > next() || !el.value.includes('_')) return;
      digits += (e.data ?? '').replace(/\\D/g, '');
      show();
      at(next());
    });
  }
  mask(card, '____ ____ ____ ____');
  mask(phone, '+1 (___) ___-____');
  mask(begun, '____ ____', '12');
  money.addEventListener('input', () => {
    const cents = money.value.replace(/\\D/g, '').replace(/^0+/, '').padStart(3, '0');
    money.value = cents.slice(0, -2) + '.' + cents.slice(-2);
  });
  tags.addEventListener('input', () => {
    if (!tags.value.endsWith(',')) return;
    document.querySelector('ul').innerHTML += '<li>' + tags.value.slice(0, -1) + '</li>';
    tags.value = '';
  });
</script>`;

test('a text goes in where a mask has room for it, and one a field does not take fails', async (t) => {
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
        ? runSentence(page, line, { timeout: 500 })
        : runOnDriver(host, line, { timeout: 500 });
    const holds = async (id: string, line: string, want: string) =>
      assert.equal(await page.locator(`#${id}`).inputValue(), want, `${where}: ${line}`);
    await withScope('test', where, async () => {
      for (const [id, line, want] of [
        ['card', 'enter "4539148803436467" into the "Card" Textbox', '4539 1488 0343 6467'],
        ['phone', 'enter "5551234567" into the "Phone" Textbox', '+1 (555) 123-4567'],
        ['begun', 'paste "345678" into the "Begun" Textbox', '1234 5678'],
        ['card', 'set the "Card" Textbox to "1111"', '1111 ____ ____ ____'],
        // What a person wrote is gone on from its end, whatever signs it ends in.
        ['stars', 'enter "x" into the "Stars" Textbox', '***x'],
        ['name', 'enter "bar" into the "Name" Textbox', 'foo_bar'],
        // The field reads as it did, and holds the text by it.
        ['money', 'enter "0" into the "Money" Textbox', '0.00'],
        ['money', 'enter "5" into the "Money" Textbox', '0.05'],
        // Handed on as a tag, the text is gone from its field.
        ['tags', 'enter "red," into the "Tags" Textbox', ''],
      ] as const) {
        await run(line);
        await holds(id, line, want);
      }
      assert.equal(await page.locator('li').textContent(), 'red');
      for (const [line, why] of [
        [
          'enter "9" into the "Phone" Textbox',
          /took none of the text: it still holds "\+1 \(555\) 123-4567"/,
        ],
        ['paste "d" into the "Full" Textbox', /took none of the text: it still holds "abc"/],
        ['in the "Full" Textbox, enter "d"', /took none of the text: it still holds "abc"/],
        ['enter "abc" into the "Amount" Textbox', /took none of the text: it is still empty/],
      ] as const)
        await assert.rejects(run(line), why, `${where}: ${line}`);
    });
    await page.close();
  }
});
