// A text given untold is given as Playwright's keyboard gives it: a page gets the same events, in the
// same order, with the same keys, and ends up holding the same text.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import type { Gesture } from '../driver/index.ts';
import { giveGesture } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');

test('a page cannot tell a text given untold from one Playwright types', async () => {
  const page = await browser.newPage();
  await page.setContent(`<textarea id="t"></textarea><input id="i" value="old"><input id="d" type="date">
    <script>
      window.seen = [];
      for (const type of ['keydown', 'keypress', 'beforeinput', 'input', 'keyup', 'paste', 'change'])
        document.addEventListener(type, (e) => seen.push([
          type, e.target.id, e.isTrusted, e.key, e.code, e.keyCode, e.which, e.charCode, e.location, e.repeat,
          e.shiftKey, e.ctrlKey, e.data, e.inputType,
        ].join('|')));
    </script>`);
  const given = async (at: string, g: Gesture & { text: string }) => {
    const once = async (untold: boolean) => {
      await page.evaluate(() => {
        for (const e of document.querySelectorAll('input, textarea')) (e as HTMLInputElement).value = '';
        (window as unknown as { seen: string[] }).seen.length = 0;
      });
      await giveGesture(page, page.locator(at), { ...g, untold });
      return page.evaluate(
        (sel) => ({
          seen: [...(window as unknown as { seen: string[] }).seen],
          holds: (document.querySelector(sel) as HTMLInputElement).value,
        }),
        at,
      );
    };
    const [told, untold] = [await once(false), await once(true)];
    assert.deepEqual(untold, told);
    assert.ok(told.seen.length);
    return untold.holds;
  };
  const text = `${ASCII}\nLine 2 é 漢字 🙂`;
  assert.equal(await given('#t', { text, how: 'type' }), text);
  assert.equal(await given('#t', { text, how: 'paste' }), text);
  assert.equal(await given('#t', { text, how: 'replace' }), text);
  assert.equal(await given('#d', { text: '2026-12-24', how: 'set' }), '2026-12-24');
  // Set straight: the field is emptied first, so there is one more input event; it holds the same.
  await page.fill('#i', 'old');
  await giveGesture(page, page.locator('#i'), { text: 'new', how: 'set', untold: true });
  assert.equal(await page.inputValue('#i'), 'new');
  await page.close();
});
