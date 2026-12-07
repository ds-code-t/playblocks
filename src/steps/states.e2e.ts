// Element states as checks and filters (Dan, 2026-12-05 22:16 to 22:29, locked): the new states
// work like "is checked", an element type can say how it shows one, and the snapshot agrees.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { registerCategory } from '../describe/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { query, Snapshot } from '../snapshot/index.ts';
import { runSentence } from './run.ts';

test("states: checks and filters for the new states, and an element type's own way of showing one", async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <label>Email <input aria-invalid="true" required></label>
      <label>Nick <input></label>
      <button aria-pressed="true">Bold</button><button aria-pressed="false">Italic</button>
      <nav><a href="#a" aria-current="page">Home</a><a href="#b">About</a></nav>
      <details open><summary>Open one</summary>x</details>
      <div inert><button>Frozen</button></div>
      <div role="tablist"><button role="tab" aria-selected="true">One</button><button role="tab" aria-selected="false">Two</button></div>
      <label>Card <input class="pb-err"></label>`);
    const ok = (s: string) => runSentence(page, s, { timeout: 2000 });
    await ok('ensure the "Email" Textbox is invalid');
    await ok('ensure the "Email" Textbox is in error');
    await ok('ensure the "Nick" Textbox is valid');
    await ok('ensure the "Nick" Textbox is optional');
    await ok('ensure the "Nick" Textbox is not required');
    await ok('ensure the "Bold" Button is pressed');
    await ok('ensure the "Italic" Button is not pressed');
    await ok('ensure the "Home" Link is current');
    await ok('ensure the "About" Link is not current');
    await ok('ensure the "Two" Tab is unselected');
    // As filters, before the element type.
    await ok('click the pressed Button');
    await ok('ensure the unselected Tab has text "Two"');
    // An element type that shows "invalid" its own way (a class), inherited like the rest.
    registerCategory('Card field', { roles: ['textbox'], states: { invalid: '.pb-err' } });
    await ok('ensure the "Card" Card field is invalid');
    // The snapshot agrees, on any surface's markup.
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    assert.equal(query(snap, 'the invalid Textbox').length, 1);
    assert.equal(query(snap, 'the pressed Button').length, 1);
    assert.equal(query(snap, 'the current Link').length, 1);
    assert.equal(query(snap, 'the inert Button', { mode: 'full' }).length, 1);
  } finally {
    await browser.close();
  }
});

test('full mode ranks what a person sees first; numbering follows the ranking (Dan, 22:30)', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`<div id="out"></div>
      <button style="display:none" onclick="out.textContent='hidden one'">Go</button>
      <button onclick="out.textContent='shown one'">Go</button>
      <button onclick="out.textContent='shown two'">Go</button>`);
    await runSentence(page, 'click the "Go" Button', { mode: 'full' });
    assert.equal(await page.textContent('#out'), 'shown one');
    await runSentence(page, 'click the 2nd "Go" Button', { mode: 'full' });
    assert.equal(await page.textContent('#out'), 'shown two');
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    const all = query(snap, 'the "Go" Button', { mode: 'full' }).map((m) => m.level);
    assert.deepEqual(all, ['visible', 'visible', 'hidden']);
  } finally {
    await browser.close();
  }
});

test('human mode names only what a person sees (Dan, 2026-12-06 01:22)', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`<div id="out"></div>
      <button onclick="out.textContent='pushed'" style="text-indent:-9999px;overflow:hidden;width:80px;height:30px;white-space:nowrap">Submit</button>
      <button aria-label="Settings" onclick="out.textContent='gear'">⚙</button>
      <label>Email <input id="em"></label>
      <button onclick="out.textContent='plain'">Plain</button>`);
    const t = { timeout: 1500 };
    await assert.rejects(runSentence(page, 'click the "Submit" Button', t));
    await assert.rejects(runSentence(page, 'click the "Settings" Button', t));
    await runSentence(page, 'click the "Plain" Button', t);
    await runSentence(page, 'type "a@b.c" into the "Email" Textbox', t);
    // Full mode keeps hidden names; the 1st Button still finds the one whose text is pushed away.
    await runSentence(page, 'click the "Settings" Button', { ...t, mode: 'full' });
    assert.equal(await page.textContent('#out'), 'gear');
    await runSentence(page, 'click the 1st Button', t);
    assert.equal(await page.textContent('#out'), 'pushed');
    // The snapshot (agents, saved captures) applies the same rule.
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    assert.equal(query(snap, 'the "Settings" Button').length, 0);
    assert.equal(query(snap, 'the "Submit" Button').length, 0);
    assert.equal(query(snap, 'the "Plain" Button').length, 1);
    assert.equal(query(snap, 'the "Settings" Button', { mode: 'full' }).length, 1);
    // An element type can allow hidden names (a profile says the gear icon is the Settings Button).
    registerCategory('Icon button', { roles: ['button'], hiddenNames: true });
    await runSentence(page, 'click the "Settings" Icon button', t);
  } finally {
    await browser.close();
  }
});

test('visible means a person can see and read it: the 4 px and contrast floors as settings, the same in both modes (batch 8, G124)', async (t) => {
  const { settings } = await import('./settings.ts');
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    settings({ visibility: { text: 4, ink: 1.05 } });
    await browser.close();
  });
  const page = await browser.newPage();
  await page.setContent(`
    <p id="ok">Plain words</p>
    <p style="font-size:3px">Tiny words</p>
    <p style="color:#fefefe;background:#fff">Faint words</p>
    <div style="transform:scale(0.2);transform-origin:0 0"><p style="font-size:12px">Shrunk words</p></div>`);
  for (const mode of ['human', 'full'] as const) {
    const run = (s: string) => runSentence(page, s, { timeout: 600, mode });
    await run('ensure the "Plain words" Text is visible');
    await run('ensure the "Tiny words" Text is not visible');
    await run('ensure the "Tiny words" Text is invisible');
    await run('ensure the "Faint words" Text is not displayed');
    await run('ensure the "Shrunk words" Text is not visible');
    await assert.rejects(run('ensure the "Tiny words" Text is visible'), /too faint or too small/);
  }
  // The floors are ordinary settings.
  settings({ visibility: { text: 2, ink: 1 } });
  await runSentence(page, 'ensure the "Tiny words" Text is visible', { timeout: 600, mode: 'full' });
  await runSentence(page, 'ensure the "Faint words" Text is visible', { timeout: 600, mode: 'full' });
});
