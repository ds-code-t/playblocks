import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { queryOne, Snapshot } from '../snapshot/index.ts';
import { BrowserDriver } from './index.ts';

test('capture flattens shadow roots, stitches frames, masks passwords, and acts by ref', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent(`<h1>Frames</h1>
      <div id="host"></div>
      <label>Password <input type="password" value="hunter22"></label>
      <iframe srcdoc="<button onclick=&quot;this.textContent='framed done'&quot;>Framed</button>" style="width:300px;height:80px;border:0"></iframe>
      <div style="position:fixed;left:0;top:300px;width:800px;height:100px;background:#fff;z-index:10">cover</div>
      <button style="position:absolute;top:320px;left:10px">Under</button>
      <script>
        const r = document.getElementById('host').attachShadow({ mode: 'open' });
        r.innerHTML = '<button onclick="this.textContent=\\'shadow done\\'">Shadow</button>';
      </script>`);
    await page.waitForFunction(() =>
      document.querySelector('iframe')?.contentDocument?.querySelector('button'),
    );
    const d = new BrowserDriver(page);
    const file = await d.snapshot();
    assert.ok(!file.html.includes('hunter22'));
    const snap = new Snapshot(file);
    const shadow = queryOne(snap, 'the "Shadow" Button');
    assert.equal(shadow.level, 'visible');
    const framed = queryOne(snap, 'the "Framed" Button');
    assert.match(framed.ref, /^f1n\d+$/);
    const iframe = snap.nodes.find((n) => n.tag === 'iframe')!;
    assert.ok(iframe.box!.y > 20 && framed.box!.y >= iframe.box!.y, 'frame offset applied');
    const under = queryOne(snap, 'the "Under" Button');
    assert.equal(under.level, 'reachable');
    assert.equal(under.reveal?.[0].action, 'dismiss');
    await d.act(shadow.ref, { name: 'click' });
    await d.act(framed.ref, { name: 'click' });
    const after = new Snapshot(await d.snapshot());
    assert.equal(queryOne(after, 'the "shadow done" Button').level, 'visible');
    assert.equal(queryOne(after, 'the "framed done" Button').level, 'visible');
    await assert.rejects(d.act(shadow.ref.replace(/\d+$/, '9999'), { name: 'click' }), /gone|unknown ref/);
    assert.equal(await d.find('css=h1'), 1);
  } finally {
    await browser.close();
  }
});

test('a page with classic scrollbars reveals a far element by scrolling, not by growing the window (R8-2)', async () => {
  const ch = detectBrowsers()[0];
  // Headless Chrome hides scrollbars; showing them gives the classic ones a headed window has.
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    // Styled scrollbars take room in the layout, as a headed window's classic ones do.
    await page.setContent(`<!doctype html><style>::-webkit-scrollbar { width: 15px; height: 15px; background: #ddd }</style>
      <h1>Top</h1><div style="height:2200px"></div><button>Deep</button>`);
    const file = await new BrowserDriver(page).snapshot();
    assert.match(file.html, /data-pb-page-scroll="0,0,1265,\d+,1265,800"/);
    const deep = queryOne(new Snapshot(file), 'the "Deep" Button', { mode: 'full' });
    assert.equal(deep.reveal?.[0].action, 'scroll');
    assert.equal(deep.reveal?.[0].target, 'page');
  } finally {
    await browser.close();
  }
});
