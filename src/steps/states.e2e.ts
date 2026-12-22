// Element states as checks and filters: the new states
// work like "is checked", an element type can say how it shows one, and the snapshot agrees.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { registerCategory } from '../element-types/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { query, Snapshot } from '../snapshot/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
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
    await ok('ensure the "Email" Textbox is invalid');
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
    await ok('ensure the unselected Tab is "Two"');
    // An element type that shows "invalid" its own way (a class), inherited like the rest.
    registerCategory('Card field', {
      roles: ['textbox'],
      tags: ['settable'],
      states: { invalid: '.pb-err' },
    });
    await ok('ensure the "Card" Card Field is invalid');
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

test('every state of an element is told by its row of the state table, as a check and as a filter, both ways', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <label>Agree <input type="checkbox" checked></label><label>News <input type="checkbox"></label>
      <label>Name <input required value="Ada"></label><label>Code <input readonly></label>
      <label>Off <input disabled></label>
      <select aria-label="Size"><option>S</option><option selected>M</option></select>
      <button aria-expanded="true">More</button><button aria-expanded="false">Less</button>
      <details open><summary>Notes</summary>n</details>
      <div aria-busy="true"><button>Loading</button></div>
      <table><tr><td>Ann</td><td></td></tr></table>
      <label>All <input type="checkbox" id="all" checked></label><div role="checkbox" aria-checked="mixed">Some</div>
      <label>Fast <input type="radio" name="how" checked></label><label>Slow <input type="radio" name="how"></label>
      <div role="radiogroup"><div role="radio" aria-checked="true">Red</div><div role="radio" aria-checked="false">Blue</div></div>`);
    // The page's own script draws the dash in a native box; nothing in its markup says so.
    const dash = () => page.locator('#all').evaluate((x: HTMLInputElement) => (x.indeterminate = true));
    await dash();
    const ok = (s: string) => runSentence(page, s, { timeout: 2000 });
    const no = (s: string) => assert.rejects(runSentence(page, s, { timeout: 800 }), s);
    for (const [line, turned] of [
      ['ensure the "Agree" Checkbox is checked', 'ensure the "News" Checkbox is checked'],
      ['ensure the "News" Checkbox is unchecked', 'ensure the "Agree" Checkbox is unchecked'],
      ['ensure the "Name" Textbox is required', 'ensure the "Code" Textbox is required'],
      ['ensure the "Code" Textbox is optional', 'ensure the "Name" Textbox is optional'],
      ['ensure the "Code" Textbox is read-only', 'ensure the "Name" Textbox is read-only'],
      ['ensure the "Name" Textbox is editable', 'ensure the "Code" Textbox is editable'],
      ['ensure the "Off" Textbox is disabled', 'ensure the "Name" Textbox is disabled'],
      ['ensure the "Name" Textbox is enabled', 'ensure the "Off" Textbox is enabled'],
      ['ensure the "Name" Textbox is filled', 'ensure the "Code" Textbox is filled'],
      ['ensure the "Code" Textbox is empty', 'ensure the "Name" Textbox is empty'],
      ['ensure the "M" Option is selected', 'ensure the "S" Option is selected'],
      // One chosen of a group by a tick is checked and selected alike, native or by its role.
      ['ensure the "Fast" Radio is selected', 'ensure the "Slow" Radio is selected'],
      ['ensure the "Slow" Radio is unselected', 'ensure the "Fast" Radio is unselected'],
      ['ensure the "Red" Radio is selected', 'ensure the "Red" Radio is not selected'],
      ['ensure the "Blue" Radio is unselected', 'ensure the "Red" Radio is unselected'],
      ['ensure exactly 2 selected Radios are visible', 'ensure no selected Radio is visible'],
      ['ensure the "More" Button is expanded', 'ensure the "Less" Button is expanded'],
      ['ensure the "Less" Button is collapsed', 'ensure the "More" Button is collapsed'],
      ['ensure the "Notes" Expander is expanded', 'ensure the "Notes" Expander is collapsed'],
      ['ensure the "Loading" Button is busy', 'ensure the "More" Button is busy'],
      ['ensure the 1st Cell is filled', 'ensure the 2nd Cell is filled'],
    ]) {
      await ok(line);
      await no(turned);
    }
    // A box ticked partly is neither checked nor unchecked, whoever says so.
    for (const name of ['All', 'Some']) {
      await no(`ensure the "${name}" Checkbox is checked`);
      await no(`ensure the "${name}" Checkbox is unchecked`);
      await ok(`ensure the "${name}" Checkbox is not checked`);
      await ok(`ensure the "${name}" Checkbox is not unchecked`);
    }
    // Set, it ends as said, whichever way its first press goes.
    for (const [was, to] of [
      [true, 'checked'],
      [false, 'checked'],
      [true, 'unchecked'],
      [false, 'unchecked'],
    ] as const) {
      await page.locator('#all').setChecked(was);
      await dash();
      await ok(`set the "All" Checkbox to "${to}", then ensure the "All" Checkbox is ${to}`);
    }
    // As filters, before the type and after it.
    await ok('ensure the checked Checkbox is the "Agree" Checkbox');
    await ok('ensure the read-only Textbox is the "Code" Textbox');
    await ok('ensure the 1st Textbox that is not required is the "Code" Textbox');
    await ok('ensure the collapsed Button is the "Less" Button');
    await ok('ensure the empty Cell is the 2nd Cell');
    // Focused: what has the focus now.
    await page.focus('input[readonly]');
    await ok('ensure the "Code" Textbox is focused');
    await no('ensure the "Name" Textbox is focused');
  } finally {
    await browser.close();
  }
});

test('full mode ranks what a person sees first; numbering follows the ranking', async () => {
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
    await runSentence(page, 'click a "Go" Button', { mode: 'full' });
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

test('human mode names only what a person sees', async () => {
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
    await runSentence(page, 'enter "a@b.c" into the "Email" Textbox', t);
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
    await runSentence(page, 'click the "Settings" Icon Button', t);
  } finally {
    await browser.close();
  }
});

test('visible means a person can see and read it: the 4 px and contrast floors as settings, the same in both modes', async (t) => {
  const { profile } = await import('../settings/index.ts');
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    profile({ visibility: { text: 4, ink: 1.05 } });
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
    await assert.rejects(run('ensure the "Tiny words" Text is visible'), /too small to read \(3 px\)/);
  }
  // The floors are ordinary settings.
  profile({ visibility: { text: 2, ink: 1 } });
  await runSentence(page, 'ensure the "Tiny words" Text is visible', { timeout: 600, mode: 'full' });
  await runSentence(page, 'ensure the "Faint words" Text is visible', { timeout: 600, mode: 'full' });
});

test('hidden and invisible hold when nothing is found, as Playwright toBeHidden does, on both adapters', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<p>Shown words</p><p hidden>Folded words</p>');
  const h = driverHost(new BrowserDriver(page), process.cwd(), page);
  for (const run of [
    (s: string) => runSentence(page, s, { timeout: 600 }),
    (s: string) => runOnDriver(h, s, { timeout: 600 }),
  ]) {
    // Nothing called that: not shown, so hidden and invisible hold, and so does not visible.
    await run('ensure the "Gone words" Text is hidden');
    await run('ensure the "Gone words" Text is invisible');
    await run('ensure the "Gone words" Text is not visible');
    // Present and not shown: hidden too.
    await run('ensure the "Folded words" Text is hidden');
    // A claim that it is shown fails when nothing is there.
    await assert.rejects(run('ensure the "Gone words" Text is not hidden'));
    await assert.rejects(run('ensure the "Gone words" Text is visible'));
    await assert.rejects(run('ensure the "Shown words" Text is hidden'));
  }
});
