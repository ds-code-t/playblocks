// `it` is the same element by the one identity check (Dan, 2026-12-17): the same live element first,
// then its id, then the query as written, run fresh.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

const PAGE = `
  <label>Name <input data-testid="name" value="Bob"
    onchange="setTimeout(() => { const fresh = this.cloneNode(true); fresh.value = this.value; fresh.dataset.redrawn = '1'; this.replaceWith(fresh); }, 0)"></label>
  <label>Note <input id="note"></label>`;

test('"it" is the same element: kept while in the page, found again by its id when redrawn', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(PAGE);
    // Typed into, then redrawn by the page (a new element with the same test id): "it" is found again
    // by its id.
    await runSentence(
      page,
      'enter "Robert" into the "Name" Textbox, then press "Tab", then enter "Ada" into it',
      {
        timeout: 3000,
      },
    );
    // Typed into the redrawn element (the one in the page now), not the one it replaced.
    assert.equal(await page.locator('[data-testid=name][data-redrawn]').inputValue(), 'BobRobertAda');
    assert.equal(await page.locator('#note').inputValue(), '');
  } finally {
    await browser.close();
  }
});
