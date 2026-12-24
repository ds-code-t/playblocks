// Fields that write a text their own way: an emoji for its name, dots for the letters, a unit behind the number, a
// number of their own where they are emptied. What a person wrote stays, a text is in as by hand, and `set` and
// `clear` say so where it is not. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const field = (id: string, more = '') => `<p><label>${id} <input id="${id}" ${more}></label></p>`;
const area = (id: string, text: string, more = '') =>
  `<p><label>${id} <textarea id="${id}" ${more}>${text}</textarea></label></p>`;
/**
 * `chat` and `gap` write `:smile:` as its emoji, `back` from right to left, and `lost` loses the first letter once.
 * `drops` takes an `x` out, `names` a digit. `blanks` is a mask written from right to left. `dots`, `stars`, `code` and
 * `wiped` keep the real letters and show dots: `stars` its last ones, of digits alone; `code` and `wiped` lose the
 * third letter once, and `wiped` goes empty as one is taken out. `weight` takes nothing behind its unit, `share` brings
 * it in front of that, and `mass` loses the first letter once, where another `k` is a thousand. `phone` leaves a country
 * out, `count` has no zero in front. `picks` and `picked` choose what they hold once they have the focus, which the page
 * hears at its root. `things` puts a 1 where it is empty, `fixed` never changes, `begins` has its `+1 (` there. `last`
 * keeps the last letter typed, `tags` hands on at a `/`, in small letters. `behind` has its caret put behind its blanks
 * by the click, `goes` is empty a while after, `tick` shows a text a moment after its key, and `sorts` puts its letters
 * in order. `left` goes on in `right`. `note` shows words of its own while it is empty, and `editor` learns where the
 * caret is from the page, and puts a paste there itself.
 */
const PAGE = `<main>
  ${area('chat', 'Hi there ')}${area('gap', 'é👨‍👩‍👧 ')}${area('back', 'Hi ', 'dir="rtl"')}${area('lost', 'Hi ', 'dir="rtl"')}${area('drops', 'one two ')}
  ${field('names', 'value="Invoice__c"')}${field('blanks', 'dir="rtl"')}${field('dots')}${field('stars')}${field('code')}${field('wiped')}
  ${field('weight', 'value=" kg"')}${field('share', 'value="1 pt"')}${field('mass', 'value="12 kg"')}${field('phone', 'value="(555) 123-4567"')}${field('count', 'value="5"')}
  ${field('picks', 'value="Ada"')}${field('picked', 'value="Ada"')}
  ${field('things', 'value="3"')}${field('fixed', 'value="12 Oak"')}${field('begins', 'value="+1 ("')}
  ${field('last', 'value="3"')}${field('tags')}${field('behind')}${field('goes', 'value="old"')}${field('tick')}${field('sorts')}${field('short', 'maxlength="3"')}${field('left')}${field('right', 'maxlength="1"')}
  <div id="note" role="textbox" aria-label="note" contenteditable>Ada</div>
  <div id="editor" role="textbox" aria-label="editor" contenteditable><p>one</p><p>two</p><p>three</p></div></main>
<script>
  const heard = {};
  const hears = (el, told) => { heard[el.id] = []; el.addEventListener('input', () => told((x) => heard[el.id].push(x))); };
  for (const el of [chat, gap, back]) hears(el, () => { if (el.value.includes(':smile:')) el.value = el.value.replace(':smile:', '😄'); });
  let first = true;
  hears(lost, () => { if (first) lost.value = 'Hi '; first = false; });
  hears(drops, () => { drops.value = drops.value.replace('x', ''); });
  hears(names, () => { names.value = names.value.replace(/\\d/g, ''); });

  let digits = '';
  const drawn = () => {
    blanks.value = [...digits].reduce((v, d) => v.replace('_', d), '(___) ___');
    const at = blanks.value.indexOf('_');
    blanks.setSelectionRange(at < 0 ? 9 : at, at < 0 ? 9 : at);
  };
  drawn();
  blanks.addEventListener('beforeinput', (e) => {
    e.preventDefault();
    const at = blanks.selectionStart;
    if (e.data && /_/.test(blanks.value.slice(at, at + 3))) digits += e.data;
    drawn();
  });

  const hides = (el, show, out, lost, wiped) => {
    let real = '';
    heard[el.id] = [];
    el.addEventListener('beforeinput', (e) => {
      e.preventDefault();
      const all = (wiped && !e.data) || el.selectionEnd - el.selectionStart === el.value.length;
      if (e.data && real.length === lost) return void (lost = -1);
      real = (all ? '' : e.data === null ? real.slice(0, -1) : real) + (e.data ?? '').replace(out, '');
      heard[el.id].push(real);
      el.value = show(real);
    });
  };
  hides(dots, (real) => '•'.repeat(real.length));
  hides(code, (real) => '•'.repeat(real.length), '', 2);
  hides(wiped, (real) => '•'.repeat(real.length), '', 2, true);
  hides(stars, (real) => '***-**-'.slice(0, real.length + (real.length > 3) + (real.length > 5)) + real.slice(5), /\\D/g);

  hears(weight, () => { const [d] = /^[\\d ]*/.exec(weight.value); weight.value = d.replace(/ /g, '').replace(/\\B(?=(\\d{3})+$)/g, ' ') + ' kg'; weight.setSelectionRange(weight.value.length - 3, weight.value.length - 3); });
  hears(share, (tell) => { tell(share.value); share.value = share.value.replace(' pt', '') + ' pt'; });
  let once = true;
  hears(mass, () => {
    if (once) { once = false; mass.value = '12 kg'; return; }
    const n = mass.value.replace(/\\D/g, '') + (/k.*k/.test(mass.value) ? '000' : '');
    mass.value = n && n + ' kg';
  });
  hears(phone, () => {
    let d = phone.value.replace(/\\D/g, '');
    if (d.length === 11) d = d.slice(1);
    phone.value = d.length < 4 ? d : '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + (d.length > 6 ? '-' + d.slice(6) : '');
  });
  hears(count, () => { count.value = count.value.replace(/^0+(?=.)/, ''); });
  document.addEventListener('focusin', ({ target }) => {
    if (target === picks) requestAnimationFrame(() => picks.select());
    if (target === picked) setTimeout(() => picked.select());
  });
  hears(things, () => { things.value = String(Math.max(1, Number(things.value) || 1)); });
  hears(fixed, () => { fixed.value = '12 Oak'; });
  hears(begins, () => { if (!begins.value.startsWith('+1 (')) begins.value = '+1 ('; });
  hears(last, (tell) => { last.value = last.value.slice(-1); tell(last.value); });
  hears(tags, (tell) => { const all = tags.value.toLowerCase().split('/'); all.slice(0, -1).forEach(tell); tags.value = all.at(-1); });
  let filled = '';
  const slots = () => { behind.value = '12 ' + filled.padEnd(4, '_'); behind.setSelectionRange(7, 7); };
  slots();
  behind.addEventListener('click', slots);
  heard.behind = [];
  behind.addEventListener('beforeinput', (e) => {
    e.preventDefault();
    if (!e.data) return void heard.behind.push(e.inputType);
    const at = behind.selectionStart;
    if (at === 3 + filled.length) { filled += e.data; slots(); behind.setSelectionRange(at + 1, at + 1); }
  });
  hears(goes, () => { if (!goes.value) { goes.value = 'old'; setTimeout(() => { goes.value = ''; }, 300); } });
  hears(tick, (tell) => { const v = tick.value; tell(v); tick.value = '-'; setTimeout(() => { tick.value = v; }, 10); });
  hears(sorts, () => { sorts.value = [...sorts.value].sort().join(''); });
  hears(short, (tell) => tell(short.value));
  left.addEventListener('input', () => right.focus());
  note.addEventListener('input', () => { if (!note.textContent) note.innerHTML = '<i contenteditable="false">Write here</i>'; });
  let caret = editor.firstChild;
  document.addEventListener('selectionchange', () => {
    const at = getSelection().anchorNode;
    if (editor.contains(at)) caret = [...editor.children].find((p) => p.contains(at)) ?? caret;
  });
  editor.addEventListener('paste', (e) => { e.preventDefault(); caret.append(e.clipboardData.getData('text/plain')); });
</script>`;

