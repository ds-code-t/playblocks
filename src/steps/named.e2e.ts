// A named or saved element keeps its description, what it is found again by and what it held; {{order}}
// gives its value, {{order.text}} and {{order.label}} its parts as they were; .live finds the element itself wherever it moved, .query looks for its
// description again where it was looked for the first time; one falls back to the other with a
// warning (the namedFallback setting), but where the description says a place or a state (`the last Row`, `the checked Checkbox`). A loop's member is found so inside its own loop too, on a page
// and on a live session alike.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { currentScope, data, type NamedElement, runInScope, thingKept, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { clearLooseFlags, flagsNow } from '../records/index.ts';
import { resolve } from '../template/index.ts';
import { namesHere } from './named.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';
import { setSettings } from '../settings/index.ts';

async function launch(): Promise<Browser> {
  const ch = detectBrowsers()[0];
  return chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
}

const fallbacks = () => flagsNow().filter((f) => /is used instead/.test(String(f.detail)));

test('naming elements, default values, .live and .query with the namedFallback setting', async (t) => {
  const browser = await launch();
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  const page = await browser.newPage();
  await page.setContent(`
    <ul id="list">
      <li data-key="a"><input id="qa" value="3"><span>Apple</span></li>
      <li data-key="b"><input id="qb" value="5"><span>Pear</span></li>
    </ul>
    <label id="lab">Total</label>
    <p><label>Agree <input type="checkbox" id="agree" checked></label></p>`);
  const run = (s: string) => runSentence(page, s, { timeout: 600 });
  const typed = () =>
    page.locator('input[value]').evaluateAll((l) => l.map((e) => (e as HTMLInputElement).value));
  await withScope('test', 'named', async () => {
    await run('ensure the 1st Textbox is visible as "qty"');
    await run('ensure the "Total" Label is visible as "lab"');
    await run('ensure the 1st Checkbox is checked as "agree"');
    // {{order}} gives the type's default value; value types convert outside the braces.
    assert.equal(resolve('{{qty}}'), '3');
    assert.equal(resolve('{{lab}}'), 'Total');
    assert.equal(resolve('{{agree}}'), true);
    assert.equal(resolve('{{qty}} items'), '3 items');
    // The description is kept; what it is found again by is no part of it, and shows nothing of itself.
    assert.equal(resolve('{{qty.description}}'), 'the 1st Textbox');
    assert.deepEqual(Object.keys(thingKept(data.get('qty') as NamedElement).key as object), []);
    // The rows swap places: .live follows the element, .query finds what is in its place now.
    await page.evaluate(() => {
      const ul = document.getElementById('list')!;
      ul.prepend(ul.children[1]);
    });
    clearLooseFlags();
    await run('enter " live" into {{qty.live}}');
    assert.deepEqual(await typed(), ['5', '3 live']);
    await run('enter " query" into {{qty.query}}');
    assert.deepEqual(await typed(), ['5 query', '3 live']);
    assert.deepEqual(fallbacks(), []);
    // Gone: another with none of its keys stands there. The words of a kind find the one
    // there now, with a warning; a place says nothing of which it was, so only who asks for the place gets it.
    await run('ensure the Checkbox is checked as "named"');
    await page.evaluate(() => {
      document.getElementById('list')!.innerHTML = '<li data-key="c"><input id="qc" value="7"></li>';
      document.querySelector('p')!.innerHTML = '<label>Other <input type="checkbox" id="again"></label>';
    });
    await assert.rejects(run('enter " new" into {{qty}}'), /\{\{qty\}\} is there no more/);
    assert.deepEqual(await typed(), ['7']);
    assert.deepEqual(fallbacks(), []);
    await run('enter " new" into {{qty.query}}');
    assert.deepEqual(await typed(), ['7 new']);
    await run('click {{named}}');
    assert.equal(await page.locator('#again').isChecked(), true);
    assert.match(String(fallbacks()[0]?.detail), /named\.live/);
  });
  // The namedFallback setting: error fails instead of falling back.
  await withScope('test', 'named-error', async () => {
    await page.setContent('<div><input id="z" value="1" aria-label="Z" title="a"></div>');
    await run('ensure the Textbox is visible as "z"');
    await page.evaluate(() => {
      document.querySelector('div')!.innerHTML = '<input id="y" value="2">';
    });
    setSettings(currentScope(), { namedFallback: 'error' });
    await assert.rejects(run('enter "x" into {{z}}'), /fallback setting is error/);
  });
});

