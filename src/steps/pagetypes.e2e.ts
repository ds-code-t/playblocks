// On a real page: a label wrapped round a dropdown, the close sign, Selection and Option, named
// variants, states as filters and as checks, and Main Area with built-in profiles per frame.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import { runSentence } from './run.ts';

async function launch(): Promise<Browser> {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

test('a label wrapped round a dropdown names it by its own words, not the options', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <label>Country <select><option>France</option><option>Spain</option></select></label>
      <label>Size <select class="pick"><option>SM</option><option>LG</option></select></label>`);
    const ok = (s: string) => runSentence(page, s, { timeout: 2000 });
    await ok('select "Spain" from the "Country" Dropdown');
    assert.equal(await page.locator('select').first().inputValue(), 'Spain');
    await ok('ensure the "Country" Dropdown is displayed');
    registerCategory('Picker', { query: 'css=select.pick', tags: ['choosable'] });
    await ok('select "LG" from the "Size" Picker');
    assert.equal(await page.locator('select.pick').inputValue(), 'LG');
    await ok('ensure the "Size" Picker is displayed');
  } finally {
    await browser.close();
  }
});

test('"x" in a class name is no close sign; the drawn glyph and icon names still are', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <div class="x-panel"><button class="x-btn x-btn-default" onclick="this.dataset.hit=1"><span class="x-btn-inner"></span></button>
      <span class="x-tool x-tool-close" role="button" tabindex="0" style="display:inline-block;width:16px;height:16px" onclick="this.dataset.hit=1"></span></div>
      <button class="bi bi-x" id="b2" onclick="this.dataset.hit=1" style="width:20px;height:20px"></button>
      <button id="b3" onclick="this.dataset.hit=1">×</button>`);
    const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
    await ok('click every Close Button');
    assert.equal(await page.locator('.x-btn').getAttribute('data-hit'), null);
    assert.equal(await page.locator('.x-tool-close').getAttribute('data-hit'), '1');
    assert.equal(await page.locator('#b2').getAttribute('data-hit'), '1');
    assert.equal(await page.locator('#b3').getAttribute('data-hit'), '1');
  } finally {
    await browser.close();
  }
});

test('Selection, Dropdown selection, and an Option is displayed when a person could pick it', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <label>Country <select id="c"><option>Spain</option><option selected>France</option><option disabled>Mars</option></select></label>
      <div role="radiogroup" aria-label="Plan"><label><input type="radio" name="p">Basic</label><label><input type="radio" name="p" checked>Pro</label></div>
      <div role="tablist"><button role="tab" aria-selected="false">One</button><button role="tab" aria-selected="true">Two</button></div>`);
    const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
    const bad = async (s: string) => assert.rejects(() => runSentence(page, s, { timeout: 500 }));
    await ok('ensure the Selection in the "Country" Dropdown is "France"');
    await ok('ensure the "Country" Dropdown containing the "France" Selection is displayed');
    await ok('ensure the Dropdown Selection is "France"');
    // It is called by its dropdown, never by what is chosen.
    await ok('ensure the "Country" Dropdown Selection is "France"');
    await bad('ensure the "France" Dropdown Selection is displayed');
    await ok('ensure the "Pro" Selection is displayed');
    await ok('ensure the "Two" Selection is displayed');
    await bad('ensure the "One" Selection is displayed');
    await ok('ensure the "Spain" Option is displayed');
    await bad('ensure the "Mars" Option is displayed');
    await ok('select "Spain" from the "Country" Dropdown');
    await ok('ensure the Dropdown Selection is "Spain"');
    await bad('ensure the Selection in the "Country" Dropdown is "France"');
  } finally {
    await browser.close();
  }
});

test('a variant is matched by itself; a type of its own names one kind in a step', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <label>Tags <select id="t" multiple><option>Red</option><option>Blue</option></select></label>
      <label>Fruit <select id="f"><option>Apple</option><option>Pear</option></select></label>
      <label for="pet">Pet</label><input id="pet" list="pets"><datalist id="pets"><option>Cat</option></datalist>
      <label for="city">City</label><input id="city" role="combobox" aria-autocomplete="list" aria-expanded="false">`);
    const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
    const bad = async (s: string, re: RegExp) =>
      assert.rejects(() => runSentence(page, s, { timeout: 500 }), re);
    // The Dropdown is every kind.
    for (const name of ['Tags', 'Fruit', 'Pet', 'City'])
      await ok(`ensure the "${name}" Dropdown is displayed`);
    // One kind, named in steps: a type found by the variant's find rule.
    registerCategory('Pick List', { roles: [], variants: [{ ref: 'dropdown/multiselect' }] });
    registerCategory('Filter Box', { roles: [], variants: [{ ref: 'dropdown/searchable' }] });
    await ok('ensure the "Tags" Pick List is displayed');
    await ok('ensure the "City" Filter Box is displayed');
    await bad('ensure the "Fruit" Pick List is displayed', /./);
    await bad('ensure the "Pet" Filter Box is displayed', /./);
    assert.equal(await page.locator('select').count(), 2);
    // A project's own variants bring their own state slots, used for the elements they match.
    registerCategory('Toggle box', {
      roles: ['checkbox', 'switch'],
      tags: ['checkable'],
      variants: {
        fancy: { query: 'css=.fancy', states: { checked: '.is-on' } },
      },
    });
    await page.setContent(`
      <span role="switch" class="fancy is-on" aria-checked="false" aria-label="Wifi" tabindex="0">Wifi</span>
      <label><input type="checkbox" checked> Sound</label>`);
    await ok('ensure the "Wifi" Toggle Box is checked');
    await ok('ensure the "Sound" Toggle Box is checked');
    // What it holds is whether it is ticked, by that slot too; what it is called is its label.
    await ok('ensure the "Wifi" Toggle Box is "true"');
    await bad('ensure the "Wifi" Toggle Box is "false"', /is true, not "false"/);
    await ok('ensure the "Wifi" Toggle Box value is "true"');
    await ok('ensure every Toggle Box is "true"');
    await ok(`ensure the 1st checked Toggle Box's label is "Wifi"`);
    await ok('save the "Wifi" Toggle Box as "k", then ensure {{k}} is "true"');
  } finally {
    for (const t of ['Pick List', 'Filter Box', 'Toggle box']) unregisterCategory(t);
    await browser.close();
  }
});

