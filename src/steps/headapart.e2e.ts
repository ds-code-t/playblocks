// A table whose titles stay while its rows scroll under them, drawn as two: the titles in a box that cuts
// them off, which the page's script moves along with the rows. Each cell is called by its title, also where
// that title is out of sight at the moment, and a title is reached as a person reaches it. The browser shows
// its scrollbars, as in a window a person watches, and a head may hold more than its titles, as the grids of
// the libraries do. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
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

/**
 * Such a table: what its head holds beside the titles, what its rows' table begins with, what is round that,
 * and how the page's script moves the head along.
 */
const grid = ({
  head = '',
  first = `<tbody>${measure}`,
  attrs = '',
  round = (rows: string) => rows,
  along = 'titles.scrollLeft = scrollLeft',
} = {}) =>
  `<style>table { table-layout: fixed; width: 800px; border-collapse: collapse } td, th { padding: 4px; text-align: left }</style>
<div style="width:400px"><div id="titles" style="overflow:hidden"><table>${cols}<thead><tr>${titles}</tr>${head}</thead></table></div>
<div id="rows" style="height:120px;overflow:auto" onscroll="${along}">${round(
    `<table ${attrs}>${cols}${first}${Array.from({ length: 12 }, (_, i) => `<tr>${TITLES.map((t) => `<td>${t}-${i + 1}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
  )}</div></div><p id="told"></p>`;

const GRIDS: Record<string, string> = {
  'titles alone': grid(),
  'a head moved by its style': grid({
    along: "titles.firstElementChild.style.transform = 'translateX(' + -scrollLeft + 'px)'",
  }),
  // How far its rows go is told in their own pixels, not in those they are drawn in.
  'a grid drawn larger': `<div style="zoom:1.5">${grid()}</div>`,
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

/** Whether each title stands over its own column, but for what a scrollbar is wide. */
const together = () => {
  const [head, rows] = [...document.querySelectorAll('table')].map((t) => t.getBoundingClientRect().left);
  return Math.abs(head! - rows!) <= 20;
};

/** A page, and what a line gives on it: on the page as a test does it, or on a live session. */
async function opened(t: TestContext, how: 'page' | 'session') {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const driver = new BrowserDriver(page);
  data.set('v', undefined);
  const gives = (line: string) =>
    withScope('test', 'apart', async () => {
      await (how === 'page'
        ? runSentence(page, line, { timeout: 700 })
        : runOnDriver(driverHost(driver, process.cwd(), page), line, { timeout: 700 }));
      return / as "v"/.test(line) ? resolve('{{v}}') : 'done';
    }).catch((e: PbError) => e.message);
  return { page, gives };
}

for (const how of ['page', 'session'] as const) {
  test(`a cell is called by a title that stands in a table of its own (${how})`, async (t) => {
    const { page, gives } = await opened(t, how);
    const wrong: string[] = [];
    for (const [kind, html] of Object.entries(GRIDS)) {
      const plain = kind === 'titles alone';
      // At 60 a title is cut at each edge, its middle in sight; at 100 `Score` shows a little of itself; at 240
      // the letters of `Town` are all beyond the page's edge.
      const cut = plain ? [60, 240] : /^(fields|a head)/.test(kind) ? [100, 240] : [];
      for (const x of [0, ...cut, 400])
        for (const title of plain ? TITLES : ['Town', 'Score']) {
          await page.setContent(html);
          await page.locator('#rows').evaluate((e, x) => (e.scrollLeft = x), x);
          await page.waitForFunction(together);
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
          if (!(await page.evaluate(together)))
            wrong.push(`${kind}, scrolled by ${x}, ${title}: the head went another way than its rows`);
          if (kind.startsWith('fields') && (await page.locator(`#by${title}`).inputValue()) !== 'Bo')
            wrong.push(`${kind}, scrolled by ${x}: nothing in the field to filter ${title} by`);
        }
    }
    assert.deepEqual(wrong, []);
  });

  test(`a table of fields is none over the next one, and a cell's title is one of its own table (${how})`, async (t) => {
    const { page, gives } = await opened(t, how);
    const rights = (name: string) =>
      `<h3>${name}</h3><table aria-label="${name}"><thead><tr><th>Who</th><th>Write</th></tr></thead><tbody>${['Ada', 'Bo'].map((who) => `<tr><th scope="row">${who}</th><td><input type="checkbox" onclick="told.textContent += '${name} ${who}'"></td></tr>`).join('')}</tbody></table>`;
    const order =
      '<table aria-label="Order"><tr><th>Item</th><th>Qty</th></tr><tr><td><input></td><td><input></td></tr></table><table><tr><td>Sum</td><td>3</td></tr></table>';
    await page.setContent(`${rights('Files')}${rights('Mail')}${order}<p id="told"></p>`);
    assert.equal(await gives('click the Checkbox in the 1st "Write" Cell'), 'done');
    assert.equal(await page.locator('#told').textContent(), 'Files Ada');
    assert.equal(await gives('save the "Write" Cells\' count as "v"'), 4);
    assert.match(
      String(await gives('in the "Files" Table, ensure no "Write" Cell exists')),
      /holds for 2 of 2/,
    );
    assert.match(
      String(await gives('in the "Order" Table, ensure no "Qty" Cell exists')),
      /holds for 1 of 1/,
    );
    await page.setContent(
      '<table><tr><th>Item</th><th>Price</th></tr><tr><td>Tea</td><td>3</td></tr></table><table><tr><th>Who</th><th>Town</th></tr><tr><td>Ada</td><td>Rome</td></tr></table>',
    );
    assert.equal(await gives('save (a Column Header of the Cell containing "Rome") text as "v"'), 'Town');
  });

  test(`words that stand in no sight at the page's edge name nothing, in a title too (${how})`, async (t) => {
    const { page, gives } = await opened(t, how);
    const rows = ['Rome', 'Oslo'].map((town, i) => `<tr><td>${town}</td><td>${i}</td></tr>`).join('');
    const head = (style = '') => `<tr><th ${style}>Town</th><th>Age</th></tr>`;
    const box = (what: string, how: string) =>
      `<div style="width:200px;margin-left:10px;overflow:${how}"><table>${what}</table></div>`;
    for (const [what, html, line] of [
      [
        'a table that begins left of the page',
        `<table style="margin-left:-100px">${head()}${rows}</table>`,
        'ensure no "Town" Cell exists',
      ],
      [
        'a title with a picture in the place of its words',
        box(head('style="text-indent:-999px"'), 'hidden') + box(rows, 'auto'),
        'ensure no "Town" Cell exists',
      ],
      [
        'a heading that a box cuts off',
        '<div style="overflow:hidden;width:300px"><h1 style="margin-left:-300px;width:400px">Brand</h1></div>',
        'ensure no Text containing "Brand" exists',
      ],
    ] as const) {
      await page.setContent(
        `<style>body { margin: 0 } table { table-layout: fixed; width: 320px } th { text-align: left }</style>${html}`,
      );
      assert.equal(await gives(line), 'done', what);
    }
  });
}
