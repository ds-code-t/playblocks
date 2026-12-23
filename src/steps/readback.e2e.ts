// A text typed into a field whose page follows its keys, read back: what a person wrote stays, a field that hands
// the text on gets it once, a mask that loses letters gets them again, and `set` holds the field to its text. On a
// page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const field = (id: string, label: string, more = '') =>
  `<p><label>${label} <input id="${id}" ${more}></label></p>`;
/**
 * `note` and `area` are fields of a form that hears their keys, `mail` tells no caret. `tags` and `words` hand on
 * each piece, `code` leaves letters out and sends itself. `amount` fills from the right, its caret put at its end by
 * the click. `begun` shows no blank while it is empty, and follows the caret by a timer after each key; `shut` is the
 * same in a closed shadow root. `phone` is written anew a moment after each key, with what it held at that key, and is
 * lost for good once two such writings cross. `deaf` loses the first letters that come, `follows` takes a text only
 * where it has seen the caret stand, and `stuck` lets no arrow through. `restless` shows two numbers by turns, and `turned` puts the caret in front, another time each go. `chat` drops a letter, and Enter
 * sends it; `long` is cut at 105 letters. `moved` undoes the choosing of its text once, by a timer. `digits` takes no
 * letter, `back` puts its number back, and `own` holds what it always begins with.
 */
