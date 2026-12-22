// The words-first locator in steps on a live page, in
// Chromium and Firefox: the research cases (scripts/fixtures/proglocator/cases.html), each with one
// right answer, found through the ordinary step machinery; then the catalog's new types, linked
// names, names in attributes, look-named buttons, rows by a label column and the predicate words.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { type Browser, chromium, firefox, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import { pageFrame } from './capture.ts';
import { registerEngine } from './pagequery.ts';
import { runSentence } from './run.ts';
import { profile } from '../settings/index.ts';
import { query, type SNode } from '../snapshot/index.ts';

const CASES = readFileSync(
  join(import.meta.dirname, '../../scripts/fixtures/proglocator/cases.html'),
  'utf8',
);

/** Description -> the id of the one right answer (mode: full where the name is hidden by design). */
const RIGHT: [string, string, ('human' | 'full')?][] = [
  ['the "Submit order" Button', 'b-own'],
  ['the "Subscribe" Button', 'b-split'],
  ['the "Delete" Button', 'b-icon', 'full'],
  ['the "Print" Button', 'b-img', 'full'],
  ['the "Email" Textbox', 't-for'],
  ['the "Phone" Textbox', 't-wrap'],
  ['the "Postal code" Textbox', 't-lb'],
  ['the "Search orders" Textbox', 't-ph'],
  ['the "Account number" Textbox', 't-above'],
  ['the "First name" Textbox', 't-first'],
  ['the "Last name" Textbox', 't-last'],
  ['the "Accept terms" Checkbox', 'c-terms'],
  ['the "Share data" Checkbox', 'c-share'],
  ['the "City:" Textbox', 't-colon'],
  ['the "City" Textbox', 't-colon'],
  ['the "Country" Dropdown', 's-country'],
  ['the "Yes" Radio in the "Contact by phone" Group', 'r-phone-yes'],
  ['the "Yes" Radio', 'r-email-yes'],
  ['the "Save" Button', 'b-save-main'],
  ['the "Archive" Button', 'b-archive'],
  ['the "Edit" Button in the Row containing "Bob"', 'b-edit-bob'],
  ['the "Amount" Cell in the "Di" Row', 'dg-di-amount'],
  ['the "Amount" Cell in the "Fay" Row', 'dr-fay-amount'],
  ['the "Amount" Cell in the "Gus" Row', 'mt-gus-amount'],
  ['the "Q2" Cell in the "Revenue" Row', 'rh-rev-q2'],
  ['the "Owner" Field', 'kv-owner'],
  ['the "Due date" Field', 'ro-due'],
  ['the "Priority" Field', 'dl-priority'],
  ['the "Refresh" Button', 'sh-refresh'],
  ['the "Checkout" Button', 'b-covered'],
];

/** Firefox is tech debt (testing is Chrome only): its tests run where it is installed and skip elsewhere. */
const noFirefox = (which: 'chromium' | 'firefox') =>
  which === 'firefox' && !existsSync(firefox.executablePath()) && 'Firefox is not installed here (tech debt)';

