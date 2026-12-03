// Categories (Dan, 2026-12-03, locked): Loading's defaults, and where a category looks. Loading,
// dialogs, modals and pop-ups look anywhere on the page (here first, then outwards, then every
// frame); every other category looks here only.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test('a modal is found from inside a frame; a button in the frame is not found from outside', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('click the "Open modal" Button');
  // Inside the payment frame, the Settings modal on the main page is still found (anywhere).
  await pb('in the "Payment" Frame, ensure the "Settings" Modal is visible');
  await pb('click the "Close settings" Button');
  // A Button looks here only: from the main page, the frame's "Pay" Button is not seen.
  await expect(pb('click the "Pay" Button', { timeout: 500 })).rejects.toThrow();
  await pb('in the "Payment" Frame, click the "Pay" Button');
});

test('wait for loading looks in every frame, with the default markers', async ({ page }) => {
  const busy = (marker: string, ms: number) =>
    `<div ${marker}>working</div><script>setTimeout(() => document.querySelector('div').remove(), ${ms})</script>`;
  await page.setContent(`
    <h1>Report</h1>
    <div class="spinner">main</div>
    <script>setTimeout(() => document.querySelector('.spinner').remove(), 300)</script>
    <iframe title="Inner" srcdoc="${busy('aria-busy=&quot;true&quot;', 900).replaceAll('"', '&quot;')}"></iframe>
  `);
  const t0 = Date.now();
  await pb('wait for loading to finish');
  // The frame's busy marker lasts longer than the main page's spinner: the wait covered it.
  expect(Date.now() - t0).toBeGreaterThanOrEqual(700);
  for (const m of ['role="progressbar"', 'data-loading="true"', 'class="loading"']) {
    await page.setContent(busy(m, 300));
    await pb('wait for loading to finish or 5 seconds, then save it as "done"');
  }
});
