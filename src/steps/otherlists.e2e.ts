// Drop-downs as other libraries draw them, in a test and on a session: one that says it is a combobox of
// its text box and of what is round it, one with no text box, one that is empty but for a sign of no width,
// one whose words are called a prompt and a choice, one typed in that opens by its arrow, one whose list
// goes to an option cut off that the mouse is over, one with words right beside its text box, one with a cross on each
// of several, one whose lines say of nothing that they are options, and one with no text box whose place for what is
// chosen is faded out while nothing is. While its list is open there is still one of its name: also where the
// page says of no list that it is the one opened, with a box to search in over it, and where what is chosen is
// drawn as faint as a prompt meanwhile. One of several knows what it has chosen where its words stand on the
// combobox itself, and where only the markup's own word says which options are.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { withScope } from '../data/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import type { PbError } from '../registry/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<!doctype html><title>Lists</title><style>
  body { margin: 20px; font: 14px/20px sans-serif; } label { display: block; margin-top: 6px; }
  .box { position: relative; width: 260px; min-height: 20px; border: 1px solid #888; padding: 4px 10px; cursor: pointer; }
  .box input { border: 0; padding: 0; outline: 0; background: none; font: inherit; }
  .clear input { opacity: 0; position: absolute; inset: 4px 10px; width: 238px; }
  .through input { pointer-events: none; width: 20px; }
  .grid { display: grid; } .grid > * { grid-area: 1 / 1; }
  .arrow { position: absolute; right: 4px; top: 6px; width: 16px; height: 16px; background: #ccc; }
  .chip { display: inline-block; background: #ddd; padding: 0 4px; margin-right: 4px; }
  .chip svg { width: 12px; height: 12px; background: #a00; }
  .faint { color: #999; } .away { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .list { position: absolute; z-index: 5; width: 260px; background: #fff; border: 1px solid #888; margin: 0; padding: 0; list-style: none; }
  .window { height: 100px; overflow: auto; position: relative; } .row { height: 30px; } .none { width: 0; height: 0; overflow: hidden; }
</style>
<main>
  <label id="town-l" for="town">Town</label>
  <div id="Town" class="box through" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="m-Town"><span class="said"></span><input id="town" role="combobox" aria-labelledby="town-l" aria-expanded="false" aria-controls="m-Town" size="1"></div>
  <label id="ports-l" for="ports">Ports</label>
  <div id="Ports" class="box through" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="m-Ports"><select hidden></select><span class="said"></span><input id="ports" role="combobox" aria-labelledby="ports-l" aria-expanded="false" aria-controls="m-Ports" size="1"></div>
  <label id="ferry-l">Ferry</label>
  <div id="Ferry" class="box" role="combobox" tabindex="0" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="ferry-l"><span class="said"></span></div>
  <label id="river-l">River</label>
  <div id="River" class="box" role="combobox" tabindex="0" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="river-l"><span class="said"></span></div>
  <label for="lake">Lake</label>
  <div id="Lake" class="box clear"><input id="lake" role="combobox" readonly aria-expanded="false" aria-controls="m-Lake"><span class="said"></span></div>
  <label for="hill">Hill</label>
  <div id="Hill" class="box"><input id="hill" aria-haspopup="listbox" value="Kent"><div class="arrow" role="button" aria-haspopup="listbox" aria-expanded="false"></div></div>
  <label for="year">Year</label>
  <div id="Year" class="box clear"><input id="year" role="combobox" readonly aria-expanded="false" aria-controls="m-Year"><span class="said"></span></div>
  <label for="wood">Wood</label>
  <div id="Wood" class="box grid"><span class="said"></span><div><input id="wood" role="combobox" readonly aria-expanded="false" aria-controls="m-Wood" style="width: 3px"></div></div>
  <label for="isle">Isle</label>
  <div id="Isle" class="box has-value">Skye<input id="isle" role="combobox" aria-expanded="false" autocomplete="new-password" style="position: absolute; left: 10px; width: 238px"></div>
  <label for="inks">Inks</label>
  <div id="Inks" class="box"><span class="said"></span><input id="inks" role="combobox" aria-expanded="false" aria-controls="m-Inks" style="width: 60px"></div>
  <label for="moor">Moor</label>
  <div id="Moor" class="box clear"><input id="moor" role="combobox" readonly aria-expanded="false" aria-controls="m-Moor"><span class="said"></span></div>
  <label for="glen">Glen</label>
  <div id="Glen" class="box"><span id="glen" class="said" role="combobox" tabindex="0" aria-haspopup="listbox" aria-expanded="false" aria-controls="m-Glen"></span><div class="arrow"></div></div>
  <label for="pear">Pear</label>
  <div id="Pear" class="box"><div class="away"><input id="pear" readonly aria-haspopup="listbox"></div><span class="said"></span><div class="arrow" role="button" aria-haspopup="listbox" aria-expanded="false"></div></div>
  <label id="docks-l">Docks</label>
  <div id="Docks" class="box" role="combobox" tabindex="0" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="docks-l"><span class="said"></span></div>
  <label for="quay">Quay</label>
  <div id="Quay" class="box"><span class="said"></span><input id="quay" role="combobox" aria-expanded="false" aria-controls="m-Quay" style="width: 60px"></div>
  <label id="ghost-l">Ghost</label>
  <div><span role="combobox" tabindex="0" aria-expanded="false" aria-labelledby="ghost-l" style="opacity: 0">none</span></div>
</main>
<script>
  const has = { Town: ['Bath', 'York'], Ports: ['Cork', 'Bari', 'Oslo'], Ferry: ['Kiel', 'Oban'], River: ['Oder', 'Rhine'], Lake: ['Como', 'Garda'],
    Hill: ['Kent', 'Down'], Year: Array.from({ length: 200 }, (_, i) => String(1900 + i)), Wood: ['Oak', 'Pine'], Inks: ['Red', 'Blue', 'Green'], Moor: ['Exmoor', 'Dartmoor'], Glen: ['Affric', 'Coe'], Pear: ['Comice', 'Conference'], Docks: ['Hull', 'Dover', 'Leith'], Quay: ['East', 'West', 'North'] };
  const chosen = { Town: [], Ports: ['Cork', 'Bari'], Ferry: [], River: [], Lake: ['Como'], Hill: ['Kent'], Year: ['1950'], Wood: ['Oak'], Inks: ['Red', 'Blue'], Moor: ['Exmoor'], Glen: [], Pear: ['Comice'], Docks: ['Hull', 'Dover'], Quay: ['East', 'West', 'North'] };
  let turns = 0;
  const labelled = { Town: 'town-l', Ports: 'ports-l', Ferry: 'ferry-l', River: 'river-l', Docks: 'docks-l' };
  const several = ['Ports', 'Inks', 'Docks', 'Quay'];
  const $ = (id) => document.getElementById(id);
  const says = (name) => [...$(name).querySelectorAll('[aria-expanded]'), $(name)].filter((e) => e.hasAttribute('aria-expanded'));
  $('Ports').querySelector('select').innerHTML = '<option></option>'.repeat(450);
  const draw = (name) => {
    const all = chosen[name];
    const said = $(name).querySelector('.said');
    if (name === 'Town' || name === 'Ports') $(name.toLowerCase()).value = all.join(', ');
    if (name === 'Hill') return void ($('hill').value = all[0]);
    if (name === 'Ports') said.innerHTML = all.map((v, i) => '<span>' + v + (i < all.length - 1 ? '<b>,</b>' : '') + '</span> ').join('');
    else if (name === 'Inks' || name === 'Quay') said.innerHTML = all.map((v) => '<span class="chip" role="button" tabindex="-1"><span>' + v + '</span><svg data-testid="RemoveIcon"></svg></span>').join('');
    else if (name === 'Ferry') said.innerHTML = all.length ? '<span>' + all[0] + '</span>' : '<span class="list-placeholder faint">Pick a ferry</span>';
    else if (name === 'River') said.innerHTML = all.length ? all[0] : '<i aria-hidden="true">\\u200b</i>';
    else if (name === 'Lake') { said.className = 'said selected-item list-placeholder' + (all.length ? '' : ' is-transparent faint'); said.textContent = all[0] ?? 'Pick a lake'; }
    else if (name === 'Glen') { said.textContent = all[0] ?? 'nothing yet'; said.style.opacity = all.length ? 1 : 0; }
    else said.textContent = all.join(', ');
  };
  // River's list fades out: it stands there for a while with nothing that names it.
  const shut = (name) => { const gone = $('list-' + name); if (gone && name === 'River') { gone.id = gone.firstElementChild.id = ''; setTimeout(() => gone.remove(), 600); } else gone?.remove(); for (const e of says(name)) e.ariaExpanded = 'false'; if (!$(name).querySelector('input')) $(name).removeAttribute('aria-controls'); };
  const open = (name) => {
    for (const n in has) shut(n);
    for (const e of says(name)) e.ariaExpanded = 'true';
    const list = document.createElement('div');
    list.id = 'list-' + name;
    const at = $(name).getBoundingClientRect();
    const rows = (all, role) => all.map((v) => '<div class="row' + (!role && chosen[name].includes(v) ? ' row-selected' : '') + '"' + (role ? ' role="option" aria-selected="' + chosen[name].includes(v) + '"' : '') + '>' + v + '</div>').join('');
    if (name === 'Lake') $(name).querySelector('.said').classList.add('is-transparent', 'faint');
    const by = labelled[name] ? ' aria-labelledby="' + labelled[name] + '"' : '';
    list.className = 'list';
    if (name === 'Moor' || name === 'Quay') list.innerHTML = '<div id="m-' + name + '" role="listbox" class="none"><div role="option">' + has[name][0] + '</div></div><div>' + rows(has[name]) + '</div>';
    else if (name === 'Year') list.innerHTML = '<div id="m-Year" role="listbox" class="window"><div style="position: relative; height: 6000px"></div></div>';
    else if (name === 'Town') list.innerHTML = '<div id="m-Town"><div role="listbox"' + by + '>' + rows(has.Town, true) + '</div></div>';
    else if (name === 'Pear') list.innerHTML = '<div><input></div><div role="listbox" aria-label="Option List">' + rows(has.Pear, true) + '</div>';
    else list.innerHTML = '<div role="listbox" id="m-' + name + '"' + by + '>' + rows(has[name], true) + '</div>';
    // One with no text box holds its own list, drawn over what is below.
    if (name === 'Ferry') { $(name).append(list); list.style.left = '0'; list.style.top = '30px'; }
    else { document.body.append(list); list.style.left = at.left + 'px'; list.style.top = at.bottom + scrollY + 'px'; }
    if (!$(name).querySelector('input')) $(name).setAttribute('aria-controls', 'm-' + name);
    list.onclick = (e) => {
      const v = e.target.closest('.row')?.textContent;
      if (!v) return;
      e.stopPropagation();
      const many = several.includes(name);
      // A press on one that is chosen beside others takes it away.
      chosen[name] = !many ? [v] : chosen[name].includes(v) ? chosen[name].filter((x) => x !== v) : [...chosen[name], v];
      if (many) for (const r of list.querySelectorAll('.row')) if (name === 'Quay') r.classList.toggle('row-selected', chosen.Quay.includes(r.textContent)); else r.ariaSelected = chosen[name].includes(r.textContent);
      draw(name);
      document.title = name + ' ' + chosen[name].join() + (turns > 30 ? ' after ' + turns + ' turns of the wheel' : '');
      if (!many) shut(name);
    };
    const pane = name === 'Year' && list.querySelector('.window');
    if (!pane) return;
    // Rows out of sight are drawn too, above and below, and one cut off that the mouse goes to is soon the first in sight.
    const show = () => {
      const from = Math.max(0, Math.floor(pane.scrollTop / 30) - 8);
      pane.firstElementChild.innerHTML = has.Year.slice(from, from + 16).map((v, i) => '<div class="row" role="option" style="position: absolute; top: ' + (from + i) * 30 + 'px">' + v + '</div>').join('');
    };
    pane.onscroll = show;
    pane.onwheel = () => { turns++; };
    pane.onmousemove = (e) => {
      const row = e.target.closest('.row');
      if (!row) return;
      const top = row.offsetTop;
      if (top < pane.scrollTop || top + 30 > pane.scrollTop + 100) setTimeout(() => { pane.scrollTop = top; }, 50);
    };
    pane.scrollTop = has.Year.indexOf(chosen.Year[0]) * 30;
    show();
  };
  for (const name in has) {
    draw(name);
    $(name).onclick = (e) => {
      if (e.target.closest('svg')) return void (document.title = name + ' crossed');
      // One that is typed in opens by its arrow alone.
      if (name === 'Hill' && !e.target.closest('.arrow')) return;
      if ($('list-' + name)) shut(name); else open(name);
    };
  }
</script>`;

/** Each on a fresh page: the lines, and what the page was told (its title), or how the last fails. */
const LINES: [string[], (string | RegExp)?][] = [
  // Ghost has nothing that shows.
  [['ensure exactly 15 Dropdowns are visible', 'ensure the "Ghost" Dropdown is not visible']],
  [
    [
      'ensure the "Glen" Dropdown is empty',
      'click the "Glen" Dropdown',
      'click the "Affric" Option',
      'ensure the "Glen" Dropdown is "Affric"',
      'select "Coe" from the "Glen" Dropdown',
    ],
    'Glen Coe',
  ],
  [['ensure the "Town" Dropdown is empty', 'select "York" from the "Town" Dropdown'], 'Town York'],
  [
    ['click the "Town" Dropdown', 'ensure the "Town" Dropdown is visible', 'click the "Bath" Option'],
    'Town Bath',
  ],
  [
    [
      'ensure the "Ports" Dropdown is "Cork, Bari"',
      'select "Oslo" from the "Ports" Dropdown',
      'ensure the "Ports" Dropdown is "Cork, Bari, Oslo"',
    ],
    'Ports Cork,Bari,Oslo',
  ],
  // Set to one, a list of several holds that one alone, chosen before or not.
  [['set the "Ports" Dropdown to "Oslo"', 'ensure the "Ports" Dropdown is "Oslo"'], 'Ports Oslo'],
  [
    ['set the "Ports" Dropdown to "Bari", then set it to "Bari"', 'ensure the "Ports" Dropdown is "Bari"'],
    'Ports Bari',
  ],
  [
    ['set the "Docks" Dropdown to "Leith"', 'select "Leith" and "Hull" from the "Docks" Dropdown'],
    'Docks Leith,Hull',
  ],
  [
    [
      'select "East" from the "Quay" Dropdown',
      'ensure the "Quay" Dropdown is "East, West, North"',
      'set the "Quay" Dropdown to "West"',
      'ensure the "Quay" Dropdown is "West"',
    ],
    'Quay West',
  ],
  [['set the "Lake" Dropdown to "Garda", then set it to "Garda"'], 'Lake Garda'],
  // One that is chosen is not taken away by choosing it.
  [
    [
      'select "Bari" from the "Ports" Dropdown',
      'ensure the "Ports" Dropdown is "Cork, Bari"',
      'select "Oslo" from the "Ports" Dropdown, then select "Cork" from it',
      'ensure the "Ports" Dropdown is "Cork, Bari, Oslo"',
    ],
    'Ports Cork,Bari,Oslo',
  ],
  [
    [
      'ensure the "Ferry" Dropdown is empty, then ensure the "Pick a ferry" Dropdown is visible',
      'click the "Ferry" Dropdown',
      'ensure the "Ferry" Dropdown is empty',
      `ensure the "Ferry" Dropdown's options are "Kiel" and "Oban"`,
      'select "Oban" from the "Ferry" Dropdown',
      'ensure the "Ferry" Dropdown is "Oban"',
    ],
    'Ferry Oban',
  ],
  [
    [
      'ensure the "River" Dropdown is empty',
      'click the "River" Dropdown',
      'select "Rhine" from the "River" Dropdown',
      'ensure the "River" Dropdown is "Rhine"',
      'select "Oder" from the "River" Dropdown',
    ],
    'River Oder',
  ],
  [
    [
      'click the "Pear" Dropdown',
      'ensure exactly 15 Dropdowns are visible',
      `ensure the "Pear" Dropdown's options are "Comice" and "Conference"`,
      'select "Conference" from the "Pear" Dropdown',
    ],
    'Pear Conference',
  ],
  [['click the "Lake" Dropdown', 'ensure the "Lake" Dropdown is "Como", then ensure it is not empty']],
  [
    [
      'ensure the "Lake" Dropdown is "Como"',
      'select "Garda" from the "Lake" Dropdown',
      'ensure the "Lake" Dropdown is not empty',
    ],
    'Lake Garda',
  ],
  [['select "Down" from the "Hill" Dropdown', 'ensure the "Hill" Dropdown is "Down"'], 'Hill Down'],
  [['select "1985" from the "Year" Dropdown', 'select "1970" from the "Year" Dropdown'], 'Year 1970'],
  [['click the "Wood" Dropdown', 'click the "Pine" Option in the Default Context'], 'Wood Pine'],
  [['ensure the "Isle" Dropdown is "Skye"']],
  [
    [
      'ensure the "Inks" Dropdown is "Red, Blue"',
      'select "Green" from the "Inks" Dropdown',
      'ensure the "Inks" Dropdown is "Red, Blue, Green"',
    ],
    'Inks Red,Blue,Green',
  ],
  [
    [
      'click the "Moor" Dropdown',
      `ensure the "Moor" Dropdown's options are "Exmoor" and "Dartmoor"`,
      'select "Dartmoor" from the "Moor" Dropdown',
    ],
    'Moor Dartmoor',
  ],
  // The page draws none while it is shut, so there is no telling them.
  [[`ensure the "Lake" Dropdown's options do not contain "Garda"`], /cannot tell the options/],
];

test('a drop-down is one, holds what is chosen and is chosen from, whichever way a library draws it', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  for (const way of ['test', 'session'])
    for (const [lines, want] of LINES) {
      const page = await browser.newPage();
      await page.setContent(PAGE);
      const host = driverHost(new BrowserDriver(page, { timeout: 2000 }), process.cwd());
      const run = (line: string) =>
        withScope('test', 'lists', () =>
          way === 'test'
            ? runSentence(page, line, { timeout: 2000 })
            : runOnDriver(host, line, { timeout: 2000 }),
        );
      const said = `${way}: ${lines.join(' / ')}`;
      try {
        for (const line of lines) await run(line);
        assert.ok(!(want instanceof RegExp), `${said}: it passed`);
        assert.equal(await page.title(), want ?? 'Lists', said);
      } catch (e) {
        if (!(want instanceof RegExp)) throw new Error(`${said}: ${(e as Error).message}`, { cause: e });
        const { message, possibleCause } = e as PbError;
        assert.match(`${message} ${possibleCause}`, want, said);
      }
      await page.close();
    }
});