async function launch(which: 'chromium' | 'firefox'): Promise<Browser> {
  if (which === 'firefox') return firefox.launch();
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

/** What a description names in the frame now, in its order. */
async function found(page: Page, d: string, mode: 'human' | 'full' = 'human'): Promise<SNode[]> {
  const { snap } = await pageFrame(page);
  return query(snap, d, { mode }).map((m) => snap.node(m.ref));
}
async function idOf(page: Page, d: string, mode: 'human' | 'full' = 'human'): Promise<string> {
  return (await found(page, d, mode))[0]?.el.getAttribute('id') ?? '(none)';
}

for (const which of ['chromium', 'firefox'] as const) {
  test(`words first, ${which}: the research cases find their one right answer`, {
    skip: noFirefox(which),
  }, async (t) => {
    await registerEngine();
    const browser = await launch(which);
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.setContent(CASES);
    const wrong: string[] = [];
    for (const [d, want, mode] of RIGHT) {
      const got = await idOf(page, d, mode);
      if (got !== want) wrong.push(`${d}: got ${got}, want ${want}`);
    }
    assert.deepEqual(wrong, []);
    // A Field is also a table cell under its column header: the Bob row's Amount.
    assert.equal(
      await page
        .locator('#tbl tbody tr')
        .nth(1)
        .locator('td')
        .nth(1)
        .evaluate((el, d) => el.textContent === d, '7.50'),
      true,
    );
    const [field] = await found(page, 'the "Amount" Field in the Row containing "Bob"');
    assert.equal(field.text, '7.50');
    // With no Main Area defined a step looks everywhere, frames included.
    await runSentence(page, 'click the "Coupon" Textbox', { timeout: 1500 });
    // A virtual grid: what is not drawn is not there.
    await assert.rejects(runSentence(page, 'click the "Item 2500" Cell', { timeout: 800 }));
  });
}

const CATALOG = `
<header><button class="navbar-toggler" id="hb"><span>☰</span></button>
  <button id="kebab" aria-label="Row actions"><span class="material-icons">more_vert</span></button>
  <button id="x"><svg viewBox="0 0 24 24"><use href="#icon-close"></use></svg></button>
  <button id="gear"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg></button>
</header>
<div role="tablist"><button role="tab" id="t1" aria-controls="p1" aria-selected="true">Summary</button><button role="tab" id="t2" aria-controls="p2">Billing</button></div>
<div role="tabpanel" id="p1">Overview here</div>
<div role="tabpanel" id="p2"><iframe id="billing-frame" srcdoc="<p>Invoices</p>"></iframe></div>
<iframe id="pyWorkArea" srcdoc="<p>Work</p>"></iframe>
<h2>Totals</h2><div role="region" id="totals"><p>Total <b>42</b></p></div>
<div class="alert alert-danger" role="alert" id="ban-err">Error: the card was declined</div>
<div class="alert alert-info" id="ban-info">Saved drafts are kept for 30 days</div>
<div class="toast" id="toast">Copied</div>
<span class="badge" id="badge">New</span>
<table id="num"><tr><th>#</th><th>Item</th><th>Qty</th></tr>
<tr><td>1</td><td>Pens</td><td id="q1">4</td></tr><tr><td>2</td><td>Ink</td><td id="q2">9</td></tr></table>
<table id="plain"><tr><th>Item</th><th>Qty</th></tr><tr id="r-ann"><td>Ann</td><td>3</td></tr><tr id="r-bo"><td>Bo</td><td>5</td></tr></table>
<p id="hidden-p" style="display:none">Hidden words</p>
<a href="#1" id="l1">One</a><a href="#2" id="l2" style="visibility:hidden">Two</a>
`;

for (const which of ['chromium', 'firefox'] as const) {
  test(`the catalog, ${which}: look-named buttons, linked names, attribute names, rows, severity, predicates`, {
    skip: noFirefox(which),
  }, async (t) => {
    await registerEngine();
    const browser = await launch(which);
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.setContent(CATALOG);
    // Buttons named by their look: glyph, icon-font ligature, sprite symbol, then the picture.
    assert.equal(await idOf(page, 'the Hamburger Button'), 'hb');
    assert.equal(await idOf(page, 'the More Button'), 'kebab');
    assert.equal(await idOf(page, 'the Kebab'), 'kebab');
    assert.equal(await idOf(page, 'the Close Button'), 'x');
    assert.equal(await idOf(page, 'the Settings Button'), 'gear', 'the picture match, last resort');
    // Linked names: a tab names its panel; a frame inside a tab panel takes the tab's name.
    assert.equal(await idOf(page, 'the "Billing" Tab Panel'), 'p2');
    assert.equal(await idOf(page, 'the "Billing" Frame'), 'billing-frame');
    // Names inside attributes, cleaned: pyWorkArea is "work area" (platform prefix dropped).
    assert.equal(await idOf(page, 'the "work area" Frame'), 'pyWorkArea');
    // A heading just before a Section names it; contains as a relation.
    assert.equal(await idOf(page, 'the "Totals" Section containing the "42" Text'), 'totals');
    assert.equal(await idOf(page, 'the "Totals" Section containing the "43" Text'), '(none)');
    // Severity: one rule, strongest clue first; colour never alone.
    assert.equal(await idOf(page, 'the Error Banner'), 'ban-err');
    assert.equal(await idOf(page, 'the Info Banner'), 'ban-info');
    assert.equal(await idOf(page, 'the "Copied" Toast'), 'toast');
    assert.equal(await idOf(page, 'the "New" Badge'), 'badge');
    // Rows: a numbered column names its rows; otherwise a row is its whole text.
    await runSentence(page, 'ensure the "Qty" Cell in the "2" Row is "9"', { timeout: 3000 });
    await runSentence(page, 'ensure the "Qty" Cell in the Row containing "Bo" is "5"', {
      timeout: 3000,
    });
    await assert.rejects(runSentence(page, 'click the "Qty" Cell in the "Bo" Row', { timeout: 800 }));
    // Header cells are their own types: Cell is a value cell only.
    assert.equal(await idOf(page, 'the "Qty" Cell in the "1" Row'), 'q1');
    assert.equal((await found(page, 'the "Qty" Column Header'))[0].text, 'Qty');
    // The predicate words.
    await runSentence(page, 'ensure the "Gone" Text is not displayed', { timeout: 500 });
    await runSentence(page, 'ensure the "Hidden words" Text is not displayed', { timeout: 500 });
    await runSentence(page, 'ensure the "Hidden words" Text is invisible', { timeout: 500 });
    // Nothing found is not shown, so it is invisible too; what is on show is not.
    await runSentence(page, 'ensure the "Gone" Text is invisible', { timeout: 500 });
    await assert.rejects(runSentence(page, 'ensure the "One" Link is invisible', { timeout: 500 }));
    await runSentence(page, 'ensure the "One" Link is displayed', { timeout: 500 });
    assert.equal((await found(page, 'the Links that are not displayed')).length, 1);
    // Platform packs by the page's markers, pinned off and back by the builtInProfiles setting.
    await page.setContent(
      '<div class="alert alert-danger" id="bs">Oops</div><button class="btn">x</button><nav class="navbar"></nav>',
    );
    assert.equal(await idOf(page, 'the Error Banner'), 'bs');
    // Ant Design's own markup alone says it is a dropdown: no role, no list.
    await page.setContent('<div class="ant-select" id="size">Large</div><button class="ant-btn">x</button>');
    profile({ builtInProfiles: { ant: 'off' } });
    assert.equal((await found(page, 'the Dropdowns')).length, 0);
    profile({ builtInProfiles: { ant: 'auto' } });
    assert.equal(await idOf(page, 'the Dropdown'), 'size');
    await page.setContent(CATALOG);
    // An empty set names the filter that emptied it.
    const e = await runSentence(page, 'click the "One" Link that is invisible', { timeout: 500 }).catch(
      (x: Error) => x,
    );
    assert.ok(e instanceof Error);
  });
}

test('first cell: a type whose rows are named by their first cell, with no clue needed', async (t) => {
  await registerEngine();
  registerCategory('Named Row', { roles: ['row'], routes: ['first cell'] });
  const browser = await launch('chromium');
  t.after(async () => {
    unregisterCategory('Named Row');
    await browser.close();
  });
  const page = await browser.newPage();
  await page.setContent(CATALOG);
  assert.equal(await idOf(page, 'the "Bo" Named Row'), 'r-bo');
  // Only the first cell names the row: its other cells do not.
  assert.equal(await idOf(page, 'the "5" Named Row'), '(none)');
  // The Row keeps its own route: no clue in this table, so its first cell does not name it.
  await assert.rejects(runSentence(page, 'click the "Qty" Cell in the "Bo" Row', { timeout: 800 }));
  await runSentence(page, 'ensure the "Qty" Cell in the "Bo" Named Row is "5"', { timeout: 3000 });
});

test('in every Row, the rest of the sentence runs once in each', async (t) => {
  await registerEngine();
  const browser = await launch('chromium');
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(
    `<table><tr><td>a</td><td><button onclick="this.textContent='done'">Go</button></td></tr><tr><td>b</td><td><button onclick="this.textContent='done'">Go</button></td></tr></table>`,
  );
  await runSentence(page, 'in every Row, click the "Go" Button', { timeout: 3000 });
  assert.deepEqual(await page.locator('button').allTextContents(), ['done', 'done']);
});

test('profiles: a profile in force by the setting, its type branching by the matched variant', async (t) => {
  const { mkdirSync, writeFileSync, mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'pb-prof-e2e-'));
  const was = process.cwd();
  process.chdir(dir);
  t.after(() => {
    process.chdir(was);
    profile('default');
    rmSync(dir, { recursive: true, force: true });
  });
  mkdirSync(join(dir, 'profiles', 'Shop'), { recursive: true });
  writeFileSync(join(dir, 'profiles', 'Shop', 'profile.ts'), 'export default profile({});\n');
  // One definition block: a native select does the usual, the custom one opens and clicks its option.
  writeFileSync(
    join(dir, 'profiles', 'Shop', 'types.selectors.yaml'),
    `categories:
  Picker:
    tags: [choosable]
    variants:
      - { name: native, query: "css=select" }
      - name: custom
        query: "css=.combo"
        verbs: { select: 'click it, then click the "{{value}}" Option' }
`,
  );
  await registerEngine();
  const browser = await launch('chromium');
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`
    <label for="size">Size</label> <select id="size"><option>S</option><option>M</option></select>
    <span id="cl">Colour</span>
    <div class="combo" role="combobox" aria-labelledby="cl" tabindex="0"
      onclick="document.getElementById('opts').hidden = false">pick</div>
    <ul id="opts" role="listbox" hidden>
      <li role="option" onclick="document.querySelector('.combo').textContent = this.textContent">Blue</li>
      <li role="option" onclick="document.querySelector('.combo').textContent = this.textContent">Red</li>
    </ul>`);
  // Not in force: no Picker type. An unknown name is the fallback type's, which carries only
  // placed, so the line is refused naming the Picker type.
  await assert.rejects(
    runSentence(page, 'select "Red" from the "Colour" Picker', { timeout: 500 }),
    /the Picker type does not carry/,
  );
  profile('Shop');
  await runSentence(page, 'select "Red" from the "Colour" Picker', { timeout: 3000 });
  assert.equal(await page.locator('.combo').textContent(), 'Red');
  await runSentence(page, 'select "M" from the "Size" Picker', { timeout: 3000 });
  assert.equal(await page.locator('#size').inputValue(), 'M');
});
