// A table whose titles stay while its rows scroll under them, drawn as two: the titles in a box that cuts
// them off, which the page's script moves along with the rows. Each cell is called by its title, also where
// that title is out of sight at the moment, and a title is reached as a person reaches it. The browser shows
// its scrollbars, as in a window a person watches, and a head may hold more than its titles, as the grids of
// the libraries do. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import type { PbError } from '../registry/index.ts';
import { resolve } from '../template/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const TITLES = ['Name', 'Town', 'Age', 'Plan', 'Score'];
const cols = `<colgroup>${TITLES.map(() => '<col style="width:160px">').join('')}</colgroup>`;
const titles = TITLES.map((t) => `<th onclick="told.textContent = this.textContent">${t}</th>`).join('');
const measure = `<tr aria-hidden="true" style="height:0">${'<th style="height:0;padding:0"><div style="height:0;overflow:hidden">&nbsp;</div></th>'.repeat(5)}</tr>`;
const undrawn = `<tr style="display:none">${'<td></td>'.repeat(7)}</tr>`;

/** Such a table: what its head holds beside the titles, what its rows' table begins with, and what is round that. */
const grid = ({ head = '', first = `<tbody>${measure}`, attrs = '', round = (rows: string) => rows } = {}) =>
  `<style>table { table-layout: fixed; width: 800px; border-collapse: collapse } td, th { padding: 4px }</style>
<div style="width:400px"><div id="titles" style="overflow:hidden"><table>${cols}<thead><tr>${titles}</tr>${head}</thead></table></div>
<div id="rows" style="height:120px;overflow:auto" onscroll="titles.scrollLeft = scrollLeft">${round(
    `<table ${attrs}>${cols}${first}${Array.from({ length: 12 }, (_, i) => `<tr>${TITLES.map((t) => `<td>${t}-${i + 1}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
  )}</div></div><p id="told"></p>`;

const GRIDS: Record<string, string> = {
  'titles alone': grid(),
  // Only where the browser shows one is there a title over the scrollbar.
  'a title over the scrollbar': `${grid()}<script>
    const bar = rows.offsetWidth - rows.clientWidth;
    titles.querySelector('table').style.width = 800 + bar + 'px';
    titles.querySelector('tr').insertAdjacentHTML('beforeend', '<th style="padding:0"></th>');
  </script>`,
  'fields to filter by': grid({
    head: `<tr>${TITLES.map((t) => `<td><input id="by${t}" style="width:80px"></td>`).join('')}</tr>`,
  }),
  'rows that are not drawn, in an element that says it is a grid': grid({
    head: undrawn,
    first: `<tbody>${undrawn}`,
    attrs: 'role="presentation"',
    round: (rows) => `<div role="grid">${rows}</div>`,
  }),
  'its titles once more, behind it': grid({
    first: `<thead><tr>${titles}</tr></thead><tbody>`,
    attrs: 'style="margin-top:-26.5px"',
  }),
};

for (const how of ['page', 'session'] as const)
  test(`a cell is called by a title that stands in a table of its own (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
      ignoreDefaultArgs: ['--hide-scrollbars'],
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const driver = new BrowserDriver(page);
    const wrong: string[] = [];
    const gives = (line: string) =>
      withScope('test', 'apart', async () => {
        await (how === 'page'
          ? runSentence(page, line, { timeout: 700 })
          : runOnDriver(driverHost(driver, process.cwd(), page), line, { timeout: 700 }));
        return / as "v"/.test(line) ? resolve('{{v}}') : 'done';
      }).catch((e: PbError) => e.message);
    data.set('v', undefined);
    for (const [kind, html] of Object.entries(GRIDS)) {
      const plain = kind === 'titles alone';
      for (const x of plain ? [0, 200, 400] : [0, 400])
        for (const title of plain ? TITLES : ['Town', 'Score']) {
          await page.setContent(html);
          const end = await page.locator('#rows').evaluate((e, x) => ((e.scrollLeft = x), e.scrollLeft), x);
          await page.waitForFunction((x) => document.querySelector('#titles')!.scrollLeft === x, end);
          const lines: [string, unknown][] = [
            [`save the 3rd "${title}" Cell text as "v"`, `${title}-3`],
            [`save the "${title}" Cells' count as "v"`, 12],
            [`in the Row containing "Name-9", save the "${title}" Cell text as "v"`, `${title}-9`],
            [`if no "${title}" Cell exists, save "none" as "v", else save "some" as "v"`, 'some'],
            [`save (the Column Header of the Cell containing "${title}-9") text as "v"`, title],
            [`click the "${title}" Column Header`, 'done'],
          ];
          if (kind.startsWith('fields')) lines.push([`enter "Bo" into the "${title}" Header Filter`, 'done']);
          for (const [line, want] of lines) {
            const got = await gives(line);
            if (got !== want) wrong.push(`${kind}, scrolled by ${x}, ${line}: ${got}`);
          }
          const told = await page.locator('#told').textContent();
          if (told !== title)
            wrong.push(`${kind}, scrolled by ${x}, the title pressed: ${told}, not ${title}`);
          if (kind.startsWith('fields') && (await page.locator(`#by${title}`).inputValue()) !== 'Bo')
            wrong.push(`${kind}, scrolled by ${x}: nothing in the field to filter ${title} by`);
        }
    }
    assert.deepEqual(wrong, []);
  });
