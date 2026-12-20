// The state table's two rules agree on a page: what the page rule (run by the isolated in-page
// engine) says of each element, the snapshot rule says of the same element in the page's capture.
// A page's reads come from the frame only when they do.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { STATE_TABLE } from '../element-types/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import { registerEngine } from './pagequery.ts';

const PAGE = `
<label for="req">Name *</label><input id="req" required>
<label for="star"><span>Star</span><span class="r"></span></label><input id="star">
<style>.r::after { content: "*" }</style>
<input id="ro" readonly value="kept">
<input id="off" disabled>
<input id="typed">
<input id="filled" value="Ann">
<textarea id="blank">   </textarea>
<input type="checkbox" id="box" checked>
<input type="checkbox" id="mixed" aria-checked="mixed">
<input type="radio" id="radio">
<select id="pick"><option>Red</option><option selected>Blue</option></select>
<div role="option" id="opt" aria-selected="false">Opt</div>
<button id="pressed" aria-pressed="true">Bold</button>
<button id="unpressed" aria-pressed="false">Italic</button>
<button id="open" aria-expanded="true">More</button>
<button id="shut" aria-expanded="false">Less</button>
<details id="det-open" open><summary>Shown</summary>In</details>
<details id="det-shut"><summary>Folded</summary>Out</details>
<section id="min" data-state="minimized">Small</section>
<section id="max" data-state="maximized">Big</section>
<section id="maxmark" data-maximized>Big too</section>
<div id="inert" inert><button id="in-inert">Asleep</button></div>
<input id="bad" aria-invalid="true">
<form><input id="user-bad" type="email"></form>
<div id="gone" style="display:none">Gone</div>
<div id="see">Seen</div>
<div id="empty"></div>
`;

test('every state of the table says the same of an element on a page and in its capture', async (t) => {
  await registerEngine();
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(PAGE);
  // Typed, and left invalid by a person: `:user-invalid` holds only after an edit.
  await page.locator('#typed').fill('hi');
  await page.locator('#user-bad').fill('not an email');
  await page.locator('#user-bad').blur();
  await page.locator('#box').uncheck();
  await page.locator('#radio').check();
  await page.locator('#pick').selectOption('Red');
  await page.evaluate(() =>
    (document.querySelector('#det-shut') as HTMLDetailsElement).removeAttribute('open'),
  );
  await page.locator('#filled').focus();
  const d = new BrowserDriver(page);
  const snap = new Snapshot(await d.snapshot());
  const ids = await page.evaluate(() => [...document.querySelectorAll('[id]')].map((e) => e.id));
  const differ: string[] = [];
  for (const [name, row] of Object.entries(STATE_TABLE)) {
    if (!row?.filter || !row.snapshot) continue;
    const onPage = new Set(
      await page
        .locator(`pb=${JSON.stringify({ op: 'operand', o: { k: 'state', s: name } })}`)
        .evaluateAll((els) => els.map((e) => e.id).filter(Boolean)),
    );
    for (const id of ids) {
      // An element with no size: the page rule (the browser's own visibility) counts it shown, the
      // frame counts what a person sees, which is nothing. A check reads the frame.
      if (id === 'empty' && ['visible', 'displayed', 'invisible', 'hidden'].includes(name)) continue;
      const n = snap.nodes.find((x) => x.el.getAttribute('id') === id);
      if (!n) continue;
      const inFrame = row.snapshot(n);
      if (inFrame !== onPage.has(id)) differ.push(`${name} ${id}: page ${onPage.has(id)}, frame ${inFrame}`);
    }
  }
  assert.deepEqual(differ, []);
});
