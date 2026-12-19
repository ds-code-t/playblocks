// Keys and the mouse in the step language (pickleball's keyboard language as the idea): a space is one
// after another, "+" is together, KEY[ ... ] holds a key while the inside runs, and holds nest. The
// mouse: modifier clicks, the middle button, pressing and releasing, moving, and dragging by an offset.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

const PAGE = `
<label>Keys <input id="k"></label>
<p id="log"></p>
<button id="b">Row 3</button>
<a id="docs" href="#">Docs</a>
<div id="pad" class="drag-pad" role="region" aria-label="Pad" style="width:200px;height:120px;background:#eee"></div>
<script>
  const log = (t) => (document.getElementById('log').textContent += t + ' ');
  document.getElementById('k').addEventListener('keydown', (e) =>
    log((e.ctrlKey ? 'C-' : '') + (e.shiftKey ? 'S-' : '') + (e.altKey ? 'A-' : '') + e.key));
  document.getElementById('b').addEventListener('click', (e) => log('click' + (e.shiftKey ? '+shift' : '') + (e.ctrlKey ? '+ctrl' : '')));
  document.getElementById('docs').addEventListener('auxclick', (e) => { e.preventDefault(); log('aux' + e.button); });
  const pad = document.getElementById('pad');
  let from = null;
  pad.addEventListener('mousedown', (e) => { from = e.clientX; log('down'); });
  addEventListener('mouseup', (e) => { if (from !== null) log('up dx=' + Math.round(e.clientX - from)); from = null; });
</script>`;

test.beforeEach(async ({ page }) => {
  await page.setContent(PAGE);
});

const logText = async (page: import('@playwright/test').Page) => (await page.textContent('#log'))?.trim() ?? '';

test('holds: keys held while the keys inside run, and holds inside holds', async ({ page }) => {
  await pb('press "Control+Shift[A Alt[B]] x" on the "Keys" Textbox');
  const keys = (await logText(page)).split(' ');
  expect(keys).toContain('C-S-A');
  expect(keys).toContain('C-S-A-B');
  // Everything is released afterwards: the last key has no modifiers.
  expect(keys.at(-1)).toBe('x');
  await expect(pb('press "Ctlr+A"')).rejects.toThrow(/unknown key "Ctlr"/);
});

test('modifier clicks and the middle button', async ({ page }) => {
  await pb('shift-click the "Row 3" Button');
  await pb('control-click the "Row 3" Button');
  await pb('middle-click the "Docs" Link');
  expect(await logText(page)).toBe('click+shift click+ctrl aux1');
});

test('press, move and release the mouse; drag by an offset', async ({ page }) => {
  await pb('press the mouse on the "Pad" Region, then move the mouse by \'50, 0\', then release the mouse');
  await pb('drag the "Pad" Drag Handle by \'-30, 10\'');
  expect(await logText(page)).toBe('down up dx=50 down up dx=-30');
});
