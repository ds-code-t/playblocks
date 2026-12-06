// Error, warning and info markers as checks (Dan, 2026-12-06 01:47, call 19): a marker is linked
// to a field or placed next to it; another field's marker does not count; an element type can
// say how a marker looks; the snapshot (desktop path) agrees.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { registerCategory, unregisterCategory } from '../describe/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { markersIn, queryOne, Snapshot } from '../snapshot/index.ts';
import { runSentence } from './run.ts';

test('markers: errors, warnings and info attached to a field', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <form>
        <div class="row"><label for="e">Email</label><input id="e" aria-errormessage="em" aria-invalid="true">
          <span id="em">Email is required</span></div>
        <div class="row"><label for="p">Password</label><input id="p" aria-describedby="ph">
          <small id="ph" class="hint">At least 8 letters</small></div>
        <div class="row"><label for="n">Name</label><input id="n">
          <div class="warning-text">Looks short</div></div>
        <div class="row"><label for="c">City</label><input id="c"></div>
        <div class="row"><label for="z">Zip</label><input id="z"><span class="note-bad" hidden>Bad zip</span></div>
        <div class="row"><label for="q">Phone</label><input id="q"><span class="note-bad">Bad phone</span></div>
      </form>`);
    const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
    const bad = async (s: string) => assert.rejects(() => ok(s));
    await ok('ensure the "Email" Textbox has an error');
    await ok('ensure the "Email" Textbox has an error "is required"');
    await bad('ensure the "Email" Textbox has an error "too long"');
    await ok('ensure the "Password" Textbox has info "8 letters"');
    await ok('ensure the "Password" Textbox has no error');
    await ok('ensure the "Name" Textbox has a warning "short"');
    await ok('ensure the "City" Textbox has no error');
    await ok('ensure the "City" Textbox has no warning');
    await bad('ensure the "City" Textbox has an error');
    // An element type sets the look: hidden markers never count.
    registerCategory('Error', { roles: ['generic'], css: '.note-bad' });
    await ok('ensure the "Zip" Textbox has no error');
    await ok('ensure the "Phone" Textbox has an error "Bad phone"');
    // The snapshot path (desktop apps and stored pages) finds the same.
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    const email = snap.node(queryOne(snap, 'the "Email" Textbox').ref);
    assert.deepEqual(markersIn(snap, email, 'error').words, ['Email is required']);
    const city = snap.node(queryOne(snap, 'the "City" Textbox').ref);
    assert.deepEqual(markersIn(snap, city, 'error').words, []);
  } finally {
    await browser.close();
  }
});

test('live state versus attributes: plain words read what a person sees now (call 19)', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <label>Name <input value="Old"></label>
      <label>City <input></label>
      <label>Zip <input></label>
      <label><input type="checkbox" checked> Terms</label>
      <label><input type="checkbox"> News</label>`);
    const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
    const bad = async (s: string) => assert.rejects(() => ok(s));
    await ok('overwrite the "Name" Textbox with "New"');
    await ok('enter "Paris" into the "City" Textbox');
    await ok('click the "Terms" Checkbox');
    await ok('click the "News" Checkbox');
    // Plain words: the live value and state.
    await ok('ensure the "Name" Textbox has value "New"');
    await ok('ensure the "Terms" Checkbox is unchecked');
    await ok('ensure the "News" Checkbox is checked');
    // Named under the hood: the HTML attribute, still the starting value.
    await ok('ensure the "Name" Textbox has the value attribute "Old"');
    await bad('ensure the "Name" Textbox has the value attribute "New"');
    await ok('ensure the "Terms" Checkbox has the checked attribute');
    await ok('ensure the "News" Checkbox has no checked attribute');
    // "filled" and "empty" as filters read the live value too.
    await ok('ensure the 2nd filled Textbox has value "Paris"');
    await ok('ensure the empty Textbox has value ""');
    await ok('enter "75001" into the empty Textbox');
    await ok('ensure the "Zip" Textbox has value "75001"');
    await bad('ensure the empty Textbox exists');
    // The snapshot keeps both, each with its source.
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    const name = snap.node(queryOne(snap, 'the "Name" Textbox').ref);
    assert.equal(name.value, 'New');
    assert.equal(name.el.getAttribute('value'), 'Old');
  } finally {
    await browser.close();
  }
});

test('hints name the project type (call 20); slide-out menus follow the expandable rule (call 16)', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <details><summary>Shipping</summary><label>Street <input></label></details>
      <button aria-controls="side" aria-expanded="false" onclick="document.getElementById('side').style.transform='none';this.setAttribute('aria-expanded','true')">Menu</button>
      <nav id="side" style="position:fixed;left:0;top:0;width:200px;transform:translateX(-100%)"><a href="#s">Settings</a></nav>`);
    const run = (s: string) => runSentence(page, s, { timeout: 1000 });
    await assert.rejects(() => run('enter "x" into the "Street" Textbox'), /click the "Shipping" Text/);
    registerCategory('Toggle', { roles: [], css: 'summary' });
    try {
      await assert.rejects(() => run('enter "x" into the "Street" Textbox'), /click the "Shipping" Toggle/);
    } finally {
      unregisterCategory('Toggle');
    }
    // The slide-out menu is not visible and is never opened on its own.
    await assert.rejects(() => run('click the "Settings" Link'), /click the "Menu" Button/);
    assert.equal(
      await page.locator('#side').evaluate((e) => (e as HTMLElement).style.transform),
      'translateX(-100%)',
    );
    await run('click the "Menu" Button');
    await run('click the "Settings" Link');
  } finally {
    await browser.close();
  }
});

test('a closed tab: fails at once with the tab to select, or selects it when reveal allows (Grok, part 3)', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  const { settings } = await import('./settings.ts');
  try {
    const page = await browser.newPage();
    await page.setContent(`<div role="tablist">
      <button role="tab" aria-selected="true" aria-controls="p1">One</button>
      <button role="tab" aria-selected="false" aria-controls="p2">Two</button></div>
      <div id="p1" role="tabpanel"><button>Shown</button></div>
      <div id="p2" role="tabpanel" hidden><button onclick="this.textContent='done'">Inside tab</button></div>
      <script>for (const b of document.querySelectorAll('[role=tab]')) b.onclick = () => { for (const x of b.parentElement.children) { x.setAttribute('aria-selected', String(x === b)); document.getElementById(x.getAttribute('aria-controls')).hidden = x !== b; } };</script>`);
    const t0 = Date.now();
    await assert.rejects(
      () => runSentence(page, 'click the "Inside tab" Button', { timeout: 3000 }),
      /a person would first click the "Two" Tab/,
    );
    assert.ok(Date.now() - t0 < 2500, 'it fails at once, not at the time-out');
    settings({ reveal: { select: true } });
    await runSentence(page, 'click the "Inside tab" Button', { timeout: 3000 });
    assert.equal(await page.locator('#p2 button').textContent(), 'done');
  } finally {
    settings({ reveal: { select: false } });
    await browser.close();
  }
});
