// A checkbox, a switch, a radio button and a slider the page draws itself, the browser's own hidden by
// a style: found, seen, pressed, dragged and set by what is drawn, in a test and on a live session.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `<!doctype html><title>Drawn</title><style>
  body { margin: 20px; } p { margin: 8px 0; }
  .over { position: relative; display: inline-block; width: 30px; height: 30px; }
  .over input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; }
  .wide { position: relative; display: inline-block; width: 50px; height: 30px; overflow: hidden; }
  .wide input { position: absolute; left: -100%; width: 300%; height: 100%; margin: 0; opacity: 0; }
  .knob { display: inline-block; width: 16px; height: 16px; margin: 6px; border-radius: 8px; background: #555; }
  .away { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); }
  .box { display: inline-block; width: 16px; height: 16px; border: 1px solid #333; }
  .own { position: relative; padding-left: 24px; }
  .own::before { content: ''; position: absolute; left: 0; width: 16px; height: 16px; border: 1px solid #333; }
  .rail { position: relative; width: 200px; height: 4px; margin: 20px 0; background: #999; }
  .thumb { position: absolute; top: -8px; width: 20px; height: 20px; margin-left: -10px; border-radius: 10px; background: #06c; }
  .thumb input { position: absolute; width: 100%; height: 100%; margin: -1px; clip-path: inset(50%); }
</style>
<p><label><span class="over"><input id="agree" type="checkbox"><svg viewBox="0 0 24 24" width="24" height="24"><path d="M3 3h18v18H3z"/></svg></span> Agree</label></p>
<p><label><span class="wide"><input id="dark" type="checkbox" role="switch"><span class="knob"></span></span> Dark mode</label></p>
<p><label><input id="news" type="checkbox" class="away"><span class="box"></span> Newsletter, <a href="#terms">terms</a></label></p>
<p><input id="gift" type="checkbox" class="away"><label class="own" for="gift">Gift wrap</label></p>
<p><label><input id="fast" type="checkbox" style="display: none"><span class="box"></span> Fast delivery</label></p>
<p><input id="s1" name="s" type="radio" class="away"><label for="s1">One star</label> <input id="s2" name="s" type="radio" class="away"><label for="s2">Two stars</label></p>
<p id="volume">Volume</p>
<div class="rail" id="rail"><span class="thumb" id="thumb" style="left: 30%"><input id="vol" type="range" value="30" aria-labelledby="volume"></span></div>
<p>Nothing is drawn for these</p>
<p><span class="over"><input id="bare" type="checkbox" aria-label="Bare"></span></p>
<p><label><input type="checkbox" class="away"><span class="away">Skip</span></label></p>
<p><label><input type="checkbox" style="display: none"> Menu</label></p>
<p><button role="checkbox" aria-checked="false" id="made">Made</button><input type="checkbox" class="away" aria-hidden="true"></p>
<script>
  vol.oninput = () => { thumb.style.left = vol.value + '%'; };
  thumb.onpointerdown = (e) => thumb.setPointerCapture(e.pointerId);
  thumb.onpointermove = (e) => {
    if (!thumb.hasPointerCapture(e.pointerId)) return;
    vol.value = (e.clientX - rail.getBoundingClientRect().left) / 2;
    vol.oninput();
  };
</script>`;

test('a control the page draws itself is worked by what is drawn, in a test and on a session', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  for (const way of ['test', 'session']) {
    const page = await browser.newPage();
    await page.setContent(PAGE);
    const host = driverHost(new BrowserDriver(page, { timeout: 1500 }), process.cwd());
    const run = (line: string): Promise<unknown> =>
      way === 'test'
        ? runSentence(page, line, { timeout: 1500 })
        : runOnDriver(host, line, { timeout: 1500 });
    const checked = (id: string) => page.locator(`#${id}`).evaluate((e) => (e as HTMLInputElement).checked);
    for (const [id, name] of [
      ['agree', '"Agree" Checkbox'],
      ['dark', '"Dark mode" Switch'],
      ['news', '"Newsletter, terms" Checkbox'],
      ['gift', '"Gift wrap" Checkbox'],
      ['fast', '"Fast delivery" Checkbox'],
      ['s2', '"Two stars" Radio'],
    ]) {
      await run(`ensure the ${name} is visible, then ensure it is unchecked`);
      await run(`click the ${name}`);
      assert.equal(await checked(id), true, `${way}: ${name}`);
      await run(`ensure the ${name} is checked`);
    }
    assert.equal(
      await page.evaluate(() => location.hash),
      '',
      'the box was pressed, not the link in its label',
    );
    await run('set the "Agree" Checkbox to "unchecked"');
    assert.equal(await checked('agree'), false, way);
    await run('hover over the "Gift wrap" Checkbox');
    await run('set the "Volume" Slider to "80"');
    assert.equal(await page.locator('#vol').inputValue(), '80', way);
    await run(`drag the "Volume" Slider by '-40, 0'`);
    assert.equal(await page.locator('#vol').inputValue(), '60', way);
    // Where nothing is drawn there is nothing to see, whatever the markup says.
    for (const name of ['Bare', 'Skip', 'Menu']) await run(`ensure the "${name}" Checkbox is not visible`);
    await assert.rejects(run('click the "Menu" Checkbox'), way);
    await run(`ensure the Checkboxes' count is 5`);
  }
  // It is where its drawing is: the box beside its words, not the pixel its input was cut to.
  const page = browser.contexts()[0]!.pages()[0]!;
  const snap = new Snapshot(await new BrowserDriver(page).snapshot());
  const at = (id: string) => snap.nodes.find((n) => n.el.getAttribute('id') === id)!;
  assert.deepEqual([at('news').box!.w, at('news').box!.h], [18, 18]);
  assert.equal(at('vol').press, at('thumb').ref);
  assert.equal(at('agree').press, undefined, 'one that lies over its drawing takes the pointer itself');
});
