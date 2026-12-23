// Drop-downs that are typed in, in a test and on a session. `set` and `select` leave the app holding the
// option, not the box alone its words: one that takes only what is on its list and empties itself when it is
// left, one that filters its list by what it holds already, one whose options come from a server late, one of
// several that shuts at each choice. A text no option has stands where the page lets it stand, with the focus
// back in the box, also where the page writes it with other signs, and is no option where the page takes it
// away. A box to search with, and one that opens a calendar, is typed in alone. One that is switched off is
// waited for, and says so.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { withScope } from '../data/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import type { PbError } from '../registry/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<!doctype html><title>Typed</title><style>
  body { margin: 20px; font: 14px/20px sans-serif; } label { display: block; margin-top: 6px; }
  .box { position: relative; width: 260px; min-height: 20px; border: 1px solid #888; padding: 4px 10px; }
  .box input { border: 0; padding: 0; outline: 0; font: inherit; width: 120px; }
  #Plan input, #Soon input { position: absolute; inset: 4px 10px; width: 238px; opacity: 0; }
  #Plan .said, #Soon .said { position: relative; z-index: 1; display: block; height: 20px; }
  .chip { display: inline-block; background: #ddd; padding: 0 4px; margin-right: 4px; }
  .chip svg { width: 12px; height: 12px; }
  ul { position: absolute; z-index: 5; width: 260px; background: #fff; border: 1px solid #888; margin: 0; padding: 0; list-style: none; }
</style>
<main>
  <label for="country">Country</label><div class="box"><input id="country" value="Norway"></div>
  <label for="empty">Empty</label><div class="box"><input id="empty"></div>
  <label for="tag">Tag</label><div class="box"><input id="tag"></div>
  <label for="port">Port</label><div class="box"><input id="port"></div>
  <label for="time">Time</label><div class="box"><input id="time"></div>
  <label for="day">Day</label><div class="box"><input id="day" role="combobox" aria-haspopup="dialog" aria-expanded="false"></div>
  <label for="inks">Inks</label><div class="box"><span class="said"></span><input id="inks"></div>
  <form role="search"><label for="find">Find</label><div class="box"><input id="find" type="search"></div></form>
  <label for="plan">Plan</label><div class="box" id="Plan"><span class="said">Free</span><input id="plan" role="combobox" aria-expanded="false" readonly aria-disabled="true"></div>
  <label for="soon">Soon</label><div class="box" id="Soon"><span class="said">Free</span><input id="soon" role="combobox" aria-expanded="false" readonly aria-disabled="true"></div>
  <button disabled>Pay</button>
</main>
<script>
  const all = ['Norway', 'Sweden', 'New York', 'New'];
  const has = { country: all, empty: all, tag: all, port: [], time: ['09:00', '10:00'], inks: ['Red', 'Blue', 'Green'], find: all };
  window.held = { country: 'Norway', empty: null, tag: null, port: null, inks: ['Red', 'Green'], find: null, plan: 'Free', soon: 'Free' };
  const $ = (id) => document.getElementById(id);
  const shut = (id) => { $('l-' + id)?.remove(); $(id).ariaExpanded = 'false'; };
  const tags = () => { document.querySelector('.box:has(#inks) .said').innerHTML = held.inks.map((v) => '<span class="chip"><span>' + v + '</span><svg data-icon="close"></svg></span>').join(''); };
  const put = (id, v) => {
    if (id === 'inks') { held.inks = held.inks.includes(v) ? held.inks.filter((x) => x !== v) : [...held.inks, v]; tags(); $(id).value = ''; }
    else if (id === 'plan' || id === 'soon') { held[id] = v; $(id).previousSibling.textContent = v; }
    else { held[id] = v; $(id).value = v; }
    shut(id);
    // A search is made by its suggestion.
    if (id === 'find') $(id).remove();
  };
  const open = (id, few) => {
    shut(id);
    if (!few.length) return;
    const list = document.createElement('ul');
    list.id = 'l-' + id; list.role = 'listbox';
    list.innerHTML = few.map((v) => '<li role="option" aria-selected="' + (held[id] === v || (id === 'inks' && held.inks.includes(v))) + '">' + v + '</li>').join('');
    const at = $(id).closest('.box').getBoundingClientRect();
    list.style.left = at.left + 'px'; list.style.top = at.bottom + scrollY + 'px';
    list.onmousedown = (e) => e.preventDefault();
    list.onclick = (e) => put(id, e.target.textContent);
    document.body.append(list);
    $(id).ariaExpanded = 'true';
  };
  for (const id in has) {
    const box = $(id);
    box.setAttribute('role', 'combobox'); box.setAttribute('aria-controls', 'l-' + id); box.ariaExpanded = 'false';
    const few = () => has[id].filter((v) => v.toLowerCase().includes(box.value.toLowerCase()));
    box.onclick = () => open(id, few());
    box.oninput = async () => {
      if (id !== 'inks') held[id] = null;
      if (id !== 'port') return open(id, few());
      const asked = box.value;
      const names = asked ? await (await fetch('/ports?of=' + asked)).json() : [];
      if (box.value === asked) open(id, names);
    };
    // The country is one of the list or none.
    box.onblur = () => { shut(id); if (id === 'country' || id === 'empty') box.value = held[id] ?? ''; if (id === 'time') box.value = box.value.replace('0915', '09:15'); };
    box.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); document.title = id + ' entered ' + box.value; } };
  }
  tags();
  $('day').onblur = () => { $('day').value = 'Thursday'; };
  for (const id of ['Plan', 'Soon']) $(id).onclick = () => { if ($(id.toLowerCase()).ariaDisabled !== 'true') open(id.toLowerCase(), ['Free', 'Pro']); };
  setTimeout(() => { $('soon').ariaDisabled = null; }, 1200);
