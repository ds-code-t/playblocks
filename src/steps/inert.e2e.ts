// Inert content (Dan, 2026-12-05 22:16, locked): seen, so checks pass; a click or typing fails at
// once, saying it is visible but not interactive.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

test('inert: visible, but a click fails at once and says why', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent('<div inert><button>Frozen</button></div><button>Live</button>');
    await runSentence(page, 'ensure the "Live" Button is visible');
    const t = Date.now();
    await assert.rejects(
      runSentence(page, 'click the "Frozen" Button', { timeout: 5000 }),
      /visible but not interactive \(inert\)/,
    );
    assert.ok(Date.now() - t < 4000, 'it does not wait out the time-out');
  } finally {
    await browser.close();
  }
});
