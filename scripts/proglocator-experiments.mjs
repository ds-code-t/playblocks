// Research probe (not product code), 2026-12-06 night, open item 14 (Dan, voice, 23:18 to 23:24).
// Runs the programmatic-locator prototype (scripts/proglocator.js) on scripts/fixtures/proglocator/
// cases.html: messy, realistic cases with one known answer each. Scores it against the plain
// Playwright locator a test writer would use, then times both as filler rows grow the page.
// Run: node scripts/proglocator-experiments.mjs [--rows 0,1000,3000] (capped at 3,000 rows, batch 10, G130) [--browsers chromium,firefox]
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium, firefox } from '@playwright/test';

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const SIZES = arg('--rows', '0,1000,3000')
  .split(',')
  .map((n) => Math.min(Number(n), 3000));
const BROWSERS = arg('--browsers', 'chromium,firefox').split(',');
const here = import.meta.dirname;
const base = readFileSync(join(here, 'fixtures/proglocator/cases.html'), 'utf8');
const LOCATE = readFileSync(join(here, 'proglocator.js'), 'utf8');

// Filler: a big order list in div rows (no roles), placed before the cases, as enterprise pages do.
const filler = (n) =>
  `<div id="filler">${Array.from({ length: n }, (_, i) => `<div class="fr"><span>Order ${i}</span><span>${i % 97}.00</span><button>Open ${i}</button></div>`).join('')}</div>`;
