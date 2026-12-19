// On a real page: async `given` entries in steps, the Close and Dismiss Buttons, the `Custom *`
// fallback, comparison modifiers, `of` as the whole defines it, drag with queries on both sides,
// data elements, and `content` per type.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { defines, withScope } from '../data/index.ts';
import { runSentence } from './run.ts';

async function open(html: string): Promise<{ browser: Browser; page: Page }> {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    ...(process.env.CHR ? { executablePath: process.env.CHR } : {}),
  });
  const page = await browser.newPage();
  await page.setContent(html);
  return { browser, page };
}

test('an async given entry (a subflow) is worked out before the phrase that reads it', async (t) => {
  const { browser, page } = await open('<label>Order <input id="q"></label>');
  t.after(() => browser.close());
  let calls = 0;
  await withScope('step', 'async where', async () => {
    defines({
      orderId: async () => {
        calls++;
        await new Promise((r) => setTimeout(r, 20));
        return `O-${calls}`;
      },
    });
    await runSentence(page, 'enter "{{orderId}}" into the "Order" Textbox', { timeout: 2000 });
  });
  assert.equal(await page.locator('#q').inputValue(), 'O-1');
  assert.equal(calls, 1);
});

test('row 11: Close Button counts a whole x class on a real button; close <element> clicks its Close Button; Dismiss Button is its own type', async (t) => {
  const { browser, page } = await open(`
    <div role="dialog" aria-label="Orders" id="d1"><p>Orders</p><button class="btn x" onclick="this.closest('[role=dialog]').remove()"></button></div>
    <div role="dialog" aria-label="Tools" id="d2"><span class="x"></span><a class="x-tool">t</a></div>
    <button id="dis" aria-label="Dismiss" onclick="this.textContent='gone'">Dismiss</button>`);
  t.after(() => browser.close());
  const ok = (s: string) => runSentence(page, s, { timeout: 500 });
  // A bare x on a span, or x as a prefix, is no close sign.
  await assert.rejects(ok('close the "Tools" Dialog'), /no Close Button/);
  await ok('ensure the Close Button in the "Orders" Dialog exists');
  await ok('close the "Orders" Dialog');
  assert.equal(await page.locator('#d1').count(), 0);
  await ok('click the Dismiss Button');
  assert.equal(await page.locator('#dis').textContent(), 'gone');
});

test('row 9: an unknown type name goes through Custom *: tried as a custom tag, noted under the hood', async (t) => {
  const { browser, page } = await open(`
    <order-card id="o1">Big order <button>Open</button></order-card>
    <order-card id="o2">Small order</order-card>
    <div class="order-card">Not a tag</div>`);
  t.after(() => browser.close());
  await runSentence(page, 'ensure the Order Card containing "Small order" is visible', { timeout: 1000 });
  await runSentence(page, 'click the "Open" Button in the Order Card containing "Big order"', {
    timeout: 1000,
  });
  await assert.rejects(
    runSentence(page, 'ensure the Order Card containing "Not a tag" is visible', { timeout: 300 }),
  );
});

test('row 3: comparison modifiers on a page: loosely per comparison, the comparison setting, a profile override of verify noted', async (t) => {
  const { browser, page } = await open('<table><tr><td>Order DONE</td></tr></table>');
  t.after(() => browser.close());
  const { setSettings } = await import('./settings.ts');
  const { currentScope } = await import('../data/index.ts');
  const { defineDefinition, resetDefinitions } = await import('../lexicon/index.ts');
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  await assert.rejects(ok('ensure the Cell containing "order done"'));
  await ok('ensure the Cell loosely contains "order done"');
  await withScope('step', 'lenient', async () => {
    setSettings(currentScope(), { comparison: 'loosely' });
    await ok('ensure the Cell containing "order done"');
  });
  t.after(() => resetDefinitions());
  defineDefinition('modifier', 'numerically', (h, w, _x, base) => base(h.toLowerCase(), w.toLowerCase()));
  await ok('ensure the Cell containing "order done"');
});

