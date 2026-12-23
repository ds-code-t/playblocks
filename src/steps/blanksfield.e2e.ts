// A field whose mask shows its blanks (`____ ____`) takes a text where its mask puts the caret, however late it
// does, after each key too, or never, and a field that took none of the text given to it fails the step, on a page and on a live
// session alike.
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
/**
 * Each mask as the usual scripts keep one: a letter goes in at the caret, and past the first blank none is taken.
 * A press puts the caret there at once, `late` (by a timer) or `never`; `above`, a script further up the page
 * hears it (its field is so narrow that the press itself lands there). One shows its blanks only when `pressed`.
 * The last two put the caret by a timer where the press found it, or over the whole of a full field. `each`
 * puts it by a timer after each key, and one has a mark of its own for its blanks.
 */
const PAGE = `<main>
  ${field('card', 'Card')}${field('phone', 'Phone')}${field('begun', 'Begun')}
  ${field('stars', 'Stars', '***')}${field('name', 'Name', 'foo_')}${field('full', 'Full', 'abc', 'maxlength="3"')}
  ${field('late', 'Late')}${field('half', 'Half')}${field('never', 'Never')}${field('code', 'Code')}
  ${field('above', 'Above', '', 'style="width: 66px"')}${field('order', 'Order')}${field('ids', 'Ids')}${field('each', 'Each')}${field('marks', 'Marks')}${field('word', 'Word', 'a__')}${field('words', 'Words', 'foo__bar')}
  ${field('money', 'Money', '0.00')}${field('num', 'Amount', '', 'type="number"')}${field('tags', 'Tags')}
  <ul></ul></main>
<script>
  const [full, emptied] = [[], []];
  function mask(el, blanks, digits = '', caret = 'now', mark = '_') {
    const slots = [...blanks].flatMap((c, i) => (c === '_' ? [i] : []));
    const show = () => { let i = 0; el.value = blanks.replace(/_/g, () => digits[i++] ?? mark); };
    const next = () => slots[digits.length] ?? blanks.length;
    const at = (n) => el.setSelectionRange(n, n);
    if (caret !== 'pressed' || digits) show();
    if (caret === 'now') el.addEventListener('click', () => at(next()));
    if (caret === 'late') el.addEventListener('click', () => setTimeout(() => at(next()), 10));
    const by = caret === 'above' ? document : el;
    if (caret === 'above' || caret === 'pressed') by.addEventListener('focusin', (e) => {
      if (e.target !== el) return;
      const [from, whole] = [next(), digits.length === slots.length];
      setTimeout(() => { show(); whole ? el.select() : at(from); }, 10);
    });
    el.addEventListener('beforeinput', (e) => {
      e.preventDefault();
      if (el.selectionStart !== el.selectionEnd || e.inputType.startsWith('delete')) { emptied.push(el.id); digits = ''; show(); at(next()); }
      const i = slots.filter((n) => n < el.selectionStart).length;
      const more = (e.data ?? '').replace(/\\D/g, '');
      if (i > digits.length || digits.length === slots.length || !more) return;
      digits = (digits.slice(0, i) + more + digits.slice(i)).slice(0, slots.length);
      show();
      const place = slots[i + more.length] ?? blanks.length;
      caret === 'each' ? setTimeout(() => at(place), 10) : at(place);
      if (digits.length === slots.length) full.push(el.value);
    });
  }
  mask(card, '____ ____ ____ ____');
  mask(phone, '+1 (___) ___-____');
  mask(begun, '____ ____', '12');
  mask(late, '+1 (___) ___-____', '', 'late');
  mask(half, '__/__/____', '2412', 'late');
  mask(never, '(___) ___-____', '', 'never');
  mask(code, '(____) ____-____-____', '', 'pressed');
  mask(above, '____ ____ ____ ____', '4539', 'above');
  mask(order, 'NR 2026-____/A', '', 'late');
  mask(ids, 'ID-_-_-_-_', '4', 'late');
  mask(each, '+1 (___) ___-____', '555', 'each');
  mask(marks, '____ ____', '4539', 'now', 'X');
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
        // The caret comes by a timer after the press, or by the arrow keys where no script puts it.
        ['late', 'enter "5551234567" into the "Late" Textbox', '+1 (555) 123-4567'],
        ['half', 'paste "1999" into the "Half" Textbox', '24/12/1999'],
        ['never', 'enter "555" into the "Never" Textbox', '(555) ___-____'],
        ['never', 'enter "1234567" into the "Never" Textbox', '(555) 123-4567'],
        ['code', 'enter "4539148803436467" into the "Code" Textbox', '(4539) 1488-0343-6467'],
        ['above', 'enter "148803436467" into the "Above" Textbox', '4539 1488 0343 6467'],
        ['code', 'set the "Code" Textbox to "9999888877776666"', '(9999) 8888-7777-6666'],
        // A letter behind the blanks, and blanks with a sign between them.
        ['order', 'enter "4711" into the "Order" Textbox', 'NR 2026-4711/A'],
        ['ids', 'enter "711" into the "Ids" Textbox', 'ID-4-7-1-1'],
        // Read back, a text that is not in as it was typed goes in once more, as a hand types.
        ['each', 'enter "1234567" into the "Each" Textbox', '+1 (555) 123-4567'],
        ['each', 'set the "Each" Textbox to "9998887777"', '+1 (999) 888-7777'],
        ['marks', 'enter "14" into the "Marks" Textbox', '4539 14XX'],
        // What a person wrote is gone on from its end, whatever signs it holds.
        ['word', 'enter "b" into the "Word" Textbox', 'a__b'],
        ['words', 'enter "!" into the "Words" Textbox', 'foo__bar!'],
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
      // At the first try: a text typed twice empties its field, and tells its script of another number.
      const { full, emptied } = (await page.evaluate('({ full, emptied })')) as Record<string, string[]>;
      assert.deepEqual(
        full!.filter((x) => x.startsWith('(')),
        ['(555) 123-4567', '(4539) 1488-0343-6467', '(9999) 8888-7777-6666'],
        where,
      );
      assert.deepEqual(emptied!.filter((id) => id !== 'each').sort(), ['card', 'code', 'marks'], where);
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
