// The complete copy's self-check against the live viewport.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { completeCopy } from '../driver-browser/index.ts';
import { checkCopy } from './copycheck.ts';

test('the copy is checked against the live viewport, and marked unreliable when it is not what was on screen', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.setContent('<h1>Orders</h1><p>Three orders wait.</p><button>Pay</button>');
  const same = await checkCopy(page, (await completeCopy(page)).html!);
  assert.equal(same.check?.reliable, true, JSON.stringify(same.check));
  assert.doesNotMatch(same.html, /data-pb-unreliable/);
  // An animation lives only in the running page: the copy cannot draw it.
  await page.evaluate(() =>
    document.body.animate([{ background: 'rgb(200, 0, 0)' }, { background: 'rgb(200, 0, 0)' }], {
      duration: 1e7,
      fill: 'forwards',
    }),
  );
  const off = await checkCopy(page, (await completeCopy(page)).html!);
  assert.equal(off.check?.reliable, false, JSON.stringify(off.check));
  assert.match(off.html, /<html data-pb-check="[\d.]+" data-pb-unreliable="positions pictures"/);
});
