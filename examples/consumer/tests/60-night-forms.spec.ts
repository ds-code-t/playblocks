// The forms built in the night of 2026-12-12 (docs/review/build-2026-12-12-night.md): the outcome
// verbs and their states, where comparing a part, a pattern in front of a type, a pattern's matches,
// a value type's matches, the Rows count, starts with and ends with on what an element shows.
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

const PAGE = `
  <details aria-label="More"><summary>More</summary><p>Inside</p></details>
  <section aria-label="Chat" data-state="normal">
    <button onclick="this.parentElement.dataset.state = 'minimized'">Minimize</button>
    <button onclick="this.parentElement.dataset.state = 'maximized'">Maximize</button>
  </section>
  <label>Case ID <input value="C-1"></label><label>Case Note <input value="hello"></label>
  <p>Call 602-555-0143 about order 12, then 480-555-0199.</p>
  <table><tr><th>Item</th></tr><tr><td>open</td></tr><tr><td>shut</td></tr><tr><td>open</td></tr></table>`;

test('outcome verbs end in their states', async ({ page }) => {
  await page.setContent(PAGE);
  await pb('expand the "More" Group');
  await pb('ensure the "More" Group is expanded');
  await pb('collapse the "More" Group');
  await pb('ensure the "More" Group is collapsed');
  await pb('minimize the "Chat" Region');
  await pb('ensure the "Chat" Region is minimized');
  await pb('maximize the "Chat" Region');
  await pb('ensure the "Chat" Region is maximized');
});

test('where, patterns, matches and counts', async ({ page }) => {
  await page.setContent(PAGE);
  await pb('ensure the Textbox with a label equaling "Case Note" is "hello"');
  await pb('ensure exactly 2 /^Case/ Textboxes exist');
  await pb('ensure the "Case ID" Textbox starts with "C-"');
  await pb('ensure the "Case ID" Textbox ends with "1"');
  await pb('save every phone Match in the Text containing "Call" as "phones"');
  expect(resolve('{{phones}}')).toBeTruthy();
  await pb('save (the Cells containing "open") count as "open"');
  expect(String(resolve('{{open}}'))).toBe('2');
  await expect(pb('ensure the "Case ID" Textbox matches /C/', { timeout: 300 })).rejects.toThrow();
});

test('auto-scroll off: visible is in view now, and acting out of view fails', async ({ page }) => {
  await page.setContent('<div style="height:3000px">top</div><button onclick="this.textContent=\'Done\'">Far</button>');
  await pb('ensure the "Far" Button is displayed');
  await pb('ensure the "Far" Button is visible');
  const off = { settings: { autoScroll: false, waitTime: 400 } } as never;
  await pb('ensure the "Far" Button is displayed', off);
  await pb('ensure the "Far" Button is not visible', off);
  await expect(pb('click the "Far" Button', off)).rejects.toThrow(/out of view, and auto-scroll is off/);
  await pb('click the "Far" Button');
  await pb('ensure the "Done" Button is visible', off);
});
