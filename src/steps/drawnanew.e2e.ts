// A checkbox, a switch, a radio button and a slider the page draws itself, the browser's own hidden by
// a style or left where it is under the drawing: found, seen, pressed, dragged and set by what is drawn,
// in a test and on a live session.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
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

async function launched(t: TestContext) {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  return browser;
}

/** Run a line on a page as a test does, or as a live session does. */
function lineOn(page: Page, way: string): (line: string) => Promise<unknown> {
  const host = driverHost(new BrowserDriver(page, { timeout: 1500 }), process.cwd());
  return (line) =>
    way === 'test' ? runSentence(page, line, { timeout: 1500 }) : runOnDriver(host, line, { timeout: 1500 });
}

test('a control the page draws itself is worked by what is drawn, in a test and on a session', async (t) => {
  const browser = await launched(t);
  for (const way of ['test', 'session']) {
    const page = await browser.newPage();
    await page.setContent(PAGE);
    const run = lineOn(page, way);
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

/** Checkboxes the page leaves in sight, each under what is drawn for it in a full colour. */
const UNDER = `<!doctype html><title>Under</title><style>
  body { margin: 20px; } p { margin: 8px 0; }
  label { position: relative; display: inline-block; padding-left: 30px; }
  input { position: absolute; left: 4px; top: 1px; width: 16px; height: 16px; margin: 0; }
  .over, .after::after, .before::before { position: absolute; left: 4px; top: 1px; width: 16px; height: 16px; background: #ccc; }
  .after::after, .before::before { content: ''; }
  input:checked ~ .over, input:checked ~ .after::after, input:checked + .before::before { background: #06c; }
  .through { pointer-events: none; }
  .wide { left: 0; width: 26px; }
  .card { border: 3px solid #999; padding: 4px 4px 4px 34px; }
  .card input, .card .before::before { left: 8px; top: 5px; }
  .busy::after { content: ''; position: absolute; inset: 0; background: rgba(255, 255, 255, 0.7); }
</style>
<p><label><input id="agree" type="checkbox"><i class="over"></i>Agree</label></p>
<p><label><input id="news" type="checkbox"><i class="after"></i>News, <a href="#terms">with all of the terms</a></label></p>
<p><label class="card" style="display: block; width: 400px"><input id="gift" type="checkbox"><span class="before">Gift <a href="#gift">wrap</a></span></label></p>
<p style="position: relative"><input id="fast" type="checkbox"><label class="before" for="fast">Fast</label></p>
<p><label><input id="dark" type="checkbox" role="switch"><span class="over wide"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M3 3h18v18H3z"/></svg></span>Dark mode</label></p>
<p><label><input id="s1" name="s" type="radio"><i class="over"></i>One star</label> <label><input id="s2" name="s" type="radio"><i class="over"></i>Two stars</label></p>
<p><label><input id="thin" type="checkbox"><i class="over" style="background: none; outline: 1px solid"></i>Thin</label></p>
<p><label><input id="clear" type="checkbox"><i class="over through"></i>Clear</label></p>
<p style="position: relative"><label id="made">Made</label><input id="own" type="checkbox" aria-labelledby="made"><b class="over"></b></p>
<p>What something else lies over</p>
<p style="position: relative"><label id="lone">Lone</label><input type="checkbox" aria-labelledby="lone"><b class="over"></b></p>
<p style="position: relative"><label><input type="checkbox">Saving</label><b class="over"></b></p>
<p class="busy" style="position: relative"><label><input type="checkbox"><i class="over"></i>Busy</label></p>
<p><label class="busy"><input type="checkbox">Asked</label></p>
<p><label class="busy"><input type="checkbox"><i class="over"></i>Sent</label></p>
<p style="position: relative"><label><input type="checkbox"><i class="over"></i>Shut</label><b style="position: absolute; inset: 0"></b></p>
<script>document.querySelector('#own ~ b').onclick = () => own.click();</script>`;

test('one the page leaves in sight under its drawing is that drawing, and under anything else it is covered', async (t) => {
  const browser = await launched(t);
  for (const way of ['test', 'session']) {
    const page = await browser.newPage();
    await page.setContent(UNDER);
    const run = lineOn(page, way);
    for (const [id, name] of [
      ['agree', '"Agree" Checkbox'],
      ['news', '"News, with all of the terms" Checkbox'],
      ['gift', '"Gift wrap" Checkbox'],
      ['fast', '"Fast" Checkbox'],
      ['dark', '"Dark mode" Switch'],
      ['s2', '"Two stars" Radio'],
      ['thin', '"Thin" Checkbox'],
      ['clear', '"Clear" Checkbox'],
      ['own', '"Made" Checkbox'],
    ]) {
      await run(`ensure the ${name} is visible, then ensure it is unchecked`);
      await run(`click the ${name}`);
      const checked = await page.locator(`#${id}`).evaluate((e) => (e as HTMLInputElement).checked);
      assert.equal(checked, true, `${way}: ${name}`);
      await run(`ensure the ${name} is checked`);
    }
    assert.equal(await page.evaluate(() => location.hash), '', 'the box was pressed, not a link beside it');
    // A clear sheet over it is seen through, and takes the click.
    await run('ensure the "Shut" Checkbox is visible');
    await assert.rejects(
      run('click the "Shut" Checkbox'),
      /lies clear over it|intercepts pointer events/,
      way,
    );
    for (const name of ['Lone', 'Saving', 'Busy', 'Asked', 'Sent']) {
      await run(`ensure the "${name}" Checkbox is not visible`);
      await assert.rejects(run(`click the "${name}" Checkbox`), `${way}: ${name}`);
    }
  }
});
