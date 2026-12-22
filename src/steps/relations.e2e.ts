// Definitions as blocks: the whole owns the word. A type says how `in` reads when it is the whole
// (what it opens is in it too) and how close `near` is when it is the thing placed; a verb done a
// type's way may be several lines, run in order as one step.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import { runSentence } from './run.ts';

const PAGE = `
<div class="cb" role="combobox" aria-label="Colour" aria-controls="list" aria-expanded="true">Colour</div>
<p>between</p>
<ul id="list" role="listbox"><li role="option">Blue</li></ul>
<button style="position:absolute; left:20px; top:300px">B</button>
<button class="sp" style="position:absolute; left:420px; top:300px">Far</button>
<button class="tw" style="position:absolute; left:20px; top:400px"
  onmouseover="this.dataset.hovered = 'yes'" onclick="this.dataset.clicks = String(Number(this.dataset.clicks || 0) + 1)">Twice</button>
<button class="lg" style="position:absolute; left:20px; top:500px" onclick="this.dataset.clicked = 'yes'"
  onmouseover="this.dataset.hov = 'yes'">Logged</button>`;

let browser: Browser;
let page: Page;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
  page = await browser.newPage();
  await page.setContent(PAGE);
});
after(async () => {
  for (const n of ['Colour Box', 'Spaced Button', 'Twice Button', 'Logged Button']) unregisterCategory(n);
  await browser?.close();
});
const run = (s: string) => runSentence(page, s, { timeout: 1200 });

test('in: what the whole opens is in it when its type says so', async () => {
  registerCategory('Colour Box', { css: '.cb' });
  await assert.rejects(run('ensure the "Blue" Option in the Colour Box exists'));
  registerCategory('Colour Box', { css: '.cb', relations: { in: 'opens' } });
  await run('ensure the "Blue" Option in the Colour Box exists');
});

test('near: how close counts is the placed thing’s own', async () => {
  registerCategory('Spaced Button', { css: '.sp' });
  await assert.rejects(run('ensure the Spaced Button near the "B" Button exists'));
  registerCategory('Spaced Button', { css: '.sp', relations: { near: '450' } });
  await run('ensure the Spaced Button near the "B" Button exists');
});

test('a verb done the type’s way runs each of its lines, it being the element on every line', async () => {
  registerCategory('Twice Button', { css: '.tw', verbs: { click: 'hover over it\nclick it' } });
  await run('click the Twice Button');
  const b = page.locator('.tw');
  assert.equal(await b.getAttribute('data-hovered'), 'yes');
  assert.equal(await b.getAttribute('data-clicks'), '1');
});

test('a way gives back what its verb promises: after a click done its way, it is the element', async () => {
  // Its last line acts on another element: the click still gives back the element it clicked.
  registerCategory('Logged Button', {
    css: '.lg',
    verbs: { click: 'click it\nhover over the "Twice" Button' },
  });
  const own = (await run('click the Logged Button')) as { element?: string };
  assert.equal(await page.locator('.lg').getAttribute('data-clicked'), 'yes');
  assert.equal(own.element, 'the Logged Button');
});

test('alphanumerically: only the letters and digits count', async () => {
  await run('ensure "ab 12-C" alphanumerically equals "AB-12 c"');
  await assert.rejects(run('ensure "ab 12-C" equals "AB-12 c"'));
  await assert.rejects(run('ensure "ab 13-C" alphanumerically equals "AB-12 c"'));
});

test('before and after go by the page’s order, whatever holds each; next and previous take the nearest', async () => {
  const p = await browser.newPage();
  const rows = [1, 2, 3, 4, 5].map((n) => `<div>Row ${n} <button id="${n}">Delete</button></div>`).join('');
  await p.setContent(
    `<section><div><button id="deep">Deep</button></div></section>${rows}<button id="last">Last</button>
    <script>const said = []; onclick = (e) => said.push(e.target.id);</script>`,
  );
  const pressed = async (line: string) => {
    await p.evaluate('said.length = 0');
    await runSentence(p, line, { timeout: 1200 });
    return p.evaluate('said.join()');
  };
  assert.equal(await pressed('click the 2nd "Delete" Button, then click the next "Delete" Button'), '2,3');
  assert.equal(await pressed('click the 4th "Delete" Button, then click the previous Button'), '4,3');
  assert.equal(await pressed('click the "Deep" Button, then click the next 2 Buttons'), 'deep,1,2');
  assert.equal(await pressed('click the "Last" Button, then click the previous 2 Buttons'), 'last,4,5');
  assert.equal(await pressed('click the "Deep" Button, then click the next Button'), 'deep,1');
  // A few things found at different depths are counted in the page's order.
  assert.equal(await pressed('click the 1st Button'), 'deep');
  assert.equal(await pressed('click the last Button'), 'last');
  await p.close();
});
