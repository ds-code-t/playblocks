// A row is pressed, and taken hold of, where nothing that stands in it takes the press for itself: not on a label,
// which would tick its box, nor on a button, a link or a field, in a table and in a grid drawn with no table. What is
// dragged is taken hold of and let go where a press would go, goes there in several moves, and moves nothing else
// into sight. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

/** What stands in the middle cell of each row, and would take the press. */
const IN_THE_WAY: Record<string, string> = {
  'a label round its box': '<label class="all"><input type="checkbox">Active</label>',
  'a switch and its label beside it':
    '<input type="checkbox" role="switch" id="s-ID" style="width:9px"><label class="all" for="s-ID">Active</label>',
  'a button': '<button class="all">Delete</button>',
  'a link': '<a class="all" href="#there">Open</a>',
  'a drop-down': '<select class="all"><option>Admin</option><option>User</option></select>',
};
/** What each row and what stands in it hears, by the row's name. */
const SCRIPT = `<script>const log = [];
  const at = (e) => e.target.closest('.row').id;
  for (const r of document.querySelectorAll('.row')) {
    r.onclick = (e) => log.push('press ' + at(e));
    r.ondblclick = (e) => log.push('double ' + at(e));
    r.ondragstart = (e) => { log.push('take ' + e.target.id); e.dataTransfer.setData('text', r.id); };
    r.ondragover = (e) => e.preventDefault();
    r.ondrop = (e) => { e.preventDefault(); log.push('drop ' + e.dataTransfer.getData('text') + ' on ' + at(e)); };
    for (const x of r.querySelectorAll('.all')) x.onclick = (e) => log.push('TAKEN ' + e.target.tagName);
  }
</script>`;
const STYLE = `<style>.all { display: block; width: 100%; height: 28px; box-sizing: border-box; }
  td, .cell { width: 120px; height: 30px; padding: 0 } .grid .row { display: flex; width: 360px }</style>`;
const NAMES = ['Ada', 'Bo'];
const table = (inside: string) =>
  `<table>${NAMES.map(
    (n) =>
      `<tr class="row" id="${n}" draggable="true"><td>${n}</td><td>${inside.replaceAll('ID', n)}</td><td>Rome</td></tr>`,
  ).join('')}</table>`;
const grid = (inside: string) =>
  `<div role="grid" class="grid">${NAMES.map(
    (n) =>
      `<div role="row" class="row" id="${n}" draggable="true">${[n, inside.replaceAll('ID', n), 'Rome']
        .map((x) => `<div role="gridcell" class="cell">${x}</div>`)
        .join('')}</div>`,
  ).join('')}</div>`;

const LINES: [line: string, heard: string][] = [
  ['click the 1st Row', 'press Ada'],
  ['click the Row containing "Bo"', 'press Bo'],
  ['double-click the 2nd Row', 'press Bo, press Bo, double Bo'],
  ['drag the 1st Row to the 2nd Row', 'take Ada, drop Ada on Bo'],
];

/** A list that is dragged by hand: no item by its button, and none by one move alone, as the libraries for it have it. */
const BY_HAND = `<style>li { list-style: none; width: 300px; height: 30px; text-align: center; position: relative }
  li span { position: absolute; left: 0 }</style>
  <ul>${['Ada', 'Bo', 'Cy'].map((n) => `<li><span>${n}</span><button>Edit</button></li>`).join('')}</ul>
  <script>const log = [];
    const on = (e) => e.target.closest('li')?.querySelector('span').textContent;
    let held, moves;
    onmousedown = (e) => { held = e.target.closest('button') ? undefined : on(e); moves = 0; };
    onmousemove = () => moves++;
    onmouseup = (e) => { if (held && moves > 3) log.push(held + ' to ' + on(e)); };
  </script>`;
/** Titles in a box that cuts the last of them off at its edge, moved along with rows this page has not drawn. */
const CUT = `<div id="head" style="width:280px;overflow:hidden"><table style="table-layout:fixed;width:300px"><tr>
  ${['Name', 'Town', 'Age'].map((n) => `<th draggable="true" id="${n}" style="width:100px">${n}</th>`).join('')}</tr></table></div>
  <script>const log = [];
    head.onscroll = () => log.push('the head moved');
    for (const x of document.querySelectorAll('th')) {
      x.ondragstart = (e) => e.dataTransfer.setData('text', x.id);
      x.ondragover = (e) => e.preventDefault();
      x.ondrop = (e) => log.push(e.dataTransfer.getData('text') + ' on ' + x.id);
    }
  </script>`;

/** Each page, with what it is, and the lines it is asked. */
const PAGES: [what: string, html: string, lines: [line: string, heard: string][]][] = [
  ...Object.entries(IN_THE_WAY).flatMap(([what, inside]): typeof PAGES =>
    [table, grid].map((drawn) => [`${what} in a ${drawn.name}`, `${STYLE}${drawn(inside)}${SCRIPT}`, LINES]),
  ),
  [
    'a list dragged by hand',
    BY_HAND,
    [['drag the Item containing "Ada" to the Item containing "Cy"', 'Ada to Cy']],
  ],
  [
    'titles cut off',
    CUT,
    [
      ['drag the "Age" Column Header to the "Town" Column Header', 'Age on Town'],
      ['drag the "Name" Column Header to the "Age" Column Header', 'Name on Age'],
    ],
  ],
];

for (const how of ['page', 'session'] as const)
  test(`a thing is pressed and dragged by what is free of it (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const wrong: string[] = [];
    for (const [what, html, lines] of PAGES)
      for (const [line, heard] of lines) {
        await page.goto('about:blank');
        await page.setContent(html);
        const host = driverHost(new BrowserDriver(page), process.cwd(), page);
        const failed = await withScope('test', 'rows', async () =>
          (how === 'page'
            ? runSentence(page, line, { timeout: 2000 })
            : runOnDriver(host, line, { timeout: 2000 })
          ).then(
            () => '',
            (e: Error) => `: ${e.message}`,
          ),
        );
        const log = ((await page.evaluate('log')) as string[]).join(', ');
        const ticked = await page.locator(':checked:not(option)').count();
        if (log !== heard || ticked || failed)
          wrong.push(`${line}, ${what}: heard "${log}", ${ticked} ticked${failed}`);
      }
    assert.deepEqual(wrong, []);
  });