const cache = new Map();
const srv = createServer((q, r) => {
  const rows = Number(new URL(q.url, 'http://x').searchParams.get('rows') ?? 0);
  if (!cache.has(rows)) cache.set(rows, base.replace('<body>', `<body>${filler(rows)}`));
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(cache.get(rows));
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const url = (rows) => `http://127.0.0.1:${srv.address().port}/?rows=${rows}`;

// Each case: what the step says, the one right answer, and the Playwright locator a writer would use.
const CASES = [
  [
    'own text',
    { type: 'button', words: 'Submit order' },
    'b-own',
    (p) => p.getByRole('button', { name: 'Submit order', exact: true }),
  ],
  [
    'split text',
    { type: 'button', words: 'Subscribe' },
    'b-split',
    (p) => p.getByRole('button', { name: 'Subscribe', exact: true }),
  ],
  [
    'icon, aria-label',
    { type: 'button', words: 'Delete' },
    'b-icon',
    (p) => p.getByRole('button', { name: 'Delete', exact: true }),
  ],
  [
    'image alt',
    { type: 'button', words: 'Print' },
    'b-img',
    (p) => p.getByRole('button', { name: 'Print', exact: true }),
  ],
  ['label for', { type: 'textbox', words: 'Email' }, 't-for', (p) => p.getByLabel('Email', { exact: true })],
  [
    'wrapping label',
    { type: 'textbox', words: 'Phone' },
    't-wrap',
    (p) => p.getByLabel('Phone', { exact: true }),
  ],
  [
    'aria-labelledby, far',
    { type: 'textbox', words: 'Postal code' },
    't-lb',
    (p) => p.getByLabel('Postal code', { exact: true }),
  ],
  [
    'placeholder only',
    { type: 'textbox', words: 'Search orders' },
    't-ph',
    (p) => p.getByPlaceholder('Search orders', { exact: true }),
  ],
  [
    'label above, div soup',
    { type: 'textbox', words: 'Account number' },
    't-above',
    (p) => p.getByLabel('Account number', { exact: true }),
  ],
  [
    'flat run, label first (1)',
    { type: 'textbox', words: 'First name' },
    't-first',
    (p) => p.getByLabel('First name', { exact: true }),
  ],
  [
    'flat run, label first (2)',
    { type: 'textbox', words: 'Last name' },
    't-last',
    (p) => p.getByLabel('Last name', { exact: true }),
  ],
  [
    'flat run, control first (1)',
    { type: 'checkbox', words: 'Accept terms' },
    'c-terms',
    (p) => p.getByLabel('Accept terms', { exact: true }),
  ],
  [
    'flat run, control first (2)',
    { type: 'checkbox', words: 'Share data' },
    'c-share',
    (p) => p.getByLabel('Share data', { exact: true }),
  ],
  [
    'label with a colon',
    { type: 'textbox', words: 'City' },
    't-colon',
    (p) => p.getByLabel('City', { exact: true }),
  ],
  [
    'dropdown, label for',
    { type: 'dropdown', words: 'Country' },
    's-country',
    (p) => p.getByLabel('Country', { exact: true }),
  ],
  [
    'radio, same words, group named',
    { type: 'radio', words: 'Yes', group: 'Contact by phone' },
    'r-phone-yes',
    (p) => p.getByRole('group', { name: 'Contact by phone' }).getByLabel('Yes', { exact: true }),
  ],
  [
    'radio, same words, no group',
    { type: 'radio', words: 'Yes' },
    'ambiguous',
    (p) => p.getByLabel('Yes', { exact: true }),
  ],
  [
    'hidden tab duplicate',
    { type: 'button', words: 'Save' },
    'b-save-main',
    (p) => p.getByRole('button', { name: 'Save', exact: true }),
  ],
  [
    'transparent duplicate',
    { type: 'button', words: 'Archive' },
    'b-archive',
    (p) => p.getByRole('button', { name: 'Archive', exact: true }),
  ],
  [
    'two Edits, row named',
    { type: 'button', words: 'Edit', row: 'Bob' },
    'b-edit-bob',
    (p) => p.getByRole('row', { name: /Bob/ }).getByRole('button', { name: 'Edit' }),
  ],
  [
    'two Edits, no row',
    { type: 'button', words: 'Edit' },
    'ambiguous',
    (p) => p.getByRole('button', { name: 'Edit', exact: true }),
  ],
  ['div grid (CSS grid) cell', { type: 'cell', column: 'Amount', row: 'Di' }, 'dg-di-amount', null],
  ['div rows cell', { type: 'cell', column: 'Amount', row: 'Fay' }, 'dr-fay-amount', null],
  ['Angular mat-cell', { type: 'cell', column: 'Amount', row: 'Gus' }, 'mt-gus-amount', null],
  [
    'row header table cell',
    { type: 'cell', column: 'Q2', row: 'Revenue' },
    'rh-rev-q2',
    (p) =>
      p
        .getByRole('row', { name: /Revenue/ })
        .getByRole('cell')
        .nth(1),
  ],
  ['key/value table Field', { type: 'field', words: 'Status' }, 'kv-status', null],
  ['read-only pair Field', { type: 'field', words: 'Due date' }, 'ro-due', null],
  ['dt/dd Field', { type: 'field', words: 'Priority' }, 'dl-priority', null],
  [
    'input as a Field',
    { type: 'field', words: 'Email' },
    't-for',
    (p) => p.getByLabel('Email', { exact: true }),
  ],
  [
    'open shadow root',
    { type: 'button', words: 'Refresh' },
    'sh-refresh',
    (p) => p.getByRole('button', { name: 'Refresh', exact: true }),
  ],
  [
    'same-origin iframe',
    { type: 'textbox', words: 'Coupon' },
    'fr-coupon',
    (p) => p.frameLocator('#fr').getByLabel('Coupon', { exact: true }),
  ],
  [
    'covered by a cookie banner',
    { type: 'button', words: 'Checkout' },
    'covered',
    (p) => p.getByRole('button', { name: 'Checkout', exact: true }),
  ],
  [
    'virtual grid, row not drawn',
    { type: 'cell', column: 'Item 0', row: 'Item 2500' },
    'not drawn',
    (p) => p.getByText('Item 2500', { exact: true }),
  ],
];

const verdict = (r, want) => {
  if (want === 'ambiguous') return r.why === 'ambiguous';
  if (want === 'covered') return /^covered by/.test(r.why ?? '');
  if (want === 'not drawn') return /not drawn|no "Item 2500" row/.test(r.why ?? '');
  return !r.why && r.found.length === 1 && r.found[0] === want;
};
const pwVerdict = async (loc, want) => {
  const n = await loc.count();
  if (want === 'ambiguous') return { ok: n > 1, got: `${n} matches` };
  if (want === 'covered' || want === 'not drawn') return { ok: false, got: `${n} match, no reason given` };
  if (n !== 1) return { ok: false, got: `${n} matches` };
  const got = await loc.evaluate((e) => e.id);
  return { ok: got === want, got };
};

for (const name of BROWSERS) {
  const browser = await (name === 'firefox' ? firefox.launch() : chromium.launch({ channel: 'chrome' }));
  for (const rows of SIZES) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await p.goto(url(rows));
    await p.waitForTimeout(100);
    await p.evaluate(() => {
      window.__pbChanges = 0;
      new MutationObserver(() => window.__pbChanges++).observe(document, { childList: true, subtree: true });
    });
    await p.evaluate(`window.__locate = (${LOCATE.replace(/^[\s\S]*?function locate/, 'function locate')})`);
    const elements = await p.evaluate(() => document.getElementsByTagName('*').length);
    let okP = 0;
    let okW = 0;
    let tP = 0;
    let tW = 0;
    const lines = [];
    for (const [label, q, want, pw] of CASES) {
      await p.evaluate(() => window.scrollTo(0, 0));
      const s = performance.now();
      const r = await p.evaluate((qq) => window.__locate(qq), q);
      const ms = performance.now() - s;
      tP += ms;
      const ok = verdict(r, want);
      if (ok) okP++;
      let w = { ok: false, got: 'no plain locator for this' };
      let wms = 0;
      if (pw) {
        const s2 = performance.now();
        try {
          w = await pwVerdict(pw(p), want);
        } catch (e) {
          w = { ok: false, got: e.message.split('\n')[0].slice(0, 60) };
        }
        wms = performance.now() - s2;
        tW += wms;
      }
      if (w.ok) okW++;
      lines.push(
        `  ${ok ? 'ok ' : 'NO '} ${label.padEnd(32)} ${String(Math.round(ms)).padStart(5)} ms  ${(r.why ?? r.found.join(',')).slice(0, 52).padEnd(52)} | PW ${w.ok ? 'ok ' : 'NO '} ${String(Math.round(wms)).padStart(5)} ms ${w.got}`,
      );
      if (!ok && rows === SIZES[0]) lines.push(`        route: ${r.route.join(' ; ')}`);
    }
    console.log(
      `\n== ${name}, ${rows} filler rows, ${elements} elements: prototype ${okP}/${CASES.length} right in ${Math.round(tP)} ms; Playwright ${okW}/${CASES.length} in ${Math.round(tW)} ms`,
    );
    console.log(lines.join('\n'));
    await p.close();
  }
  await browser.close();
}
srv.close();