test('a text is in a field that writes it its own way as by hand, and what stood there stays', async (t) => {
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
    const heard = (id: string) => page.evaluate(`heard.${id}`) as Promise<string[]>;
    await withScope('test', where, async () => {
      for (const [id, line, want] of [
        // An arrow goes over a letter as it is drawn, and the other way where the text goes from right to left.
        ['chat', 'enter "ok :smile:" into the "chat" Textarea', 'Hi there ok 😄'],
        ['gap', 'enter "b :smile:" into the "gap" Textarea', 'é👨‍👩‍👧 b 😄'],
        ['back', 'enter "שלום :smile:" into the "back" Textarea', 'Hi שלום 😄'],
        ['lost', 'enter "שלום" into the "lost" Textarea', 'Hi שלום'],
        ['drops', 'enter "a 👨‍👩‍👧 xb" into the "drops" Textarea', 'one two a 👨‍👩‍👧 b'],
        // What a person wrote is no blank of a mask, typed once more or not.
        ['names', 'enter "ok7" into the "names" Textbox', 'Invoice__cok'],
        ['blanks', 'enter "555123" into the "blanks" Textbox', '(555) 123'],
        // Dots, as many as there are letters.
        ['dots', 'enter "ab!" into the "dots" Textbox', '•••'],
        ['dots', 'enter "ef" into the "dots" Textbox', '•••••'],
        ['stars', 'enter "123-45" into the "stars" Textbox', '***-**'],
        ['stars', 'enter "67" into the "stars" Textbox', '***-**-67'],
        ['code', 'enter "ab" into the "code" Textbox', '••'],
        ['code', 'enter "cd" into the "code" Textbox', '••••'],
        // A number goes in front of its unit, however it is given.
        ['weight', 'enter "12" into the "weight" Textbox', '12 kg'],
        ['weight', 'enter "34" into the "weight" Textbox', '1 234 kg'],
        ['weight', 'paste "5" into the "weight" Textbox', '12 345 kg'],
        ['weight', 'set the "weight" Textbox to "67"', '67 kg'],
        ['mass', 'enter "34" into the "mass" Textbox', '1234 kg'],
        ['share', 'enter "5" into the "share" Textbox', '15 pt'],
        // The very value it holds, in its own writing.
        ['phone', 'set the "phone" Textbox to "+15551234567"', '(555) 123-4567'],
        ['count', 'set the "count" Textbox to "05"', '5'],
        ['picked', 'enter " Bo 12" into the "picked" Textbox', 'Ada Bo 12'],
        ['things', 'set the "things" Textbox to "17"', '17'],
        ['things', 'set the "things" Textbox to "5"', '5'],
        ['begins', 'clear the "begins" Textbox', '+1 ('],
        ['weight', 'clear the "weight" Textbox', ' kg'],
        ['weight', 'clear the "weight" Textbox', ' kg'],
        ['last', 'enter "6" into the "last" Textbox', '6'],
        ['tags', 'enter "Red/Green" into the "tags" Textbox', 'green'],
        // A mask that took nothing behind its blanks, a field that is empty a while after, and one that shows it a tick after.
        ['behind', 'enter "34" into the "behind" Textbox', '12 34__'],
        ['goes', 'clear the "goes" Textbox', ''],
        // As much of it as there is room for, and the rest in the next box, where the page goes on by itself.
        ['short', 'enter "abcde" into the "short" Textbox', 'abc'],
        ['left', 'enter "12" into the "left" Textbox', '1'],
        ['right', 'ensure the "right" Textbox is "2"', '2'],
        ['wiped', 'enter "ab" into the "wiped" Textbox', '••'],
        // A field that puts the letters in an order of its own does so by hand too.
        ['sorts', 'enter "cab" into the "sorts" Textbox', 'abc'],
        ['tick', 'enter "x" into the "tick" Textbox', 'x'],
      ] as const) {
        await run(line);
        assert.equal(await page.locator(`#${id}`).inputValue(), want, `${where}: ${line}`);
      }
      // Chosen for the next picture, which may come at any moment of the typing.
      for (let n = 0; n < 8; n++) {
        await page.evaluate(() => {
          const el = document.querySelector<HTMLInputElement>('#picks')!;
          el.blur();
          el.value = 'Ada';
        });
        await run('enter " Bo 12" into the "picks" Textbox');
        assert.equal(await page.locator('#picks').inputValue(), 'Ada Bo 12', where);
      }
      // An accent goes to the letter in front of it, which stays: nothing is chosen then.
      await run('enter "\u0301x" into the "drops" Textarea');
      assert.deepEqual(
        await page.evaluate(() => {
          const el = document.querySelector<HTMLTextAreaElement>('#drops')!;
          return [el.value.slice(-2), el.selectionEnd - el.selectionStart];
        }),
        ['b\u0301', 0],
        where,
      );
      // Told once.
      assert.deepEqual(await heard('dots'), ['a', 'ab', 'ab!', 'ab!e', 'ab!ef'], where);
      assert.deepEqual(
        await heard('stars'),
        ['1', '12', '123', '123', '1234', '12345', '123456', '1234567'],
        where,
      );
      assert.equal((await heard('code')).at(-1), 'abcd', where);
      assert.deepEqual(await heard('share'), ['1 pt5'], where);
      assert.deepEqual(await heard('last'), ['6'], where);
      assert.deepEqual(await heard('tags'), ['red'], where);
      assert.deepEqual(await heard('behind'), [], where);
      assert.deepEqual(await heard('tick'), ['x'], where);
      assert.deepEqual(await heard('short'), ['a', 'ab', 'abc'], where);
      // What an editor shows while it is empty is no text of it.
      await run('clear the "note" Textbox');
      await run('set the "dots" Textbox to "98765"');
      assert.equal((await heard('dots')).at(-1), '98765', where);
      for (const text of ['A', 'B', 'C', 'D', 'E', 'F']) {
        await page.evaluate(() => getSelection()!.setPosition(document.querySelector('#editor p')!));
        await run(`paste "${text}" into the "editor" Textbox`);
      }
      assert.match(await page.locator('#editor').innerText(), /^one\s+two\s+threeABCDEF$/, where);
      for (const [line, why] of [
        [
          'enter "cd" into the "wiped" Textbox',
          /what the field held shows as dots, so it cannot be typed again/,
        ],
        ['set the "things" Textbox to "abc"', /took none of the text: the page puts "1" there/],
        ['clear the "fixed" Textbox', /the field is not empty: it holds "12 Oak"/],
        ['set the "fixed" Textbox to ""', /the field is not empty: it holds "12 Oak"/],
        ['clear the "things" Textbox', /the field is not empty: it holds "1"/],
      ] as const)
        await assert.rejects(run(line), why, `${where}: ${line}`);
    });
    await page.close();
  }
});