const ROWS = `<title>Rows</title><table>
  <tr><td>Bo</td><td><button onclick="told('bo')">Ada</button></td></tr>
  <tr onclick="told('cy')"><td>Cy</td><td><button id="cy">Ada</button></td></tr>
  <tr><td>Di</td><td><button onclick="told('di')">Ada</button><button onclick="told('eve')">Eve</button></td></tr>
</table><p id="told"></p>
<script>function told(x) { document.getElementById('told').textContent += x + ' '; }</script>`;

/** Run a line on a page, or as a live session does. */
async function runs(page: Page, how: 'page' | 'session', s: string): Promise<void> {
  if (how === 'page') await runSentence(page, s, { timeout: 600 });
  else await runOnDriver(driverHost(new BrowserDriver(page), process.cwd(), page), s, { timeout: 600 });
}

/** Run lines so, and give what their clicks told the page. */
async function told(page: Page, how: 'page' | 'session', ...lines: string[]): Promise<string> {
  await page.setContent(ROWS);
  clearLooseFlags();
  await withScope('test', 'kept', async () => {
    for (const s of lines) await runs(page, how, s);
  });
  assert.deepEqual(fallbacks(), [], lines.join(' / '));
  return (await page.locator('#told').textContent())!.trim();
}

for (const how of ['page', 'session'] as const)
  test(`a kept element is found where it was looked for, inside its own loop too (${how})`, async (t) => {
    const browser = await launch();
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    const is = async (want: string, ...lines: string[]) =>
      assert.equal(await told(page, how, ...lines), want, lines.join(' / '));
    // A loop's member, by itself and by its description: each pass its own, with an id or without.
    for (const way of ['btn', 'btn.live', 'btn.query'])
      await is('bo cy di', `for every "Ada" Button as "btn", click {{${way}}}`);
    await is('cy', 'for every 2nd "Ada" Button as "btn", click {{btn.query}}');
    // As the place to look in.
    for (const way of ['r', 'r.query'])
      await is('bo cy di', `for every Row containing "Ada" as "r", click the "Ada" Button in {{${way}}}`);
    // In a loop inside a loop, and in a loop under a context: the place is the one around the loop.
    await is('bo cy di', 'for every Row as "r", for every "Ada" Button as "b", click {{b.query}}');
    await is('cy', 'in the 2nd Row, for every "Ada" Button as "b", click {{b.query}}');
    // A context's own thing is looked for where the context was, not inside itself.
    await is('cy', 'in the 2nd Row as "r", click the "Ada" Button in {{r.query}}');
    if (how === 'session') return;
    // The place goes with the name: a later line, which looks in the whole page, finds the same one.
    await is('cy cy cy', 'in the 2nd Row, click the "Ada" Button as "b"', 'click {{b.query}}', 'click {{b}}');
  });

