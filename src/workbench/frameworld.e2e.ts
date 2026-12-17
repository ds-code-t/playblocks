// The recorder and the shield in a child frame live in an isolated world (the open gaps,
// 2026-12-17): a frame sandboxed without allow-scripts runs none of the page's own scripts, yet the
// person's clicks there are recorded and held back while the agent drives.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { type FrameAt, FrameWorlds } from './frameworld.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    // Chrome puts a sandboxed frame in a process of its own, which this test machine cannot start;
    // the frame stays in the page's process here, the world is the same.
    args: ['--disable-site-isolation-trials'],
  });
});
after(async () => {
  await browser?.close();
});

const INNER = '<button id=b>Inner save</button><input id=c type=checkbox>';

test('a frame that runs no scripts is recorded and shielded from its isolated world', async () => {
  const page = await browser.newPage();
  try {
    const sent: { msg: Record<string, unknown>; at: FrameAt }[] = [];
    const worlds = new FrameWorlds(page, (msg, at) => sent.push({ msg, at }));
    await worlds.start();
    await page.setContent(`<iframe id=fr sandbox srcdoc="${INNER}"></iframe>`);
    const frame = page.frameLocator('#fr');
    await frame.locator('#b').waitFor();
    // The frame's world said it is ready; the page's own world there runs nothing.
    await new Promise((r) => setTimeout(r, 200));
    const ready = sent.find((x) => x.msg.type === 'ready');
    assert.ok(ready, JSON.stringify(sent.map((x) => x.msg)));
    // Recording: a click in the frame comes up with the element it was on.
    await worlds.call('(m) => window.__pbFromHost?.(m)', { type: 'state', control: '', recording: true });
    await frame.locator('#b').click();
    await new Promise((r) => setTimeout(r, 200));
    const rec = sent.find((x) => x.msg.type === 'rec' && x.msg.action === 'click');
    assert.ok(rec, JSON.stringify(sent.map((x) => x.msg)));
    assert.deepEqual((rec.msg.hint as { name: string }).name, 'Inner save');
    // The element maps to the capture's ref, read in the frame's own world.
    const f = page.frames().find((x) => x !== page.mainFrame())!;
    await f.evaluate(() => {
      (window as any)[Symbol.for('playblocks.refs')] = {
        byEl: new Map([[document.getElementById('b'), 'e7']]),
      };
    });
    assert.equal(await worlds.refOf(rec.at, Number(rec.msg.el)), 'e7');
    // The shield: while the agent drives, the person's click does not tick the box.
    await worlds.call('(m) => window.__pbFromHost?.(m)', {
      type: 'state',
      control: 'agent',
      recording: false,
    });
    await frame
      .locator('#c')
      .click({ force: true })
      .catch(() => {});
    assert.equal(await frame.locator('#c').isChecked(), false);
    await worlds.call('(m) => window.__pbFromHost?.(m)', { type: 'state', control: '', recording: false });
    await frame.locator('#c').click();
    assert.equal(await frame.locator('#c').isChecked(), true);
  } finally {
    await page.close();
  }
});
