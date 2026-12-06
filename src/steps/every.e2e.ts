// "every" over a page that changes as it goes (Dan, 2026-12-05 22:35 to 22:40, locked).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

const PAGE = (redraw: boolean, ids: boolean) => `<ul id="list"></ul><div id="log"></div>
<script>
  let rows = ['Apple', 'Banana', 'Cherry', 'Date'];
  function draw() {
    const ul = document.getElementById('list');
    ul.innerHTML = '';
    for (const r of rows) {
      const li = document.createElement('li');
      ${ids ? "li.id = 'row-' + r;" : ''}
      const b = document.createElement('button');
      b.textContent = 'Close';
      b.onclick = () => {
        document.getElementById('log').textContent += r + ';';
        rows = rows.filter((x) => x !== r);
        ${redraw ? 'draw();' : 'li.remove();'}
      };
      li.append(r + ' ', b);
      ul.append(li);
    }
  }
  draw();
</script>`;

test('every: closing rows that disappear, with and without a full redraw, with and without IDs', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    for (const [redraw, ids] of [
      [false, false],
      [true, true],
      [true, false],
    ] as const) {
      const page = await browser.newPage();
      await page.setContent(PAGE(redraw, ids));
      await runSentence(page, 'click every "Close" Button', { timeout: 3000 });
      assert.equal(
        await page.textContent('#log'),
        'Apple;Banana;Cherry;Date;',
        `redraw ${redraw}, ids ${ids}`,
      );
      await page.close();
    }
    // Unchecking every checked box: each original box once, in page order.
    const page = await browser.newPage();
    await page.setContent(
      '<input type="checkbox" checked aria-label="A"><input type="checkbox" aria-label="B"><input type="checkbox" checked aria-label="C">',
    );
    await runSentence(page, 'click every checked Checkbox');
    assert.deepEqual(await page.$$eval('input', (els) => els.map((e) => (e as HTMLInputElement).checked)), [
      false,
      false,
      false,
    ]);
  } finally {
    await browser.close();
  }
});
