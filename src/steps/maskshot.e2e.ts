// Masking in screenshots (2026-12-04): masked values are blanked in the page's text, in field
// values, inside open shadow roots and in frames, only for the instant of the shot.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { addSecret, dropMasks, maskMap, maskText } from '../template/index.ts';
import { withMaskedPage } from './maskshot.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('a masked value is blanked everywhere on the page for the shot, then put back', async () => {
  const page = await browser.newPage();
  const owner = {};
  addSecret('hunter2-secret', { owner });
  addSecret({ list: ['Zebra-Code'] }, { owner, anyCase: true });
  await page.setContent(`<p id="t">your code is hunter2-secret, keep it</p><input id="f" value="hunter2-secret">
    <div id="host"></div><p id="c">zebra-code</p>
    <iframe srcdoc="<p id='inner'>hunter2-secret</p>"></iframe>
    <script>document.getElementById('host').attachShadow({ mode: 'open' }).innerHTML = '<span>hunter2-secret</span>';</script>`);
  await page.waitForFunction(() =>
    document.querySelector('iframe')?.contentDocument?.querySelector('#inner'),
  );
  const seen = await withMaskedPage(page, true, async () => ({
    text: await page.textContent('#t'),
    field: await page.inputValue('#f'),
    shadow: await page.evaluate(() => document.getElementById('host')!.shadowRoot!.textContent),
    anyCase: await page.textContent('#c'),
    frame: await page.frames()[1].textContent('#inner'),
  }));
  assert.deepEqual(seen, {
    text: 'your code is ●●●●●●, keep it',
    field: '●●●●●●',
    shadow: '●●●●●●',
    anyCase: '●●●●●●',
    frame: '●●●●●●',
  });
  // Put back after the shot.
  assert.equal(await page.textContent('#t'), 'your code is hunter2-secret, keep it');
  assert.equal(await page.inputValue('#f'), 'hunter2-secret');
  assert.equal(await page.frames()[1].textContent('#inner'), 'hunter2-secret');
  // The setting off: nothing is blanked.
  assert.equal(
    await withMaskedPage(page, false, () => page.textContent('#t')),
    'your code is hunter2-secret, keep it',
  );
  // The mask map: fixed ids, no values; the test's own values leave with it.
  assert.ok(maskMap().some((m) => m.length === 'hunter2-secret'.length && !m.run));
  assert.equal(maskText('HUNTER2-SECRET and ZEBRA-CODE'), 'HUNTER2-SECRET and ******');
  dropMasks(owner);
  assert.equal(maskText('hunter2-secret'), 'hunter2-secret');
  await page.close();
});