test('each state gives the same answer as a filter and as a check', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <label><input type="checkbox" checked> A</label><label><input type="checkbox"> B</label>
      <label>C <input required value="x"></label><label>D <input readonly></label><label>E <input disabled></label>
      <button aria-expanded="true">F</button><button aria-expanded="false">G</button>
      <div role="tablist"><button role="tab" aria-selected="true">H</button><button role="tab" aria-selected="false">I</button></div>
      <button aria-pressed="true">J</button><label>K <input aria-invalid="true"></label>`);
    const of: Record<string, string[]> = {
      Checkbox: ['A', 'B'],
      Textbox: ['C', 'D', 'E', 'K'],
      Button: ['F', 'G', 'J'],
      Tab: ['H', 'I'],
    };
    const cases: [string, string, string[]][] = [
      ['Checkbox', 'checked', ['A']],
      ['Checkbox', 'unchecked', ['B']],
      ['Textbox', 'required', ['C']],
      ['Textbox', 'read-only', ['D']],
      ['Textbox', 'disabled', ['E']],
      ['Textbox', 'enabled', ['C', 'D', 'K']],
      ['Textbox', 'filled', ['C']],
      ['Textbox', 'empty', ['D', 'E', 'K']],
      ['Textbox', 'invalid', ['K']],
      ['Button', 'expanded', ['F']],
      ['Button', 'collapsed', ['G']],
      ['Tab', 'selected', ['H']],
      ['Button', 'pressed', ['J']],
    ];
    for (const [type, st, want] of cases) {
      for (const n of of[type]) {
        const asFilter = await runSentence(page, `ensure the ${st} "${n}" ${type} exists`, { timeout: 300 })
          .then(() => true)
          .catch(() => false);
        const asCheck = await runSentence(page, `ensure the "${n}" ${type} is ${st}`, { timeout: 300 })
          .then(() => true)
          .catch(() => false);
        assert.equal(asFilter, asCheck, `${n} ${type} ${st}: filter ${asFilter}, check ${asCheck}`);
        assert.equal(asCheck, want.includes(n), `${n} ${type} ${st}`);
      }
    }
  } finally {
    await browser.close();
  }
});

test('Main Area, look everywhere, built-in profiles per frame', async () => {
  const browser = await launch();
  const { profilesOn } = await import('./packs.ts');
  const { pageFrame } = await import('./capture.ts');
  const { driverHost, runOnDriver } = await import('./ondriver.ts');
  const { BrowserDriver } = await import('../driver-browser/index.ts');
  const { profile } = await import('../settings/index.ts');
  try {
    const page = await browser.newPage();
    const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
    const bad = async (s: string, why: RegExp = /./) =>
      assert.rejects(
        () => runSentence(page, s, { timeout: 500 }),
        (e: Error & { possibleCause?: string }) => why.test(`${e.message} | ${e.possibleCause}`),
      );
    const profiles = async () => profilesOn((await pageFrame(page)).snap);
    /** The same line as a live session runs it. */
    const session = (s: string) =>
      runOnDriver(driverHost(new BrowserDriver(page), process.cwd(), page), s, { timeout: 500 });
    // No Main Area: a step looks everywhere, frames included.
    await page.setContent(`<button>Top</button>
      <iframe id="pay" srcdoc="<button onclick='this.textContent=&quot;Paid&quot;'>Pay</button>"></iframe>`);
    await page.frameLocator('#pay').locator('button').waitFor();
    await ok('click the "Pay" Button');
    assert.equal(await page.frameLocator('#pay').locator('button').textContent(), 'Paid');
    // A Main Area defined: every step starts there (a frame means its inside).
    registerCategory('Main Area', { query: 'css=iframe#work' });
    try {
      await page.setContent(`<button>Save</button><button>Only outside</button>
        <iframe id="work" srcdoc="<button onclick='this.textContent=&quot;Saved&quot;'>Save</button>"></iframe>`);
      await page.frameLocator('#work').locator('button').waitFor();
      await ok('click the "Save" Button');
      assert.equal(await page.frameLocator('#work').locator('button').textContent(), 'Saved');
      await bad(
        'click the "Only outside" Button',
        /outside the Main Area.*looks when nothing says where to look; `… in the Default Context` looks on the whole page/,
      );
      await ok('click the "Only outside" Button in the Default Context');
      await session('ensure the "Saved" Button is visible');
      await assert.rejects(session('click the "Only outside" Button'), /in the Main Area \(n\d+, iframe\)/);
      // The Main Area drawn while the step waits is where it looks from then on.
      await page.setContent('<button>Save</button><p id="at"></p>');
      await page.evaluate(() => {
        setTimeout(() => {
          document.getElementById('at')!.innerHTML =
            '<iframe id="work" srcdoc="<button>Late</button>"></iframe>';
        }, 300);
      });
      await runSentence(page, 'click the "Late" Button', { timeout: 3000 });
      await bad('click the "Save" Button');
    } finally {
      unregisterCategory('Main Area');
    }
    // Built-in profiles per frame: Pega's markers inside a frame switch Pega on, and its Main Area.
    const pega = `<div data-node-id='a' class='pzLayout'><span class='dataLabelForRead'>Case</span></div>`;
    await page.setContent(`<div class="slds-card"><lightning-card></lightning-card></div>
      <iframe id="PegaGadget0Ifr" srcdoc="${pega}<button onclick='this.textContent=&quot;Done&quot;'>Submit</button>"></iframe>
      <button>Submit</button>`);
    await page.frameLocator('#PegaGadget0Ifr').locator('button').waitFor();
    assert.deepEqual(
      (await profiles()).frames.map((f) => [f.frame, f.on]),
      [
        ['the page', ['salesforce']],
        ['frame "PegaGadget0Ifr"', ['pega']],
      ],
    );
    await ok('click the "Submit" Button');
    assert.equal(await page.frameLocator('#PegaGadget0Ifr').locator('button').textContent(), 'Done');
    await session('click the "Done" Button');
    await bad(
      'click the "Submit" Button',
      /the built-in profile pega gives this page one; builtInProfiles: \{ pega: 'off' \}/,
    );
    // Pinned off by the setting.
    profile({ builtInProfiles: { pega: 'off' } });
    assert.deepEqual((await profiles()).on, ['salesforce']);
    await ok('click the "Submit" Button');
    profile({ builtInProfiles: {} });
    // Markers inside shadow roots count; a weak marker alone switches nothing on.
    await page.setContent(
      `<div id="h"></div><div data-id="r1"></div><div data-id="r2"></div><div class="ms-Grid"></div>`,
    );
    await page.evaluate(() => {
      const r = document.getElementById('h')!.attachShadow({ mode: 'open' });
      r.innerHTML = '<now-button></now-button><sn-polaris-layout></sn-polaris-layout>';
    });
    assert.deepEqual(
      (await profiles()).on,
      ['servicenow'],
      'in the shadow root; data-id and ms- are not enough',
    );
  } finally {
    await browser.close();
  }
});

test("a type of the project's own is the page where its rule finds the body or the root, as it is a box", async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
    const bad = (s: string) => assert.rejects(() => runSentence(page, s, { timeout: 300 }), s);
    registerCategory('Dark Page', { css: '.dark' });
    const holds = `<h1>Shop</h1><button onclick="this.textContent = 'Gone'">Go</button>`;
    const on = 'class="dark toast-open" onmousedown="this.dataset.hit = 1"';
    for (const html of [
      `<html ${on}><body>${holds}</body></html>`,
      `<html><body ${on}>${holds}</body></html>`,
      `<html><body><div ${on}>${holds}</div></body></html>`,
    ]) {
      await page.setContent(`<!doctype html>${html}`);
      await bad('ensure no Dark Page exists');
      await bad('ensure the Dark Page is not visible');
      await ok("ensure the Dark Pages' count is 1");
      await ok('ensure the Dark Page contains "Shop"');
      await bad('ensure the Dark Page does not contain "Shop"');
      await ok('click the "Go" Button in the Dark Page');
      await ok('in the Dark Page, ensure the "Gone" Button is visible');
      await page.evaluate(() => delete document.querySelector<HTMLElement>('.dark')!.dataset.hit);
      await ok('click the Dark Page');
      assert.equal(await page.locator('.dark').getAttribute('data-hit'), '1', html);
      // The theme taken off, there is none, in the lines that found one too.
      await page.evaluate(() => document.querySelector('.dark')!.classList.remove('dark'));
      await ok('ensure no Dark Page exists');
      await bad('ensure the Dark Page exists');
    }
    // A class on the page says what is on it, and makes it no Toast, by its words neither.
    await page.setContent(`<!doctype html><html><body ${on}>${holds}</body></html>`);
    await ok('ensure no Toast exists');
    await bad('ensure the "Shop" Toast exists');
  } finally {
    unregisterCategory('Dark Page');
    await browser.close();
  }
});