for (const how of ['page', 'session'] as const)
  test(`one named by its place or its state is no other once it is gone (${how})`, async (t) => {
    const browser = await launch();
    t.after(async () => {
      clearLooseFlags();
      await browser.close();
    });
    const page = await browser.newPage();
    await page.setContent(ROWS);
    clearLooseFlags();
    await withScope('test', 'gone', async () => {
      const host = driverHost(new BrowserDriver(page), process.cwd(), page);
      const run = (s: string) =>
        how === 'page' ? runs(page, how, s) : runOnDriver(host, s, { timeout: 600 });
      await run('save the last Row as "x"');
      await run('save the "Ada" Button in the last Row as "b"');
      await run('save every Row as "rows"');
      await run('save the Row containing "Eve" as "eve"');
      await page.evaluate(() => document.querySelector('tr:last-child')!.remove());
      for (const line of [
        'click the 1st "Ada" Button in {{x}}',
        'in {{x}}, click the 1st "Ada" Button',
        'click {{b}}',
        'click the 1st "Ada" Button in {{rows[-1]}}',
      ])
        await assert.rejects(run(line), /\{\{\w+(?:\[-1\])?\}\} is there no more/, line);
      for (const name of ['x', 'b', 'rows', 'eve']) {
        await assert.rejects(run(`ensure {{${name}}} is visible`), /is visible/, name);
        await run(`ensure {{${name}}} does not exist`);
      }
      assert.equal(await page.locator('#told').textContent(), '');
      await run('click the 1st "Ada" Button in {{x.query}}');
      await run('click the 1st "Ada" Button in {{rows[0]}}');
      assert.equal(await page.locator('#told').textContent(), 'cy bo ');
      // Its words are shared out over two rows now: neither is known to be it, and its place says nothing.
      const rows = (...of: string[][]) =>
        page.evaluate((all) => {
          document.querySelector('table')!.innerHTML = all
            .map(
              (r) =>
                `<tr>${r.map((c) => `<td>${c}</td>`).join('')}<td><button onclick="told('${r[0]}')">Pick</button></td></tr>`,
            )
            .join('');
        }, of);
      await rows(['Bob', 'Open'], ['Di', 'Late']);
      await run('save the 1st Row as "bob"');
      await rows(['Cid', 'Open'], ['Bob', 'Paid'], ['Di', 'Late']);
      await assert.rejects(
        run('click the "Pick" Button in {{bob}}'),
        /whether \{\{bob\}\} is there: it could be any of 2/,
      );
      // The place a line led to is the element it was, whichever way the thing in it was named.
      await rows(['Ada', 'Open'], ['Bo', 'Late']);
      await page.evaluate(() => void (document.getElementById('told')!.textContent = ''));
      await run('in the last Row, save the "Pick" Button as "put"');
      await run('in the last Row, in the last Cell, ensure the Button is visible as "seen"');
      await run('in the last Row, save every "Pick" Button as "all"');
      for (const name of ['put', 'seen', 'all']) await run(`click {{${name}.query}}`);
      assert.equal(await page.locator('#told').textContent(), 'Bo Bo Bo ');
      await page.evaluate(() => document.querySelector('tr:last-child')!.remove());
      for (const name of ['put', 'put.query', 'seen', 'seen.query', 'all', 'all.query'])
        await assert.rejects(run(`click {{${name}}}`), /neither by its identity|there no more/, name);
      await run('ensure {{put}} does not exist');
      assert.equal(await page.locator('#told').textContent(), 'Bo Bo Bo ');
      // Another has the state by now.
      const box = (n: string, on = '') =>
        `<li>${n} <input type="checkbox" ${on} onclick="told('${n}')"><button onclick="told('${n}')">Pick</button></li>`;
      const list = (html: string) =>
        page.evaluate((h) => void (document.querySelector('table')!.outerHTML = h), html);
      await list(`<table></table><ul>${box('Ada')}${box('Bo', 'checked')}</ul>`);
      await run('save the checked Checkbox as "on"');
      await run('save the "Pick" Button in the List Item containing the checked Checkbox as "pick"');
      await page.evaluate(() => {
        document.querySelector('li:last-child')!.remove();
        document.querySelector('input')!.checked = true;
      });
      for (const name of ['on', 'pick'])
        await assert.rejects(run(`click {{${name}}}`), /\{\{\w+\}\} is there no more/, name);
      await run('click {{pick.query}}');
      assert.equal(await page.locator('#told').textContent(), 'Bo Bo Bo Ada ');
    });
    assert.deepEqual(fallbacks(), []);
  });

const KINDS = `<button onclick="this.remove()">Go</button>
<ul><li><button onclick="this.parentNode.remove()">Delete</button> Ada</li>
  <li><button onclick="this.parentNode.remove()">Delete</button> Bo</li></ul>
<div role="switch" aria-checked="true">Night</div><div role="button" aria-pressed="false">Bold</div>
<label>Colour <select><option>Red</option><option selected>Blue</option></select></label>
<div role="slider" aria-valuenow="40" aria-label="Volume">.</div>
<div contenteditable role="textbox" aria-label="Body">edit <b>me</b></div>
<label><input type="checkbox" onclick="this.closest('label').append(' ticked')">Agree</label>
<button disabled>Off</button>`;

