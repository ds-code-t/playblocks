// What stands past the first letters of a long value: a check, a save, a type and a signal are asked of all of
// it, whichever way a line asks, so each gives the answer it gives where the value is short. And where a page of a
// moment before has no more than the beginning, the line says that it cannot tell.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { currentScope, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { registerCategory, unregisterCategory } from '../element-types/index.ts';
import { listRecords, resultsDir } from '../records/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** The page, with so many words in front of what each thing says last, and words that begin as a file's address does. */
const pageOf = (many: number): string => {
  const say = (last: string) => `${'one more word of it, '.repeat(many)}${last}`;
  return `<!doctype html><div id="all"><textarea aria-label="Log">${say('done')}</textarea>
<button>${say('Pay')}</button><a download="a.csv" data-note="${say('Ada')}" href="data:text/csv,${say('Ada')}">Export</a>
<div data-state="${say('error')}">Card</div>
<input type="button" value="data: first ${say('V1')}"><img src="${GIF}" width="40" height="40" alt="data: first ${say('I1')}">
<input placeholder="data: first ${say('P1')}"><button title="${say('T1')}"><svg width="16" height="16"><circle cx="8" cy="8" r="8"/></svg></button>
<label for="${say('F1')}">Size</label><input id="${say('F1')}"></div>`;
};

for (const how of ['page', 'session'] as const)
  test(`a line is answered of all of a value, a name and an attribute, however it asks (${how})`, async (t) => {
    registerCategory('Failed Card', { roles: [], css: '[data-state$="error"]' });
    registerCategory('Ada Link', { roles: [], css: 'a[href$="Ada"]' });
    registerCategory('Orders Link', { roles: [], css: 'a[href^="/orders"]' });
    t.after(() => ['Failed Card', 'Ada Link', 'Orders Link'].forEach(unregisterCategory));
    const ch = detectBrowsers()[0];
    const browser = await chromium.launch({
      channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
    });
    t.after(() => browser.close());
    const wrong: string[] = [];
    for (const many of [1, 60]) {
      const page = await browser.newPage();
      await page.setContent(pageOf(many));
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      await withScope('test', 'long values', async () => {
        const opts = { timeout: 0, mode: 'full' } as const;
        const run = (line: string) =>
          how === 'page' ? runSentence(page, line, opts) : runOnDriver(host, line, opts);
        const said = (line: string) =>
          run(line).then(
            () => '',
            (e: Error) => e.message.slice(0, 300),
          );
        /** A line that holds, and one that does not. */
        const must = async (line: string, want = true) => {
          const why = await said(line);
          if (!why !== want || /^cannot read/.test(why))
            wrong.push(`${many}: ${line} ${want ? `fails: ${why}` : 'holds'}`);
        };
        const attribute = (name: string) => `the "Export" Link's "${name}" attribute`;
        for (const name of ['href', 'data-note']) {
          await must(`ensure ${attribute(name)} contains "Ada"`);
          await must(`ensure ${attribute(name)} does not contain "Ada"`, false);
          await must(`save ${attribute(name)} as "kept"`);
          if (!`${currentScope().get('kept')}`.endsWith('Ada')) wrong.push(`${many}: save ${name}`);
        }
        await must('ensure the Failed Card is visible');
        await must('ensure no Failed Card exists', false);
        await must('ensure the Ada Link is visible');
        await must('ensure no Orders Link exists');
        // Words are words, whatever they begin with.
        for (const [type, last] of [
          ['Button', 'V1'],
          ['Image', 'I1'],
          ['Textbox', 'P1'],
          ['Button', 'T1'],
          ['Textbox', 'F1'],
        ] as const) {
          if (last === 'P1') await must('ensure the Textbox whose name starts with "data: first" is visible');
          else if (last === 'F1') await must('ensure the "Size" Textbox is visible');
          else if (last === 'T1') await must(`ensure the ${type} whose name ends with "${last}" is visible`);
          else {
            await must(`ensure the ${type} containing "first" is visible`);
            await must(`ensure no ${type} containing "${last}" exists`, false);
          }
        }
        // The page as data, and the past, are a test's alone.
        if (how === 'session') return;
        const log = "{{page: elements[tag='textarea'].value}}";
        await must(`ensure "${log}" does not contain "done"`, false);
        await must(`save "${log}" as "all"`);
        if (!`${currentScope().get('all')}`.endsWith('done')) wrong.push(`${many}: save the page's value`);
        await must(`ensure "{{page: $count(elements[role='button' and $contains(name, 'Pay')])}}" is "1"`);
        await must(`ensure "{{page: elements[tag='a'].attributes.href}}" contains "Ada"`);
        await page.evaluate("document.getElementById('all').remove()");
        await must('ensure the Button containing "V1" was visible in the last 60 seconds');
        await must('ensure the Image containing "I1" was not visible in the last 60 seconds', false);
        await must('ensure no Orders Link was visible in the last 60 seconds');
        const past = await said('ensure the Failed Card was visible in the last 60 seconds');
        if (many === 1 ? past : !/cannot tell the "data-state" attribute/.test(past))
          wrong.push(`${many}: the past says "${past}"`);
      });
      await page.close();
    }
    assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
  });

