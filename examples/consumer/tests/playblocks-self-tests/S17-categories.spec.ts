// Categories: Loading's defaults, and where a category looks. Loading, dialogs, modals and pop-ups look
// anywhere on the page (here first, then outwards, then every frame). With no Main Area defined every
// other type looks everywhere too (page, frames, shadow roots); a Main Area, when a project or profile
// defines one, is every step's default context.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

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
  await pb('wait for the Loading');
  // The frame's busy marker lasts longer than the main page's spinner: the wait covered it.
  expect(Date.now() - t0).toBeGreaterThanOrEqual(700);
  for (const m of ['role="progressbar"', 'data-loading="true"', 'class="loading"']) {
    await page.setContent(busy(m, 300));
    await pb('wait for the Loading, then save it as "done"');
  }
});

test('a loading mark is waited for by its name, whatever else loads', async ({ page }) => {
  await page.setContent(`
    <div class="spinner" aria-label="Orders">working</div><div class="spinner" aria-label="Users">working</div>
    <script>setTimeout(() => document.querySelector('[aria-label="Orders"]').remove(), 500)</script>`);
  await pb('wait for the "Orders" Loading');
  await pb('ensure the "Orders" Loading is not visible, then ensure the "Users" Loading is visible');
  await pb('wait for the "Users" Loading or 300 milliseconds, then save it as "gone"');
  expect(resolve('{{gone}}')).toBe(false);
});
