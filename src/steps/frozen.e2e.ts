// The frozen snapshot (composite deep test, 2026-12-05): a frozen page keeps boxes and hit tests,
// so read as a snapshot it shows what was on screen, what needed a scroll and what lay under a cover.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { tempDir } from '../../scripts/testkit.ts';
import { detectBrowsers } from '../config/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import { freezePage, frozenSnapshot } from './frozen.ts';

test('a frozen page as a snapshot: covered, off screen and on screen', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(`<button>Under</button><div style="height:1200px"></div><button>Far</button>
    <div style="position:fixed;left:0;top:0;width:800px;height:100px;background:#fff"><button>Close band</button></div>`);
  const f = await freezePage(page, tempDir(t, 'pb-frozen-'));
  const snap = new Snapshot(frozenSnapshot(f));
  const by = (name: string) => snap.nodes.find((n) => n.role === 'button' && n.name === name)!;
  assert.equal(by('Close band').level, 'visible');
  assert.equal(by('Under').level, 'reachable');
  assert.equal(by('Under').reveal?.[0]?.action, 'dismiss');
  assert.equal(by('Far').reveal?.[0]?.action, 'scroll');
  // Hit tests and boxes stay out of the change hash.
  await page.evaluate(() => window.scrollBy(0, 10));
  assert.equal((await freezePage(page, tempDir(t, 'pb-frozen-'))).hash, f.hash);
});
