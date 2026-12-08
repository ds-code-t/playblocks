// Batches 10 and 11, the restarted build (2026-12-08): G132 (reference icons from eight libraries),
// G141 (pseudo-elements read as drawn content), G144 (colour decides severity once identified).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, firefox } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { ICON_REFS } from '../snapshot/iconrefs.ts';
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

test('G132: reference pictures from all eight permissive libraries, each matched as a last resort', async (t) => {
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
  test(`G141, ${which}: pseudo-elements read as drawn content (words in order, glyphs, required marks; hidden ones not)`, async (t) => {
    const browser = await launch(which).catch(() => undefined);
    if (!browser) return t.skip(`${which} is not installed here`);
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.setContent(PSEUDO);
    assert.equal(await hit(page, 'click the Close Button'), 'c1');
    assert.equal(await hit(page, 'click the "Amount: 120" Button'), 'w1');
    await runSentence(page, 'ensure the "Email" Textbox is required', { timeout: 1500 });
    await runSentence(page, 'ensure the "Name" Textbox is not required', { timeout: 1500 });
    await assert.rejects(runSentence(page, 'click the "Help Secret tip" Text', { timeout: 500 }));
    // A Material ligature's word is an icon name (the look route), not words on the screen.
    assert.equal(await hit(page, 'click the Delete Button'), 'lg');
    if (which === 'chromium') assert.equal(await hit(page, 'click the 2nd Close Button'), 'c2');
  });

test('G141, G144: a drawn glyph tells severity; colour decides it only once something else says it is a status message', async (t) => {
  const browser = await launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const { FLUENT_SEVERITY_SHAPES } = await import('../describe/fluentshapes.ts');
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
    const { locate } = await import('./run.ts');
    const { parseDescription } = await import('../describe/index.ts');
    const loc = (await locate(page, parseDescription(d), 'human')).first();
    return (await loc.getAttribute('id', { timeout: 2000 }).catch(() => null)) ?? '(none)';
  };
  assert.equal(await idOf('the Warning banner'), 'm1');
  assert.equal(await idOf('the Success banner'), 'g1');
  assert.equal(await idOf('the Error banner'), 'r1');
  assert.equal(await idOf('the "Check the date" Warning banner'), 'f1');
  // Colour alone never makes a status message: the red paragraph is no banner.
  assert.notEqual(await idOf('the "Red words in a plain paragraph" Error banner'), 'plain');
});