test('G167: of means what the whole defines: the Label tied to a Textbox, the Column Header above a Cell, else in', async (t) => {
  const { browser, page } = await open(`
    <label>Other label</label>
    <label for="e">E-mail address</label><input id="e">
    <table><tr><th>Name</th><th>Price</th></tr><tr><td>Ada</td><td>5</td></tr></table>
    <div role="row" id="r"><span role="cell">x1</span></div>`);
  t.after(() => browser.close());
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  await ok('ensure the Label of the "E-mail address" Textbox contains "E-mail"');
  await assert.rejects(ok('ensure the Label of the "E-mail address" Textbox contains "Other"'));
  await ok('ensure the Column Header of the Cell containing "5" contains "Price"');
  await assert.rejects(ok('ensure the Column Header of the Cell containing "5" contains "Name"'));
  await ok('ensure the Cell of the Row containing "x1" contains "x1"');
  // Without a definition for the pair, of is in: a Label is not inside a Textbox.
  await assert.rejects(ok('ensure the Label in the "E-mail address" Textbox exists'));
});

test('G177: drag with locked-grammar queries on both sides; one quantified slot', async (t) => {
  const { browser, page } = await open(`
    <style>.card{width:80px;height:30px;margin:4px;background:#ddd}.panel{width:200px;height:80px;margin:8px;border:1px solid}</style>
    <div class="card" role="listitem">Card A</div><div class="card" role="listitem">Card B</div><div class="card" role="listitem">Card C</div>
    <section class="panel" aria-label="P1" role="region">P1</section><section class="panel" aria-label="P2" role="region">P2</section>
    <div id="log"></div>
    <script>
      let held = null;
      document.addEventListener('mousedown', (e) => { held = e.target.closest('.card'); });
      document.addEventListener('mouseup', (e) => {
        const p = document.elementFromPoint(e.clientX, e.clientY)?.closest('.panel');
        if (held && p) document.getElementById('log').textContent += held.textContent + '>' + p.textContent.trim().slice(0, 2) + ';';
        held = null;
      });
    </script>`);
  t.after(() => browser.close());
  // By hand: the mouse pressed on one and released on the other (before any drag, which leaves the
  // browser's own mouse state behind it).
  for (const s of [
    { step: 'press the mouse on the 3rd Item' },
    { step: 'release the mouse on the Region #2' },
  ])
    await runSentence(page, s.step, { timeout: 1000 });
  assert.equal(await page.locator('#log').textContent(), 'Card C>P2;');
  await page.evaluate(() => (document.getElementById('log')!.textContent = ''));
  const { parseSentence } = await import('./grammar.ts');
  assert.throws(() => parseSentence('drag every Item to every Region'), /quantifier in two slots/);
  await runSentence(page, 'drag the 2nd Item to the Region #2', { timeout: 1000 });
  assert.equal(await page.locator('#log').textContent(), 'Card B>P2;');
  await page.evaluate(() => (document.getElementById('log')!.textContent = ''));
  await runSentence(page, 'drag every Item containing "A" to the 1st Region', { timeout: 1000 });
  assert.equal(await page.locator('#log').textContent(), 'Card A>P1;');
});

test('row 16: Data Table, Data Row and Data Cell in steps, beside the page', async (t) => {
  const { browser, page } = await open('<p>Orders</p>');
  t.after(() => browser.close());
  const { data } = await import('../data/index.ts');
  data.set('orders', [
    { id: 'O-1', buyer: 'Ada' },
    { id: 'O-2', buyer: 'Bo' },
  ]);
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  await ok('ensure the Data Row containing "Ada" in {{orders}} exists');
  await ok('ensure the "buyer" Data Cell of the Data Row #2 in {{orders}} equals "Bo"');
  await ok('ensure every Data Row in {{orders}} contains "O-"');
  await assert.rejects(ok('ensure the Data Row containing "Cy" in {{orders}} exists'));
  await assert.rejects(ok('click the Data Row #1 in {{orders}}'), /a value cannot be acted on/);
});

test('row 8: content is definable per type (a Textbox its value, a project type an attribute)', async (t) => {
  const { browser, page } = await open(
    '<label>Name <input value="Ada"></label><img class="logo" alt="Acme logo" src="data:,">',
  );
  t.after(() => browser.close());
  const { registerCategory, unregisterCategory } = await import('../describe/index.ts');
  registerCategory('Logo', { roles: [], css: 'img.logo', content: 'alt' });
  t.after(() => unregisterCategory('Logo'));
  const ok = (s: string) => runSentence(page, s, { timeout: 300 });
  await ok('ensure the "Name" Textbox content equals "Ada"');
  await ok('ensure the Logo content equals "Acme logo"');
});