</script>`;

/** Each on a fresh page: the lines, and what the app holds then (or the page's title), or how the last fails. */
const LINES: [string[], Record<string, unknown> | string | RegExp][] = [
  [
    ['set the "Country" Dropdown to "Sweden"', 'ensure the "Country" Dropdown is "Sweden"'],
    { country: 'Sweden' },
  ],
  // Of two options that begin alike, the one in those words.
  [['set the "Country" Field to "New"'], { country: 'New' }],
  [['set the "Country" Dropdown to "Narnia"'], /the list has no option "Narnia".*it holds nothing/s],
  // The box holds Norway, so its list shows Norway alone.
  [['select "Sweden" from the "Country" Dropdown'], { country: 'Sweden' }],
  [['select "Narnia" from the "Country" Dropdown'], /the list has no option "Narnia".*Norway/s],
  // Typed is not chosen.
  [
    ['enter "Sweden" into the "Empty" Combobox', 'select "Sweden" from the "Empty" Dropdown'],
    { empty: 'Sweden' },
  ],
  [['set the "Tag" Combobox to "Sweden"'], { tag: 'Sweden' }],
  [['set the "Tag" Combobox to "Atlantis"', 'press "Enter"'], 'tag entered Atlantis'],
  [['set the "Tag" Combobox to ""', 'ensure the "Tag" Combobox is empty'], { tag: null }],
  [['set the "Time" Combobox to "0915"', 'ensure the "Time" Combobox is "09:15"'], 'Typed'],
  [['set the "Day" Combobox to "2026-12-24"', 'ensure the "Day" Combobox is "2026-12-24"'], 'Typed'],
  // Its text would stand, so only the answer it waits for tells that there is an option.
  [['set the "Port" Combobox to "Oslo"'], { port: 'Oslo' }],
  [['set the "Port" Combobox to "Riga"'], /cannot tell whether the list has an option "Riga"/],
  [['set the "Inks" Dropdown to "Blue"', 'ensure the "Inks" Dropdown is "Blue"'], { inks: ['Blue'] }],
  [['set the "Find" Combobox to "Sweden"', 'press "Enter"'], 'find entered Sweden'],
  [['select "Pro" from the "Plan" Dropdown'], /Dropdown "Plan" is disabled/],
  [['select "Pro" from the "Soon" Dropdown'], { soon: 'Pro' }],
  [['click the "Pay" Button'], /Button "Pay" is disabled/],
];

test('a drop-down that is typed in ends with the option chosen, or with a text the page lets stand', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  for (const way of ['test', 'session'])
    for (const [lines, want] of LINES) {
      const page = await browser.newPage();
      await page.route('http://typed.test/**', async (route) => {
        const { pathname, searchParams } = new URL(route.request().url());
        if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: PAGE });
        await new Promise((ok) => setTimeout(ok, searchParams.get('of') === 'Riga' ? 9000 : 1500));
        return route.fulfill({ json: [searchParams.get('of')] }).catch(() => undefined);
      });
      await page.goto('http://typed.test/');
      const timeout = 2500;
      const host = driverHost(new BrowserDriver(page, { timeout }), process.cwd(), page);
      const run = (line: string) =>
        withScope('test', 'typed', () =>
          way === 'test' ? runSentence(page, line, { timeout }) : runOnDriver(host, line, { timeout }),
        );
      const said = `${way}: ${lines.join(' / ')}`;
      try {
        for (const line of lines) await run(line);
        assert.ok(!(want instanceof RegExp), `${said}: it passed`);
        if (typeof want === 'string') assert.equal(await page.title(), want, said);
        else {
          const held = await page.evaluate(
            () => (window as unknown as { held: Record<string, unknown> }).held,
          );
          for (const [id, v] of Object.entries(want)) assert.deepEqual(held[id], v, said);
        }
      } catch (e) {
        if (!(want instanceof RegExp)) throw new Error(`${said}: ${(e as Error).message}`, { cause: e });
        const { message, possibleCause, candidates } = e as PbError;
        assert.match(`${message} ${possibleCause} ${candidates?.join(' ')}`, want, said);
      }
      await page.close();
    }
});