const PAGE = `<main>
  ${field('note', 'Note')}${field('narrow', 'Narrow', 'value="user__first_name" style="width: 60px"')}
  <p><label>Area <textarea id="area" rows="3">one
two
three</textarea></label></p>
  <div id="editor" role="textbox" aria-label="Editor" contenteditable><p>one</p><p>two</p><p>three</p></div>
  ${field('mail', 'Mail', 'type="email" value="long.name__of@example.com" style="width: 60px"')}
  ${field('tags', 'Tags')}${field('words', 'Words')}${field('code', 'Code')}
  ${field('amount', 'Amount')}${field('begun', 'Begun')}${field('phone', 'Phone', 'type="tel"')}
  ${field('restless', 'Restless')}
  <p><label>Chat <textarea id="chat">one
two</textarea></label></p><p><label>Long <textarea id="long">${'x'.repeat(100)}</textarea></label></p>
  ${field('deaf', 'Deaf', 'value="old"')}${field('follows', 'Follows', 'value="+1 (___) ___-____"')}
  ${field('stuck', 'Stuck', 'value="+1 (___) ___"')}${field('turned', 'Turned')}${field('moved', 'Moved')}${field('digits', 'Digits')}${field('back', 'Back', 'value="12"')}${field('own', 'Own', 'value="ID-7"')}
  <div id="host"></div></main>
<script>
  const heard = {};
  const hears = (el, told) => { heard[el.id] = []; el.addEventListener('input', () => told((x) => heard[el.id].push(x))); };
  for (const el of [note, area, mail]) hears(el, () => {});
  hears(tags, (tell) => { const all = tags.value.split(','); all.slice(0, -1).forEach(tell); tags.value = all.at(-1); });
  hears(code, (tell) => { code.value = code.value.replace(/\\D/g, ''); if (code.value.length === 4) tell(code.value); });
  hears(digits, () => { digits.value = digits.value.replace(/\\D/g, ''); });
  hears(back, () => { back.value = back.value && '12'; });
  hears(own, () => { own.value = 'ID-'; });
  hears(chat, () => { chat.value = chat.value.replace(chat.value.includes('z') ? 'e' : 'c', ''); });
  chat.addEventListener('keydown', (e) => { if (e.key === 'Enter') heard.chat.push(chat.value); });
  hears(long, (tell) => { tell('key'); long.value = long.value.slice(0, 105); });
  heard.words = [];
  words.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); heard.words.push(words.value); words.value = ''; } });

  let cents = '';
  const drawn = () => { amount.value = cents.padStart(6, '_').replace(/(..)$/, '.$1'); amount.setSelectionRange(7, 7); };
  drawn();
  amount.addEventListener('click', drawn);
  amount.addEventListener('keydown', (e) => {
    if (!/^(\\d|Backspace)$/.test(e.key)) return;
    e.preventDefault();
    // Past its last place alone.
    if (e.key !== 'Backspace' && amount.selectionStart === 7) cents = (cents + e.key).slice(-6);
    drawn();
  });

  const groups = (d) => (d ? '+1 (' + d.slice(0, 3) + (d.length > 3 ? ') ' + d.slice(3, 6) : '') + (d.length > 6 ? '-' + d.slice(6, 10) : '') : '');
  function masked(el) {
    let was = '', at = 0;
    const look = () => { at = el.selectionStart; setTimeout(look, 10); };
    el.addEventListener('focus', look, { once: true });
    el.addEventListener('input', () => {
      // A key that comes before it has looked again is not told from one that stood elsewhere.
      if (el.selectionStart > at + 1) { el.value = was; return; }
      const digits = el.value.replace(/^\\+1 \\(?/, '').replace(/\\D/g, '');
      was = el.value = groups(digits);
    });
  }
  masked(begun);
  const inside = host.attachShadow({ mode: 'closed' });
  inside.innerHTML = '<label>Shut <input></label>';
  masked(inside.querySelector('input'));

  const written = (d) => d.replace(/^(\\d{3})(\\d{1,3})?(\\d{1,4})?.*/, (_, a, b, c) => '(' + a + ')' + (b ? ' ' + b : '') + (c ? '-' + c : ''));
  let writing = 0, crossed;
  phone.addEventListener('input', () => {
    const now = written(phone.value.replace(/\\D/g, ''));
    if (writing++) crossed ??= setInterval(() => { phone.value = now; }, 5);
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => { writing--; phone.value = now; };
    port2.postMessage(0);
  });
  let turns;
  restless.addEventListener('input', () => {
    restless.value = '(20';
    turns ??= setInterval(() => { restless.value = restless.value === '(20' ? '(201' : '(20'; }, 5);
  });

  let lost = 3;
  hears(deaf, () => { if (deaf.value && lost-- > 0) deaf.value = ''; });
  let seen = 0;
  setInterval(() => { seen = follows.selectionStart; }, 10);
  follows.addEventListener('beforeinput', (e) => {
    e.preventDefault();
    if (follows.selectionStart !== seen) return;
    for (const d of e.data ?? '') follows.value = follows.value.replace('_', d);
  });
  heard.stuck = [];
  stuck.addEventListener('keydown', (e) => { if (/^Arrow/.test(e.key)) { e.preventDefault(); heard.stuck.push(e.key); } });

  let goes = 0;
  hears(turned, () => { if (!turned.value) goes++; if (!goes || turned.value.length === 1) turned.setSelectionRange(0, 0); });

  hears(moved, () => {});
  let once = false;
  moved.addEventListener('focus', () => { once = true; });
  moved.addEventListener('select', () => { if (once) setTimeout(() => { once = false; moved.setSelectionRange(9, 9); }); });
</script>`;

