// A table whose titles stay while its rows scroll under them, drawn as two: the titles in a box that cuts
// them off, which the page's script moves along with the rows. Each cell is called by its title, also where
// that title is out of sight at the moment, and a title is reached as a person reaches it. The browser shows
// its scrollbars, as in a window a person watches, and a head may hold more than its titles, or be drawn another
// way, as the grids of the libraries do. So with the columns that stay while the others scroll under them, and
// with rows that a grid moves by a style. On a page and on a live session alike.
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
const titlesOf = (more = '') =>
  TITLES.map((t) => `<th onclick="told.textContent = this.textContent">${t}${more}</th>`).join('');
const titles = titlesOf();
const measure = `<tr aria-hidden="true" style="height:0">${'<th style="height:0;padding:0"><div style="height:0;overflow:hidden">&nbsp;</div></th>'.repeat(5)}</tr>`;
const undrawn = `<tr style="display:none">${'<td></td>'.repeat(7)}</tr>`;
const lineOf = (cell: (t: string, i: number) => string) =>
  Array.from({ length: 12 }, (_, i) => `<tr>${TITLES.map((t) => cell(t, i + 1)).join('')}</tr>`).join('');
const lines = lineOf((t, i) => `<td>${t}-${i}</td>`);
const STYLE =
  '<style>table { table-layout: fixed; width: 800px; border-collapse: collapse } td, th { padding: 4px; text-align: left }</style>';

/**
 * Such a table: what its titles and its head hold beside them, how the head's box treats what overflows it, what
 * its rows' table begins with, what is round that, what follows it, and how the page's script moves the head along.
 */
const grid = ({
  title = '',
  head = '',
  still = 'hidden',
  after = '',
  first = `<tbody>${measure}`,
  attrs = '',
  round = (rows: string) => rows,
  along = 'titles.scrollLeft = scrollLeft',
} = {}) =>
  `${STYLE}<div style="width:400px"><div id="titles" style="overflow:${still}"><table>${cols}<thead><tr>${titlesOf(title)}</tr>${head}</thead></table></div>
<div id="rows" style="height:120px;overflow:auto" onscroll="${along}">${round(
    `<table ${attrs}>${cols}${first}${lines}</tbody></table>`,
  )}</div>${after}</div><p id="told"></p>`;
/** A line of totals, in a table of its own under the rows; and one kept in theirs, in front of them, for its width alone. */
const total = (tag: string) =>
  `<div style="overflow:hidden"><table>${cols}<tr>${TITLES.map((t) => `<${tag}>sum ${t}</${tag}>`).join('')}</tr></table></div>`;
const foot = `<tfoot>${measure.replace(' aria-hidden="true"', '')}</tfoot><tbody>`;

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
  'a foot in front of the rows, and totals under them': grid({ first: foot, after: total('th') }),
  'a line of values under them': grid({ after: total('td') }),
  'a button beside the words of a title': grid({
    title: ' <button type="button" style="float:right;width:20px;height:16px"></button>',
  }),
  'a head that keeps the room of the scrollbar': grid({ still: 'hidden scroll' }),
  'titles in a box of the grid their rows are in': `<style>[role=row] { display: flex; width: 800px } [role=row] > * { flex: none; box-sizing: border-box; width: 160px; padding: 4px }</style>
    <div role="grid" style="width:400px"><div id="titles" style="overflow:hidden"><div role="row">${TITLES.map((t) => `<div role="columnheader" onclick="told.textContent = this.textContent">${t}</div>`).join('')}</div></div>
    <div id="rows" style="height:120px;overflow:auto" onscroll="titles.scrollLeft = scrollLeft">${Array.from({ length: 12 }, (_, i) => `<div role="row">${TITLES.map((t) => `<div role="gridcell">${t}-${i + 1}</div>`).join('')}</div>`).join('')}</div></div><p id="told"></p>`,
  'titles drawn over the rows by a table after them': `${STYLE}<div style="position:relative;width:400px">
    <div id="rows" style="height:146px;overflow:auto" onscroll="titles.scrollLeft = scrollLeft"><table>${cols}<thead style="visibility:hidden"><tr>${titles}</tr></thead><tbody>${lines}</tbody></table></div>
    <div id="titles" style="position:absolute;left:0;top:0;width:380px;overflow:hidden;background:white"><table>${cols}<thead><tr>${titles}</tr></thead></table></div></div><p id="told"></p>`,
};

/**
 * Such a table whose first column stays, in tables of its own over it: `how` the table itself holds that column.
 * Each of its cells is pressed on its button.
 */
const stuck = (how: 'shown' | 'hidden' | 'left out') => {
  const go = (i: number) =>
    `<button type="button" onclick="told.textContent = this.closest('tr').textContent">Go ${i}</button>`;
  const first = (html: string) =>
    how === 'left out' ? '' : how === 'shown' ? html : html.replace('>', ' style="visibility:hidden">');
  const [name, ...rest] = [...titles.matchAll(/<th.*?<\/th>/g)].map(String);
  const row = (i: number) => `<td>Name-${i} ${go(i)}</td>`;
  const own = how === 'left out' ? 'width:640px' : '';
  const of = (table: string) => (how === 'left out' ? table.replace('<col style="width:160px">', '') : table);
  const over = 'position:absolute;left:0;width:160px;overflow:hidden;background:white';
  return `${STYLE}<style>tr { height: 30px }</style><div style="position:relative;width:400px${how === 'left out' ? ';padding-left:160px;box-sizing:border-box' : ''}">
    <div id="titles" style="overflow:hidden">${of(`<table style="${own}">${cols}<tr>${first(name!)}${rest.join('')}</tr></table>`)}</div>
    <div id="rows" style="height:120px;overflow:auto" onscroll="titles.scrollLeft = scrollLeft; stays.scrollTop = scrollTop">${of(`<table style="${own}">${cols}${lineOf((t, i) => (t === 'Name' ? first(row(i)) : `<td>${t}-${i}</td>`))}</table>`)}</div>
    <div style="${over};top:0"><table style="width:160px"><tr>${name}</tr></table></div>
    <div id="stays" style="${over};top:30px;height:104px"><table style="width:160px">${Array.from({ length: 12 }, (_, i) => `<tr>${row(i + 1)}</tr>`).join('')}</table></div></div><p id="told"></p>`;
};

