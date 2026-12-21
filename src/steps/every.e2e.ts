// "every" over a page that changes as it goes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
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

test('them after a check is the group the check found: each of them, and only them', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const boxes = () => page.$$eval('input', (els) => els.map((e) => (e as HTMLInputElement).checked));
  const set = (checked: boolean[]) =>
    page.setContent(
      checked.map((c, i) => `<input type="checkbox"${c ? ' checked' : ''} aria-label="Box ${i}">`).join(''),
    );
  // A count with a state in front: the checked ones the count found.
  await set([true, false, true, true]);
  await runSentence(page, 'ensure at least 2 checked Checkboxes, then click them', { timeout: 3000 });
  assert.deepEqual(await boxes(), [false, false, false, false]);
  // A count with the state as the claim: the ones it held for, not the others.
  await set([true, false, true]);
  await runSentence(page, 'ensure at least 2 Checkboxes are checked, then click them', { timeout: 3000 });
  assert.deepEqual(await boxes(), [false, false, false]);
  // every: all of them; `it` agrees with nothing and means the same.
  await set([true, true]);
  await runSentence(page, 'ensure every Checkbox is checked, then click it', { timeout: 3000 });
  assert.deepEqual(await boxes(), [false, false]);
  // In a condition, `them` after `then` is what the condition found.
  await set([true, true, false]);
  await runSentence(page, 'if at least 2 Checkboxes are checked then click them', { timeout: 3000 });
  assert.deepEqual(await boxes(), [false, false, false]);
});

test('them after a check on a driver acting by ref (step): each of the group', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const h = driverHost(new BrowserDriver(page), process.cwd(), page);
  await page.setContent(
    '<input type="checkbox" checked aria-label="A"><input type="checkbox" checked aria-label="B">',
  );
  await runOnDriver(h, 'ensure every Checkbox is checked, then click them', { timeout: 3000 });
  assert.deepEqual(await page.$$eval('input', (els) => els.map((e) => (e as HTMLInputElement).checked)), [
    false,
    false,
  ]);
});