for (const how of ['page', 'session'] as const)
  test(`a name keeps what the element shows, also when the step took it away (${how})`, async (t) => {
    const browser = await launch();
    t.after(() => browser.close());
    const page = await browser.newPage();
    /** What a line keeps under `x`: the value it gives (`{{x}}`), and parts of it by name (`{{x.text}}`). */
    const is = async (line: string, gives: unknown, parts: Record<string, unknown> = {}) => {
      await page.setContent(KINDS);
      await withScope('test', 'shown', async () => {
        await runs(page, how, line);
        // As the lines after it read the name.
        runInScope(namesHere(), () => {
          assert.equal(resolve('{{x}}'), gives, line);
          for (const [part, want] of Object.entries(parts))
            assert.deepEqual(resolve(`{{x.${part}}}`), want, `${line}: ${part}`);
        });
      });
    };
    await is('ensure the "Night" Switch is visible as "x"', true, {
      type: 'Switch',
      'attribute.role': 'switch',
    });
    await is('ensure the "Bold" Button is visible as "x"', 'Bold', { 'attribute.aria-pressed': 'false' });
    await is('ensure the "Colour" Dropdown is visible as "x"', 'Blue', {
      label: 'Colour',
      options: ['Red', 'Blue'],
    });
    await is('ensure the "Volume" Slider is visible as "x"', '40', { name: 'Volume', text: '.' });
    await is('ensure the "Body" Textbox is visible as "x"', 'edit me');
    await is('ensure the "Off" Button is visible as "x"', 'Off', { attribute: { disabled: '' } });
    // After the step: what it is now.
    await is('click the "Agree" Checkbox as "x"', true, { label: 'Agree ticked' });
    // Taken away by the step: what it was, never the one that stands where it was.
    await is('click the "Go" Button as "x"', 'Go', { text: 'Go' });
    // So with the place the element was in, which went with it.
    await is('click the "Delete" Button in the 1st List Item as "x"', 'Delete Ada', { type: 'List Item' });
  });

test('a kept element after the page is redrawn or loaded again, and on another page', async (t) => {
  const browser = await launch();
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  const url = 'http://rows.test/';
  for (const at of [url, 'http://other.test/'])
    await context.route(at, (r) => r.fulfill({ contentType: 'text/html', body: ROWS }));
  const seen = () => page.locator('#told').textContent();
  const run = (s: string, p = page) => runSentence(p, s, { timeout: 600 });
  await withScope('test', 'redrawn', async () => {
    await page.goto(url);
    await run('ensure the "Ada" Button in the 2nd Row is visible as "cy"');
    await run('ensure the "Eve" Button is visible as "eve"');
    await run('in every Row containing "Eve", ensure the "Ada" Button is visible as "di"');
    // Every element made anew, a row put in front.
    await page.evaluate(() => {
      const body = document.querySelector('tbody')!;
      body.innerHTML = `<tr><td>New</td><td><button onclick="told('new')">Ada</button></td></tr>${body.innerHTML}`;
    });
    for (const s of ['cy', 'eve', 'di']) await run(`click {{${s}}}`);
    assert.equal(await seen(), 'cy eve di ');
    assert.deepEqual(fallbacks(), []);
    // Another document, where the numbers of its elements may start again: the same ones, by their keys.
    for (const at of [url, 'http://other.test/']) {
      await page.goto(at);
      for (const s of ['cy', 'eve', 'di', 'di.query']) await run(`click {{${s}}}`);
      assert.equal(await seen(), 'cy eve di di ');
    }
    assert.deepEqual(fallbacks(), []);
    // With another page in focus, a kept element is acted on where it is, and so is `it` after it.
    const second = await context.newPage();
    await second.goto(url);
    await run('click {{eve}}, then click it, then ensure it is visible', second);
    await run('click the "Eve" Button', second);
    assert.equal(await seen(), 'cy eve di di eve eve ');
    assert.equal(await second.locator('#told').textContent(), 'eve ');
    // One of another page for a place leads the line there, and the page in focus is left as it is.
    await run('ensure the Row containing "Eve" is visible as "row"');
    for (const line of ['in {{row}}, click the 1st Button', 'for every Button in {{row}}, click it'])
      await run(line, second);
    assert.equal(await seen(), 'cy eve di di eve eve di di eve ');
    assert.equal(await second.locator('#told').textContent(), 'eve ');
    await run('ensure the "Eve" Button is visible as "here"', second);
    await assert.rejects(run('ensure {{here}} and {{eve}} are visible', second), /kept in two browsers/);
    assert.deepEqual(fallbacks(), []);
    // Its page closed, it is on no other: its description is looked for there only where the line says so.
    await page.close();
    await assert.rejects(run('click {{eve}}', second), /{{eve}} belongs to a page that is closed/);
    await run('click {{eve.query}}', second);
    assert.equal(await second.locator('#told').textContent(), 'eve eve ');
    assert.deepEqual(fallbacks(), []);
  });
  assert.equal(data.get('cy'), undefined);
});