/** Types found by an attribute: whether there is one on the page, and whether a page of a moment before can tell. */
const FOUND_BY: Record<string, [by: { css: string } | { query: string }, there: boolean, told: boolean]> = {
  'Signed Card': [{ css: '[data-token^="eyJ"]' }, true, false],
  'Bare Token': [{ css: '[data-token="eyJ"]' }, false, true],
  'Blank Card': [{ css: '[data-x^="  open"]' }, true, true],
  'Gif Picture': [{ css: 'img[src^="data:image/gif"]' }, true, true],
  'Png Picture': [{ css: 'img[src^="data:image/png"]' }, false, true],
  'Known Picture': [{ css: 'img[src^="data:image/gif;base64,R0lG"]' }, true, false],
  'Csv Link': [{ css: 'a[href^="data:text/csv"]' }, true, true],
  'Orders Path': [{ query: '//a[@href="/orders"]' }, true, true],
  'State Path': [{ query: '//i[@data-state]' }, true, true],
  'Plain Path': [{ query: '//a[@href="/orders" and not(@data-state)]' }, true, true],
  'Begun Path': [{ query: '//i[starts-with(@data-state, "one more")]' }, true, true],
  'Other Path': [{ query: '//i[starts-with(@data-state, "two")]' }, false, true],
  'Ended Path': [{ query: '//i[contains(@data-state, "error")]' }, true, false],
  // By XPath 3, which stops at any long value it reads.
  'Third Path': [{ query: 'xpath3=//i[@data-state]' }, true, true],
  'Third Picture': [{ query: 'xpath3=//img[starts-with(@src, "data:image/gif")]' }, true, true],
  'Third Ended': [{ query: 'xpath3=//i[contains(@data-state, "error")]' }, true, false],
};

