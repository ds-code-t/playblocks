// A drop-down the page draws round its text box is one Dropdown: called by the box's label, holding the
// words drawn as chosen, pressed where it is drawn, and chosen from as a person does, in a test and on a
// session. Its list may be drawn at the end of the page, a few options at a time, beside one of no size
// that only a screen reader is told, or be named by nothing; its text box may be out of sight and hold what
// is chosen, with a list of the browser's own beside it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { withScope } from '../data/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import type { PbError } from '../registry/index.ts';
import { chooseOn, driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<!doctype html><title>Lists</title><style>
  body { margin: 20px; font: 14px/20px sans-serif; } label { display: block; margin-top: 8px; }
  .ant-select, .box { position: relative; width: 260px; border: 1px solid #888; padding: 4px 10px; cursor: pointer; }
  .far input { position: absolute; inset: 4px 10px; width: 238px; opacity: 0; z-index: 0; }
  .far .said { position: relative; z-index: 1; display: block; height: 20px; }
  .near { display: grid; } .near > * { grid-area: 1 / 1; } .near .said { z-index: 0; }
  .near input { width: 4px; border: 0; padding: 0; outline: 0; background: none; z-index: 1; }
  .many .tag { display: inline-block; background: #ddd; padding: 0 4px; margin-right: 4px; }
  .many .cross { display: inline-block; width: 12px; height: 12px; margin-left: 4px; background: #a00; }
  .many input { width: 6px; opacity: 0; border: 0; padding: 0; }
  .away { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); }
  .wipe { position: absolute; left: 130px; top: 6px; width: 16px; height: 16px; }
  .box .tag { display: inline-block; height: 20px; padding: 0 20px 0 100px; margin-right: 4px; position: relative; background: #ddd; }
  .list { position: absolute; z-index: 5; width: 260px; background: #fff; border: 1px solid #888; }
  .window { height: 100px; overflow: hidden; } .row { height: 20px; } .none { width: 0; height: 0; overflow: hidden; }
</style>
<main>
  <label for="city">City</label>
  <div class="ant-select far" id="City"><input id="city" role="combobox" readonly aria-expanded="false" aria-controls="l-City"><span class="said"></span></div>
  <label for="town">Town</label>
  <div class="ant-select near" id="Town"><span class="said"></span><input id="town" role="combobox" aria-expanded="false" aria-controls="l-Town"></div>
  <label for="tags">Tags</label>
  <div class="ant-select many" id="Tags"><span class="said"></span><input id="tags" role="combobox" readonly aria-expanded="false" aria-controls="l-Tags"></div>
  <label for="year">Year</label>
  <div class="ant-select far" id="Year"><input id="year" role="combobox" readonly aria-expanded="false" aria-controls="l-Year"><span class="said"></span></div>
  <label id="size-l">Size</label>
  <div id="size" role="combobox" tabindex="0" aria-expanded="false" aria-labelledby="size-l" onclick="sizes.hidden = false; ariaExpanded = 'true'">Small</div>
  <ul id="sizes" role="listbox" hidden onclick="told('Size', event.target.textContent)"><li role="option">Small</li><li role="option">Rome</li></ul>
  <label for="shelf">Shelf</label>
  <div class="box" id="Shelf"><div class="away"><input id="shelf" type="text" readonly aria-haspopup="listbox"></div><div class="away"><select tabindex="-1"><option selected></option></select></div><span class="said"></span><svg class="wipe" onclick="event.stopPropagation(); told('Shelf', 'wiped')"></svg></div>
  <label for="inks">Inks</label>
  <div class="box" id="Inks"><div class="away"><input id="inks" type="text" role="combobox" readonly></div><span class="said"></span></div>
  <div><b>Port</b> <div class="ant-select far" id="Port"><span class="away">Cork</span><div><input role="combobox" readonly><span class="said"></span></div></div></div>
  <label for="search">Search</label> <span style="position: relative"><input id="search" role="combobox" aria-expanded="false"><i style="position: absolute; right: 6px; top: 0">12 found</i></span>
  <label for="ferry">Ferry</label>
  <div class="box far" id="Ferry"><input id="ferry" role="combobox" style="opacity: 1; background: none; border: 0; padding: 0"><span class="said selection-item">Bergen</span></div>
  <label for="off">Off</label>
  <div class="box" id="Off" aria-disabled="true"><input id="off" role="combobox" disabled style="visibility: hidden; position: absolute; width: 4px"><span>Idle</span></div>
</main>
<ul role="listbox" aria-label="Shown"><li role="option" onclick="told('Shown', 'Rome')">Rome</li></ul>
<script>
  const has = { City: ['Oslo', 'Rome', 'Paris'], Town: ['Bath', 'Rome', 'York'], Tags: ['Red', 'Blue', 'Green'],
    Year: Array.from({ length: 120 }, (_, i) => String(1900 + i)), Shelf: ['Oak', 'Pine', 'Rome'], Inks: ['Red', 'Blue', 'Green'], Port: ['Cork', 'Bari'] };
  const chosen = { City: ['Oslo'], Town: [], Tags: ['Red', 'Blue'], Year: ['1950'], Shelf: ['Oak'], Inks: ['Red'], Port: ['Cork'] };
  const many = (name) => name === 'Tags' || name === 'Inks';
  const told = (name, v) => { document.title = name + ' ' + v; };
  const draw = (name) => {
    const said = document.querySelector('#' + name + ' .said');
    said.classList.toggle('placeholder', !chosen[name].length);
    if (name === 'Shelf' || name === 'Inks') document.querySelector('#' + name + ' input').value = chosen[name].join(', ');
    if (name === 'Shelf') document.querySelector('#Shelf option').textContent = chosen.Shelf[0];
    if (name === 'Inks') said.innerHTML = chosen.Inks.map((t) => '<span class="tag"><span>' + t + '</span><svg class="wipe" onclick="event.stopPropagation(); told(\\'Inks\\', \\'crossed\\')"></svg></span>').join('');
    else if (name !== 'Tags') said.textContent = chosen[name][0] ?? 'Pick one';
    else said.innerHTML = chosen.Tags.map((t) => '<span class="tag"><span>' + t + '</span><i class="cross icon-remove"></i></span>').join('');
  };
  const shut = (name) => { document.getElementById('list-' + name)?.remove(); document.querySelector('#' + name + ' input').ariaExpanded = 'false'; };
  const open = (name) => {
    for (const n in has) shut(n);
    document.querySelector('#' + name + ' input').ariaExpanded = 'true';
    const list = document.createElement('div');
    list.id = 'list-' + name; list.className = 'list';
    const at = document.getElementById(name).getBoundingClientRect();
    list.style.left = at.left + 'px'; list.style.top = at.bottom + scrollY + 'px';
    const byRole = ['Town', 'Shelf', 'Inks'].includes(name);
    const row = (v) => '<div class="row ant-select-item-option"' + (byRole ? ' role="option"' : '') + '>' + v + '</div>';
    list.innerHTML = byRole ? '<div role="listbox" id="l-' + name + '">' + has[name].map(row).join('') + '</div>'
      : '<div role="listbox" class="none" id="l-' + name + '"><div role="option">' + has[name][0] + '</div><div role="option">' + has[name][1] + '</div></div><div class="window"><div style="position: relative; height: ' + has[name].length * 20 + 'px"><div class="rows" style="position: absolute; left: 0; right: 0"></div></div></div>';
    document.body.append(list);
    list.onclick = (e) => {
      const v = e.target.closest('.row')?.textContent;
      if (!v) return;
      chosen[name] = many(name) ? [...chosen[name], v] : [v];
      draw(name); told(name, chosen[name].join());
      if (!many(name)) shut(name);
    };
    const pane = list.querySelector('.window');
    if (!pane) return;
    const show = () => {
      const from = Math.floor(pane.scrollTop / 20);
      const rows = list.querySelector('.rows');
      rows.style.top = from * 20 + 'px';
      rows.innerHTML = has[name].slice(from, from + 6).map(row).join('');
    };
    pane.onwheel = (e) => { e.preventDefault(); pane.scrollTop += e.deltaY; };
    pane.onscroll = show;
    pane.scrollTop = has[name].indexOf(chosen[name][0]) * 20;
    show();
  };
  for (const name in has) {
    draw(name);
    document.getElementById(name).onclick = (e) => {
      if (e.target.closest('.cross')) return told(name, 'crossed');
      if (document.getElementById('list-' + name)) shut(name); else open(name);
    };
  }
</script>`;

/** Each on a fresh page: the lines, and what the page was told (its title), or how the last fails. */
const LINES: [string[], (string | RegExp)?][] = [
  [['ensure the "City" Dropdown is visible, then ensure it is "Oslo"']],
  [['ensure the "Oslo" Dropdown is visible, then ensure exactly 11 Dropdowns are visible']],
  [['ensure the "City" Field is "Oslo", then ensure the "City" Dropdown Selection is "Oslo"']],
  [['select "Rome" from the "City" Dropdown', 'ensure the "City" Dropdown is "Rome"'], 'City Rome'],
  [['set the "City" Dropdown to "Paris"'], 'City Paris'],
  [
    ['click the "City" Dropdown', 'ensure exactly 3 Options are visible', 'click the "Rome" Option'],
    'City Rome',
  ],
  [['click the "City" Dropdown', `ensure the "City" Dropdown's options are "Oslo" and "Rome" and "Paris"`]],
  [['select "Lima" from the "City" Dropdown'], /the list has no option "Lima".*Oslo.*Paris/],
  [['ensure the "Town" Dropdown is empty, then ensure the "Pick one" Dropdown is visible']],
  [['select "York" from the "Town" Dropdown', 'ensure the "Town" Dropdown is "York"'], 'Town York'],
  [['select "Rome" from the "Town" Dropdown'], 'Town Rome'],
  [['enter "Yo" into the "Town" Combobox', 'ensure the "Town" Combobox is "Yo"']],
  [
    ['ensure the "Tags" Dropdown is "Red, Blue"', 'select "Green" from the "Tags" Dropdown'],
    'Tags Red,Blue,Green',
  ],
  [
    [
      'ensure the "Shelf" Dropdown is "Oak"',
      'select "Rome" from the "Shelf" Dropdown',
      'ensure the "Shelf" Dropdown is "Rome"',
    ],
    'Shelf Rome',
  ],
  [
    [
      'ensure the "Inks" Dropdown is "Red"',
      'select "Green" from the "Inks" Dropdown',
      'ensure the "Inks" Dropdown is "Red, Green"',
    ],
    'Inks Red,Green',
  ],
  // Neither is a text box to a person, and a press goes to the words, not to the cross in the middle.
  [
    [
      'ensure no "Shelf" Textbox exists',
      'click the "Shelf" Dropdown',
      'click the "Pine" Option in the Default Context',
    ],
    'Shelf Pine',
  ],
  [['click the "Inks" Dropdown', 'click the "Blue" Option in the Default Context'], 'Inks Red,Blue'],
  // Words over a text box that is typed in are chosen where the page calls them so; "12 found" is not.
  [['ensure the "Ferry" Dropdown is "Bergen"']],
  [['ensure the "Off" Dropdown is disabled, then ensure it is "Idle"']],
  // Called by words beside it alone, with its words told once more to a screen reader.
  [['ensure the "Port" Dropdown is "Cork"', 'select "Bari" from the "Port" Dropdown'], 'Port Bari'],
  [['select "1903" from the "Year" Dropdown', 'select "2015" from the "Year" Dropdown'], 'Year 2015'],
  [
    [
      'ensure the "Search" Dropdown is empty',
      'set the "Search" Combobox to "x"',
      'ensure the "Search" Combobox is "x"',
    ],
  ],
];

test('a drop-down drawn round its text box is read and chosen from as one, in a test and on a session', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  registerCategory('Main Area', { css: 'main' });
  t.after(async () => {
    unregisterCategory('Main Area');
    await browser.close();
  });
  for (const way of ['test', 'session'])
    for (const [lines, want] of LINES) {
      const page = await browser.newPage();
      await page.setContent(PAGE);
      const host = driverHost(new BrowserDriver(page, { timeout: 1500 }), process.cwd());
      const run = (line: string) =>
        withScope('test', 'lists', () =>
          way === 'test'
            ? runSentence(page, line, { timeout: 1500 })
            : runOnDriver(host, line, { timeout: 1500 }),
        );
      const said = `${way}: ${lines.join(' / ')}`;
      try {
        for (const line of lines) await run(line);
        assert.ok(!(want instanceof RegExp), `${said}: it passed`);
        assert.equal(await page.title(), want ?? 'Lists', said);
      } catch (e) {
        if (!(want instanceof RegExp)) throw new Error(`${said}: ${(e as Error).message}`, { cause: e });
        const { message, candidates } = e as PbError;
        assert.match(`${message} ${candidates?.join(' ')}`, want, said);
      }
      await page.close();
    }
  // An agent's `select` on a ref goes the same way.
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const host = driverHost(new BrowserDriver(page, { timeout: 1500 }), process.cwd());
  const city = (await host.snap()).nodes.find((n) => n.name === 'City' && n.role === 'combobox')!;
  await chooseOn(host, city, ['Paris']);
  assert.equal(await page.title(), 'City Paris');
});
