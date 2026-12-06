// The Pega-style and improper-UI torture page (Dan, 2026-12-06 12:24 and 12:27, locked): finding
// an element again scores and never takes the first fit; where nothing tells two apart, it stops.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { runPega, servePega } from '../../scripts/pega-torture.ts';
import { detectBrowsers } from '../config/index.ts';

test('Pega-style torture page: every case finds the element a person means, or stops', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const served = await servePega();
  t.after(() => served.close());
  const rows = await runPega(browser, served.url);
  assert.equal(rows.length, 10);
  for (const r of rows) assert.ok(r.ok, `${r.id}: ${r.got}`);
  // Each find-again case is a real trap: first fit would have taken a wrong element.
  for (const r of rows.filter((x) => x.kind === 'find again'))
    assert.match(r.firstFit ?? '', /\(wrong\)/, r.id);
});