test('a type found by a long attribute is told of the past as far as its beginning tells, and never missed', async (t) => {
  for (const [name, [by]] of Object.entries(FOUND_BY)) registerCategory(name, { roles: [], ...by });
  registerCategory('Red Thing', { roles: [], query: 'paint~#ff0000' });
  t.after(() => [...Object.keys(FOUND_BY), 'Red Thing'].forEach(unregisterCategory));
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const say = (last: string) => `${'one more word of it, '.repeat(60)}${last}`;
  await page.setContent(`<!doctype html><div id="all"><b data-token="eyJ${'k'.repeat(3000)}">Card</b>
<p data-x="  open ${say('x')}">Blank</p><img src="${GIF}" width="40" height="40"><a href="/orders">Orders</a>
<a href="data:text/csv,${say('Ada')}">Export</a><i data-state="${say('error')}">State</i></div>`);
  const wrong: string[] = [];
  await withScope('test', 'long attributes', async () => {
    const said = (line: string) =>
      runSentence(page, line, { timeout: 0, mode: 'full' }).then(
        () => 'holds',
        (e: Error) => (/cannot tell|need a screenshot/.test(e.message) ? 'stops' : e.message.slice(0, 200)),
      );
    const ask = async (name: string, there: boolean, told: boolean, [is, none]: [string, string]) => {
      const [a, b] = [await said(`ensure the ${name} ${is}`), await said(`ensure no ${name} ${none}`)];
      const right = told ? [a, b][there ? 0 : 1] === 'holds' : a === 'stops';
      const other = told ? !/^(?:holds|stops)$/.test([a, b][there ? 1 : 0]!) : b === 'stops';
      if (!right || !other) wrong.push(`${name} ${is}: ${a} | ${b}`);
    };
    for (const [name, [, there]] of Object.entries(FOUND_BY))
      await ask(name, there, true, ['is visible', 'exists']);
    await page.evaluate("document.getElementById('all').remove()");
    const past: [string, string] = [
      'was visible in the last 60 seconds',
      'was visible in the last 60 seconds',
    ];
    for (const [name, [, there, told]] of Object.entries(FOUND_BY)) await ask(name, there, told, past);
    // Nobody kept how it was painted then.
    await ask('Red Thing', true, false, past);
  });
  assert.equal(wrong.length, 0, `${wrong.length} wrong:\n  ${wrong.join('\n  ')}`);
});

const FULL = 'disk full';
/** Where a page may write its last line, after so many letters. */
const PLACES: Record<string, string> = {
  textarea: '<textarea readonly id="at"></textarea>',
  textbox: '<input id="at">',
  dropdown: '<select id="at"><option></option></select>',
  paragraph: '<p id="at"></p>',
};
const SPEC = `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
const PLACES = ${JSON.stringify(PLACES)};
const say = (n) => 'one more word of it, '.repeat(n / 20) + ${JSON.stringify(FULL)};
const write = (page, words) => page.evaluate((w) => {
  const el = document.getElementById('at');
  if (el.localName === 'select') el.options[0].textContent = w;
  else if ('value' in el) el.value = w;
  else el.textContent = w;
}, words);
for (const [place, html] of Object.entries(PLACES))
  for (const letters of [20, 1200, 60000]) {
    test('guard ' + place + ' ' + letters, async ({ page }) => {
      await page.setContent(html + '<button>Go</button>');
      await pb('whenever the "disk-full" signal shows, fail the test with "the disk is full"', async () => {
        await write(page, say(letters));
        await pb('click the "Go" Button');
      });
    });
    test('after ' + place + ' ' + letters, async ({ page }) => {
      await page.setContent(html + '<button>Go</button>');
      await write(page, say(letters));
      await pb('click the "Gone" Button', { timeout: 200 });
    });
  }
`;

test('a signal is asked of all a field holds, by its guard and after the run', async (t) => {
  const signals = { 'disk-full': { about: 'x', on: { text: [`'${FULL}'`] } } };
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2, retries: 0 });\n",
    'profiles/default/profile.ts': `import { profile } from 'playblocks';\nexport default profile({ signals: ${JSON.stringify(signals)} });\n`,
    'full.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}));
  const results = resultsDir(dir);
  const missed: string[] = [];
  const records = listRecords(results);
  assert.equal(records.length, Object.keys(PLACES).length * 3 * 2);
  for (const r of records) {
    const record = JSON.parse(readFileSync(join(results, r.id, 'record.json'), 'utf8'));
    const { title } = record.test;
    const told = title.startsWith('guard')
      ? JSON.stringify(record.errors).includes('the disk is full')
      : record.summary?.first?.some((f: { sig: string }) => f.sig === 'disk-full');
    if (!told) missed.push(title);
  }
  assert.deepEqual(missed, []);
});