/** A grid that moves its rows by a style as it sorts them, and leaves them in the page where they first came. */
const moved = `<style>[role=row] { display: flex; width: 320px; height: 24px } [role=row] > * { width: 160px }</style>
  <div role="grid"><div role="row" aria-rowindex="1"><div role="columnheader" onclick="sorted()">Name</div><div role="columnheader">Town</div></div>
  <div id="all" style="position:relative;height:300px"></div></div><p id="told"></p><script>
    const names = ['Dora', 'Ada', 'Cleo', 'Bo'];
    all.innerHTML = names.map((n) => '<div role="row" style="position:absolute;transition:transform .3s"><div role="gridcell">' + n + '</div><div role="gridcell" onclick="told.textContent = this.textContent">of ' + n + '</div></div>').join('');
    const place = (order) => order.forEach((n, i) => {
      const row = all.children[names.indexOf(n)];
      row.style.transform = 'translateY(' + i * 24 + 'px)';
      row.setAttribute('aria-rowindex', i + 2);
    });
    const sorted = () => place([...names].sort());
    place(names);
  </script>`;

/** Whether each title stands over its own column, but for what a scrollbar is wide. */
const together = () => {
  const cells = [
    ...document.querySelectorAll('#titles th, #titles [role=columnheader], #rows td, #rows [role=gridcell]'),
  ];
  const [head, rows] = ['Town', 'Town-1'].map(
    (t) => cells.find((c) => c.textContent!.trim() === t)!.getBoundingClientRect().left,
  );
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
      const button = kind.startsWith('a button');
      // At 60 a title is cut at each edge, its middle in sight; at 100 `Score` shows a little of itself; at 240
      // the letters of `Town` are all beyond the page's edge, and beside a button at 200, where its middle shows.
      const cut = plain ? [60, 240] : button ? [200, 240] : /^(fields|a head)/.test(kind) ? [100, 240] : [];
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
          if (button) lines.splice(5, 0, [`hover over the "${title}" Column Header`, 'done']);
          if (kind.startsWith('fields')) lines.push([`enter "Bo" into the "${title}" Header Filter`, 'done']);
          for (const [line, want] of lines) {
            const got = await gives(line);
            if (got !== want) wrong.push(`${kind}, scrolled by ${x}, ${line}: ${got}`);
          }
          const told = (await page.locator('#told').textContent())?.trim();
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

  test(`a column that stays in tables of its own goes with its rows, and is there once (${how})`, async (t) => {
    const { page, gives } = await opened(t, how);
    for (const own of ['shown', 'hidden', 'left out'] as const)
      for (const x of [0, 240]) {
        const at = `${own}, scrolled by ${x}`;
        const pressed = async (line: string) => {
          assert.equal(await gives(line), 'done', `${at}, ${line}`);
          const inLine = () => {
            const [a, b] = ['rows', 'stays'].map((id) => document.getElementById(id)!.scrollTop);
            return a === b;
          };
          assert.ok(await page.evaluate(inLine), `${at}, ${line}: the column went another way than its rows`);
          return page.locator('#told').textContent();
        };
        await page.setContent(stuck(own));
        await page.locator('#rows').evaluate((e, x) => (e.scrollLeft = x), x);
        await page.waitForFunction(together);
        assert.equal(await gives('save the "Name" Cells\' count as "v"'), 12, at);
        assert.match(String(await gives('ensure no Cell contains "Name-11"')), /holds for 1 of/, at);
        assert.equal(await pressed('click the "Name" Column Header'), 'Name', at);
        assert.equal(await pressed('click the "Go 11" Button'), 'Name-11 Go 11', at);
        // The row that holds the rest says the name too, where the table does.
        if (own === 'shown') {
          assert.equal(
            await gives('save the "Town" Cell text in the Row containing "Name-7" as "v"'),
            'Town-7',
            at,
          );
          assert.match(
            (await pressed('click the Button in the Row containing "Town-3"'))!,
            /^Name-3 Go 3/,
            at,
          );
        }
      }
  });

  test(`a place among rows that a style moves is the one a person sees (${how})`, async (t) => {
    const { page, gives } = await opened(t, how);
    await page.setContent(moved);
    assert.equal(await gives('save the 3rd "Name" Cell text as "v"'), 'Cleo');
    assert.equal(await gives('click the "Name" Column Header'), 'done');
    assert.equal(await gives('save the 1st "Name" Cell text as "v"'), 'Ada', 'also on their way');
    assert.equal(await gives('save the last "Name" Cell text as "v"'), 'Dora');
    assert.equal(await gives('click the "Town" Cell in the 3rd Row'), 'done');
    assert.equal(await page.locator('#told').textContent(), 'of Bo', 'the 1st Row is that of the titles');
    assert.equal(await gives('click the 3rd "Town" Cell'), 'done');
    assert.equal(await page.locator('#told').textContent(), 'of Cleo');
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
