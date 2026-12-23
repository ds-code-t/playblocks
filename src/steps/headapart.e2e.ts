// A table whose titles stay while its rows scroll under them, drawn as two: the titles in a box that cuts
// them off, which the page's script moves along with the rows. Each cell is called by its title, also where
// that title is out of sight at the moment, and a title is reached as a person reaches it. On a page and on a
// live session alike.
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
const PAGE = `<style>table { table-layout: fixed; width: 800px; border-collapse: collapse } td, th { padding: 4px }</style>
<div style="width:400px"><div id="titles" style="overflow:hidden"><table>${cols}<thead><tr>${TITLES.map(
  (t) => `<th onclick="told.textContent = this.textContent">${t}</th>`,
).join('')}</tr></thead></table></div>
<div id="rows" style="height:120px;overflow:auto" onscroll="titles.scrollLeft = scrollLeft"><table>${cols}<tbody>
<tr aria-hidden="true" style="height:0">${TITLES.map(() => '<th style="height:0;padding:0"><div style="height:0;overflow:hidden">&nbsp;</div></th>').join('')}</tr>
${Array.from({ length: 12 }, (_, i) => `<tr>${TITLES.map((t) => `<td>${t}-${i + 1}</td>`).join('')}</tr>`).join('')}
</tbody></table></div></div><p id="told"></p>`;

for (const how of ['page', 'session'] as const)
  test(`a cell is called by a title that stands in a table of its own (${how})`, async (t) => {
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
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
    for (const x of [0, 200, 400])
      for (const title of TITLES) {
        await page.setContent(PAGE);
        await page.locator('#rows').evaluate((e, x) => void (e.scrollLeft = x), x);
        await page.waitForFunction((x) => document.querySelector('#titles')!.scrollLeft === x, x);
        for (const [line, want] of [
          [`save the 3rd "${title}" Cell text as "v"`, `${title}-3`],
          [`save the "${title}" Cells' count as "v"`, 12],
          [`in the Row containing "Name-9", save the "${title}" Cell text as "v"`, `${title}-9`],
          [`if no "${title}" Cell exists, save "none" as "v", else save "some" as "v"`, 'some'],
          [`click the "${title}" Column Header`, 'done'],
        ] as [string, unknown][]) {
          const got = await gives(line);
          if (got !== want) wrong.push(`scrolled by ${x}, ${line}: ${got}`);
        }
        const told = await page.locator('#told').textContent();
        if (told !== title) wrong.push(`scrolled by ${x}, the title pressed: ${told}, not ${title}`);
      }
    assert.deepEqual(wrong, []);
  });