test('a text typed into a field that follows its keys is in it as by hand, and once', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  for (const where of ['a page', 'a live session']) {
    const page = await browser.newPage();
    await page.setContent(PAGE);
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    const notes: string[] = [];
    const run = (line: string) =>
      where === 'a page'
        ? runSentence(page, line, { timeout: 500 })
        : runOnDriver(host, line, { timeout: 500, noted: (said) => notes.push(`${line}: ${said}`) });
    const heard = (id: string) => page.evaluate(`heard.${id}`) as Promise<string[]>;
    await withScope('test', where, async () => {
      for (const [id, line, want] of [
        // What a person wrote stays, whatever signs it holds, and the text goes behind the last of its letters.
        ['note', 'enter "Invoice__c" into the "Note" Textbox', 'Invoice__c'],
        ['note', 'enter "2" into the "Note" Textbox', 'Invoice__c2'],
        ['narrow', 'enter "X" into the "Narrow" Textbox', 'user__first_nameX'],
        ['area', 'enter "X" into the "Area" Textarea', 'one\ntwo\nthreeX'],
        ['mail', 'enter "x" into the "Mail" Textbox', 'long.name__of@example.comx'],
        // Handed on, or left out: typed once.
        ['tags', 'enter "red,green" into the "Tags" Textbox', 'green'],
        ['words', 'enter "ada bo cid" into the "Words" Textbox', 'cid'],
        ['code', 'enter "1a234" into the "Code" Textbox', '1234'],
        // Its mask has the caret where the text goes on, though no blank is there.
        ['amount', 'enter "1234" into the "Amount" Textbox', '__12.34'],
        ['amount', 'enter "56" into the "Amount" Textbox', '1234.56'],
        // Lost letters are typed again, behind what stood there.
        ['begun', 'enter "5551" into the "Begun" Textbox', '+1 (555) 1'],
        ['begun', 'enter "234567" into the "Begun" Textbox', '+1 (555) 123-4567'],
        ['begun', 'set the "Begun" Textbox to "9998887777"', '+1 (999) 888-7777'],
        ['phone', 'enter "2015550123" into the "Phone" Textbox', '(201) 555-0123'],
        ['phone', 'set the "Phone" Textbox to "9998887777"', '(999) 888-7777'],
        ['deaf', 'set the "Deaf" Textbox to "abc"', 'abc'],
        // The arrows bring the caret to the blank, and the mask gets the time to follow them.
        ['follows', 'paste "5551234567" into the "Follows" Textbox', '+1 (555) 123-4567'],
        ['stuck', 'enter "5" into the "Stuck" Textbox', '+1 (___) ___5'],
        ['moved', 'enter "some words" into the "Moved" Textbox', 'some words'],
        ['moved', 'set the "Moved" Textbox to "others"', 'others'],
        ['digits', 'set the "Digits" Textbox to "a12"', '12'],
        ['back', 'set the "Back" Textbox to "12"', '12'],
        // Of several lines, no line in front is typed anew: a new line may send it.
        ['chat', 'enter "abcd" into the "Chat" Textarea', 'one\ntwoabd'],
        ['chat', 'enter "z" into the "Chat" Textarea', 'on\ntwoabdz'],
        ['long', 'enter "abcdefghij" into the "Long" Textarea', `${'x'.repeat(100)}abcde`],
      ] as const) {
        await run(line);
        assert.equal(await page.locator(`#${id}`).inputValue(), want, `${where}: ${line}`);
      }
      assert.deepEqual(await heard('tags'), ['red'], where);
      assert.deepEqual(await heard('words'), ['ada', 'bo'], where);
      assert.deepEqual(await heard('code'), ['1234'], where);
      assert.deepEqual(await heard('chat'), [], where);
      assert.deepEqual(await heard('stuck'), ['ArrowLeft'], where);
      assert.deepEqual((await heard('long')).length, 10, where);
      // The log says which were typed again.
      const again = notes.filter((n) => /typed again as a hand types$/.test(n)).map((n) => n.split(': ')[0]);
      if (where === 'a live session')
        assert.deepEqual(
          again.filter((line) => !/"(Begun|Deaf|Long|Chat)"/.test(line)),
          [],
        );
      if (where === 'a live session') assert.ok(again.some((line) => /into the "Begun"/.test(line)));
      await run('enter "X" into the "Editor" Textbox');
      assert.match(await page.locator('#editor').innerText(), /threeX$/, where);
      await run('enter "5551234567" into the "Shut" Textbox');
      await run('ensure the "Shut" Textbox is "+1 (555) 123-4567"');
      for (const [line, why] of [
        ['set the "Digits" Textbox to "abc"', /took none of the text: it is still empty/],
        ['set the "Back" Textbox to "34"', /took none of the text: it holds what it held before/],
        ['set the "Own" Textbox to "x"', /took none of the text: it is still empty/],
        ['enter "2015550123" into the "Restless" Textbox', /goes on changing what it holds/],
        ['enter "abc" into the "Turned" Textbox', /stand in another order in the field/],
      ] as const)
        await assert.rejects(run(line), why, `${where}: ${line}`);
    });
    await page.close();
  }
});
