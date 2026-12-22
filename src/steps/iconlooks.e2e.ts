// On a real page: reference icons from eight libraries, pseudo-elements read as drawn content, and
// colour deciding severity once something else says it is a status message.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, firefox } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { ICON_REFS, query } from '../snapshot/index.ts';
import { pageFrame } from './capture.ts';
import { runSentence } from './run.ts';

async function launch(which: 'chromium' | 'firefox' = 'chromium'): Promise<Browser> {
  if (which === 'firefox') return firefox.launch();
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

const hit = async (page: import('@playwright/test').Page, s: string) => {
  await page.evaluate(() => {
    for (const e of document.querySelectorAll('[data-hit]')) e.removeAttribute('data-hit');
  });
  await runSentence(page, s, { timeout: 1500 });
  return page.evaluate(() => [...document.querySelectorAll('[data-hit]')].map((e) => e.id).join(','));
};

test('reference pictures from all eight permissive libraries, each matched as a last resort', async (t) => {
  const libs = new Set(Object.values(ICON_REFS).flatMap((r) => r.map(([l]) => l)));
  assert.deepEqual([...libs].sort(), [
    'bootstrap',
    'carbon',
    'fluent',
    'heroicons',
    'lucide',
    'material',
    'phosphor',
    'tabler',
  ]);
  for (const [meaning, refs] of Object.entries(ICON_REFS)) assert.equal(refs.length, 8, meaning);
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const svgOf = (lib: string, meaning: string) =>
    ICON_REFS[meaning].find(([l]) => l === lib)![1].replace('<svg ', '<svg width="24" height="24" ');
  await page.setContent(`
    <button id="a" onclick="this.dataset.hit=1">${svgOf('phosphor', 'settings')}</button>
    <button id="b" onclick="this.dataset.hit=1">${svgOf('carbon', 'search')}</button>
    <button id="c" onclick="this.dataset.hit=1">${svgOf('heroicons', 'delete')}</button>`);
  assert.equal(await hit(page, 'click the Settings Button'), 'a');
  assert.equal(await hit(page, 'click the Search Button'), 'b');
  assert.equal(await hit(page, 'click the Delete Button'), 'c');
  // Another icon is never pressed for the one asked for: a bell is no Delete, a download no Upload.
  await page.setContent(`
    <button id="d" onclick="this.dataset.hit=1">${svgOf('material', 'bell')}</button>
    <button id="e" onclick="this.dataset.hit=1">${svgOf('phosphor', 'download')}</button>`);
  await assert.rejects(hit(page, 'click the Delete Button'), /no Delete Button was found/);
  await assert.rejects(hit(page, 'click the Upload Button'), /no Upload Button was found/);
  assert.equal(await page.locator('[data-hit]').count(), 0);
  await runSentence(page, 'ensure no Upload Button is visible', { timeout: 500 });
  assert.equal(await hit(page, 'click the Download Button'), 'e');
  // One drawn as like an i as an exclamation mark is neither, in an action and in a check.
  await page.setContent(
    `<button id="f" onclick="this.dataset.hit=1"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#000" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v3.6M12 13.4v3.6"/></svg></button>`,
  );
  await assert.rejects(hit(page, 'click the Info Button'), /could be either/);
  await assert.rejects(hit(page, 'ensure no Info Button is visible'), /could be either/);
});

const PSEUDO = `<style>
  .ic-close::after { content: "×"; }
  .alt-close::before { content: "\\e900" / "Close"; }
  .amt::before { content: attr(data-label) ": "; }
  .req::after { content: " *"; color: #c00; }
  .warn-ic::before { content: "⚠"; }
  .hide-tip::after { content: "Secret tip"; visibility: hidden; }
  .lig { font-family: monospace; }
</style>
<button id="c1" class="ic-close" onclick="this.dataset.hit=1"></button>
<button id="c2" class="alt-close" onclick="this.dataset.hit=1"></button>
<button id="w1" class="amt" data-label="Amount" onclick="this.dataset.hit=1">120</button>
<label for="email" class="req">Email</label><input id="email">
<label for="name">Name</label><input id="name">
<div id="m1" class="callout"><span class="warn-ic"></span> Payment pending</div>
<span id="t1" class="hide-tip" onclick="this.dataset.hit=1">Help</span>
<button id="lg" onclick="this.dataset.hit=1"><span class="material-icons">delete</span></button>
<button id="dl" onclick="this.dataset.hit=1">delete</button>`;

for (const which of ['chromium', 'firefox'] as const)
  test(`${which}: pseudo-elements read as drawn content (words in order, glyphs, required marks; hidden ones not)`, async (t) => {
    const browser = await launch(which).catch(() => undefined);
    if (!browser) return t.skip(`${which} is not installed here`);
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.setContent(PSEUDO);
    assert.equal(await hit(page, 'click the 1st Close Button'), 'c1');
    assert.equal(await hit(page, 'click the "Amount: 120" Button'), 'w1');
    await runSentence(page, 'ensure the "Email" Textbox is required', { timeout: 1500 });
    await runSentence(page, 'ensure the "Name" Textbox is not required', { timeout: 1500 });
    await assert.rejects(runSentence(page, 'click the "Help Secret tip" Text', { timeout: 500 }));
    // A Material ligature's word is an icon name (the look route), not words on the screen.
    assert.equal(await hit(page, 'click the Delete Button'), 'lg');
    if (which === 'chromium') assert.equal(await hit(page, 'click the 2nd Close Button'), 'c2');
  });

test('a drawn glyph tells severity; colour decides it only once something else says it is a status message', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const { FLUENT_SEVERITY_SHAPES } = await import('../element-types/index.ts');
  const warnPath = Object.entries(FLUENT_SEVERITY_SHAPES).find(([, v]) => v === 'warning')![0];
  await page.setContent(`${PSEUDO}
    <div id="g1" role="status" style="background:#e6f4ea;color:#137333;padding:4px">Saved</div>
    <div id="r1" class="notification" style="border-left:4px solid #d93025;padding:4px">Card declined</div>
    <div id="plain" style="color:#d93025">Red words in a plain paragraph</div>
    <div id="f1" class="fui-MessageBar"><svg viewBox="0 0 20 20"><path d="${warnPath}"/></svg> Check the date</div>`);
  const { severityOf } = await import('../snapshot/index.ts');
  void severityOf;
  const sev = (id: string) =>
    page.evaluate((x) => {
      const e = document.getElementById(x)!;
      return (globalThis as unknown as { __pbSeverity?: (e: Element) => string }).__pbSeverity?.(e);
    }, id);
  void sev;
  const idOf = async (d: string) => {
    const { snap } = await pageFrame(page);
    const [hit] = query(snap, d, { mode: 'human' });
    return (hit && snap.node(hit.ref).el.getAttribute('id')) ?? '(none)';
  };
  assert.equal(await idOf('the Warning Banner'), 'm1');
  assert.equal(await idOf('the Success Banner'), 'g1');
  assert.equal(await idOf('the Error Banner'), 'r1');
  assert.equal(await idOf('the "Check the date" Warning Banner'), 'f1');
  // Colour alone never makes a status message: the red paragraph is no banner.
  assert.notEqual(await idOf('the "Red words in a plain paragraph" Error Banner'), 'plain');
});
