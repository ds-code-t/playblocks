// A box that its page scrolls by its own script: its style lets nobody scroll it (`overflow: hidden`), and the
// page moves it at the wheel and draws a scrollbar on it. What it cuts off is there, and is brought into sight as
// a person brings it: by the wheel over it, with Shift held where the page asks for that to go sideways. A box
// that only cuts off keeps what is beyond its edge from everybody. And titles that stick to the edge of their box,
// one on the other, are reached by turning the box back to their column. On a page and on a live session alike.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import type { PbError } from '../registry/index.ts';
import { resolve } from '../template/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  page = await browser.newPage();
});
after(() => browser?.close());

const TITLES = ['Name', 'Town', 'Age', 'Plan', 'Score'];
const ROWS = 20;
const cols = `<colgroup>${TITLES.map(() => '<col style="width:160px">').join('')}</colgroup>`;
const line = (tag: string, cells: string[], attrs = '') =>
  `<tr>${cells.map((c) => `<${tag} ${attrs} onclick="told.textContent = this.textContent">${c}</${tag}>`).join('')}</tr>`;
const rows = Array.from({ length: ROWS }, (_, i) =>
  line(
    'td',
    TITLES.map((t) => `${t}-${i + 1}`),
  ),
).join('');
const style = `<style>
  table { table-layout: fixed; width: 800px; border-collapse: collapse } td, th { padding: 4px; height: 20px }
  #box { position: relative; width: 400px; height: 200px } #titles, #rows { overflow: hidden; width: 400px }
  #rows { height: 170px } .bar { position: absolute; background: #99a }
</style>`;
/** The page's own scrolling: `way` gives how far a turn of the wheel goes each way. */
const scrolls = (way: string) => `<script>{
  const draw = () => {
    const [w, h] = [rows.clientWidth / rows.scrollWidth, rows.clientHeight / rows.scrollHeight];
    across.style.cssText = 'height:6px; bottom:0; width:' + w * 400 + 'px; left:' + rows.scrollLeft * w + 'px';
    down.style.cssText = 'width:6px; right:0; height:' + h * 170 + 'px; top:' + (30 + rows.scrollTop * h) + 'px';
    titles.scrollLeft = rows.scrollLeft;
  };
  box.addEventListener('wheel', (e) => {
    const [x, y] = (${way})(e);
    rows.scrollLeft += x; rows.scrollTop += y;
    e.preventDefault();
  }, { passive: false });
  rows.onscroll = draw;
  draw();
}</script>`;
const grid = (bars: string) => `${style}<div id="box">
  <div id="titles"><table>${cols}<thead>${line('th', TITLES)}</thead></table></div>
  <div id="rows"><table>${cols}<tbody>${rows}</tbody></table></div>${bars}</div><p id="told"></p>`;
const BARS = '<div id="across" class="bar"></div><div id="down" class="bar"></div>';

const GRIDS: Record<string, string> = {
  'sideways with Shift':
    grid(BARS) + scrolls('(e) => e.shiftKey ? [e.deltaX || e.deltaY, 0] : [0, e.deltaY || e.deltaX]'),
  'sideways as the wheel says': grid(BARS) + scrolls('(e) => [e.deltaX, e.deltaY]'),
  'titles that stick to the edge, in a box as any': `${style}<div id="rows" style="overflow:auto"><table>${cols}
    <thead>${line('th', TITLES, 'style="position:sticky; left:0; top:0; background:#eee"')}</thead><tbody>${rows}</tbody></table></div><p id="told"></p>`,
};

for (const how of ['page', 'session'] as const) {
  const gives = (text: string) =>
    withScope('test', 'bars', async () => {
      await (how === 'page'
        ? runSentence(page, text, { timeout: 1500 })
        : runOnDriver(driverHost(new BrowserDriver(page), process.cwd(), page), text, { timeout: 1500 }));
      return / as "v"/.test(text) ? resolve('{{v}}') : page.locator('#told').textContent();
    }).catch((e: PbError) => e.message);

  test(`what a box its page scrolls itself cuts off is there, and is reached (${how})`, async () => {
    data.set('v', undefined);
    const wrong: string[] = [];
    for (const [kind, html] of Object.entries(GRIDS)) {
      await page.setContent(html);
      const lines: [string, unknown][] = [
        ...['Town', 'Score'].flatMap((t): [string, unknown][] => [
          [`save the "${t}" Cells' count as "v"`, ROWS],
          [`save the 3rd "${t}" Cell text as "v"`, `${t}-3`],
          [`if no "${t}" Cell exists, save "none" as "v", else save "some" as "v"`, 'some'],
          [`click the Cell that is "${t}-18"`, `${t}-18`],
        ]),
        // The box stands at its far end now.
        ...['Name', 'Score', 'Town'].map((t): [string, unknown] => [`click the "${t}" Column Header`, t]),
        ['click the Cell that is "Name-2"', 'Name-2'],
      ];
      for (const [text, want] of lines) {
        const got = await gives(text);
        if (got !== want) wrong.push(`${kind}: ${text}: ${got}`);
      }
      // Where a turn sideways went down instead, it is turned back.
      if (kind === 'sideways with Shift') {
        const at = () => page.locator('#rows').evaluate((e) => e.scrollTop);
        await page.locator('#rows').evaluate((e) => e.scrollTo(0, 100));
        await gives('click the "Score" Column Header');
        if ((await at()) !== 100) wrong.push(`${kind}: the rows went to ${await at()}`);
      }
    }
    assert.deepEqual(wrong, []);
  });

  test(`a box that only cuts off shows no more, whatever thin thing is drawn on it (${how})`, async () => {
    data.set('v', undefined);
    const drawn = (css: string, words = '') => grid(`<div class="bar" style="${css}">${words}</div>`);
    for (const html of [
      grid(''),
      // A line as long as the box, one that is thick, one in the middle, and one with words.
      drawn('height:6px; bottom:0; left:0; width:400px'),
      drawn('height:40px; bottom:0; left:0; width:200px'),
      drawn('height:6px; bottom:90px; left:0; width:200px'),
      drawn('height:14px; bottom:0; left:0; width:200px; font-size:10px', 'Half'),
      // One that goes along with what the box holds: the line under a tab.
      grid('').replace(
        '<div id="rows"><table>',
        '<div id="rows"><div style="position:relative; width:800px; height:100%"><i class="bar" style="height:3px; bottom:0; left:0; width:200px"></i><table>',
      ),
    ]) {
      await page.setContent(html);
      assert.equal(await gives(`save the "Score" Cells' count as "v"`), 0, html.slice(-160));
      assert.match(
        String(await gives('click the "Score" Column Header')),
        /outside the clipping box|^nothing matches/,
      );
    }
  });
}
