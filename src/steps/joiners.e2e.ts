// The arrow joiner: phrases joined by -> are one unbroken gesture, with
// nothing at all between them (no pause, no focus change, no hooks), and fail as one unit. Each of them is
// done as it is written, on a page and on a live session: as often as it says, where it says, or not at all.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';
import { profile } from '../settings/index.ts';

const MENU = `
  <style>
    .sub { display: none; position: absolute; left: 100%; top: 0; }
    li { position: relative; width: 120px; }
    li:hover > .sub { display: block; }
  </style>
  <ul role="menubar"><li role="menuitem">File
    <ul class="sub" role="menu"><li role="menuitem">Export
      <ul class="sub" role="menu"><li role="menuitem" onclick="document.title='pdf'">PDF</li></ul>
    </li></ul>
  </li></ul>`;

test('the arrow joiner: one gesture with no pause between phrases', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(MENU);
    profile({ phrasePause: 1200 });
    const t0 = Date.now();
    await runSentence(
      page,
      'hover over the "File" Menuitem -> hover over the "Export" Menuitem -> click the "PDF" Menuitem',
      { timeout: 3000 },
    );
    const arrow = Date.now() - t0;
    assert.equal(await page.title(), 'pdf');
    // The normal joiner pauses after each page interaction; the arrow never does.
    assert.ok(arrow < 2000, `the gesture took ${arrow} ms`);
    await page.setContent(MENU);
    const t1 = Date.now();
    await runSentence(
      page,
      'hover over the "File" Menuitem, then hover over the "Export" Menuitem, then click the "PDF" Menuitem',
      { timeout: 3000 },
    );
    assert.ok(Date.now() - t1 >= 2400, 'the normal joiner pauses');
    // An arrow joins actions on the page only.
    await assert.rejects(
      () => runSentence(page, 'hover over the "File" Menuitem -> save "x" as "y"', { timeout: 1000 }),
      /cannot be part of a gesture/,
    );
  } finally {
    profile({ phrasePause: 50 });
    await browser.close();
  }
});

const PRESSES = `<button onclick="did('A')">A</button><button onclick="did('B')">B</button><button onclick="did('C')">C</button>
  <button onclick="did('ask'); did(confirm('Sure?'))">Ask</button>
  <label>Name <input onkeydown="did(event.key)"></label><div style="height: 9000px"></div>
  <script>window.all = []; var did = (x) => all.push(String(x)); window.onwheel = () => did('wheel');</script>`;

test('each phrase of a gesture is done as it is written, in a test and on a session', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  // A Dialog is answered where the last press opens it, and the phrase that opened it keeps its name.
  const seen = async (line: string) => {
    await page.setContent(PRESSES);
    await runSentence(page, line, { timeout: 1000 });
    return page.evaluate('all.join(" ")');
  };
  assert.equal(
    await seen('click the "A" Button -> click the "Ask" Button, then accept the Dialog'),
    'A ask true',
  );
  assert.equal(await seen('click the "Ask" Button 2 times, then accept the Dialog'), 'ask false ask true');
  assert.equal(
    await seen(
      'click the "Ask" Button as "q", then accept the Dialog, then click {{q}}, then dismiss the Dialog',
    ),
    'ask true ask false',
  );
  const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd(), page);
  for (const [way, run] of [
    ['test', (line: string) => runSentence(page, line, { timeout: 1000 })],
    ['session', (line: string) => runOnDriver(host, line, { timeout: 1000 })],
  ] as const) {
    for (const [line, does] of [
      ['click the "B" Button -> click the "C" Button 2 times', 'B C C'],
      ['click the "A" Button 2 times -> click the "B" Button', 'A A B'],
      ['click the "A" Button -> scroll down 3 times', 'A wheel wheel wheel'],
      ['click the "Name" Textbox -> press "x" 3 times -> press "y"', 'x x x y'],
      ['2 times, click the "B" Button -> click the "C" Button', 'B C B C'],
      ['click the "A" Button -> click it 2 times -> click it', 'A A A A'],
      ['click the "A" Button -> click the "Nope" Button or click the "C" Button', 'A C'],
      ['click the "A" Button -> try click the "Nope" Button', 'A'],
      ['click the "A" Button as "a" -> click the "B" Button, then click {{a}}', 'A B A'],
      ['click the "A" Button -> wait for the "B" Button -> click it', 'A B'],
      ['click the "A" Button -> wait for 1 millisecond -> click the "B" Button', 'A B'],
      ['given "x" is the "B" Button. click the "A" Button -> click {{x}} 2 times', 'A B B'],
      [
        'given "y" is the "Nope" Button. click the "A" Button -> try click {{y}} -> click the "C" Button',
        'A C',
      ],
    ] as const) {
      await page.setContent(PRESSES);
      await page.evaluate('scrollTo(0, 0)');
      await run(line);
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate('all.join(" ")'), does, `${way}: ${line}`);
    }
    // What is no action on the page is refused as the line is read, before anything is pressed.
    await page.setContent(PRESSES);
    for (const line of [
      'click the "A" Button -> log "x" -> click the "B" Button',
      'click the "A" Button -> ensure the "B" Button is visible',
      'click the "A" Button -> if the "B" Button is visible, click it',
      'click the "A" Button -> 2 times, click the "B" Button',
      'click the "A" Button -> click the "B" Button or log "x"',
      'click the "A" Button -> wait for "{{run: x}}"',
    ])
      await assert.rejects(run(line), /cannot be part of a gesture/, `${way}: ${line}`);
    assert.equal(await page.evaluate('all.length'), 0, way);
  }
});

const CASCADE = `
  <style>
    body { margin: 0; font: 14px sans-serif; }
    ul { list-style: none; margin: 0; padding: 0; }
    li { position: relative; width: 120px; height: 30px; line-height: 30px; }
    .sub { display: none; position: absolute; left: 120px; top: 0; }
    li:hover > .sub { display: block; }
  </style>
  <ul role="menu" style="position:absolute;left:0;top:0">
    <li role="menuitem">Export
      <ul class="sub" role="menu"><li role="menuitem">A</li><li role="menuitem">B</li><li role="menuitem">PDF</li></ul>
    </li>
    <li role="menuitem">Import</li>
  </ul>
  <script>
    window.entered = [];
    for (const li of document.querySelectorAll('li'))
      li.addEventListener('mouseenter', () => window.entered.push(li.firstChild.textContent.trim()));
  </script>`;

test('mouse paths: straight, horizontally first (a menu item by default), vertically first', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    const entered = () => page.evaluate(() => (window as unknown as { entered: string[] }).entered);
    // A menu item goes horizontally first: along Export's row into its submenu, then down to PDF.
    await page.setContent(CASCADE);
    await runSentence(page, 'hover over the "Export" Menuitem -> hover over the "PDF" Menuitem', {
      timeout: 2000,
    });
    assert.ok(!(await entered()).includes('Import'), `crossed Import: ${await entered()}`);
    // Vertically first goes down Export's column first, over Import, and the submenu closes.
    await page.setContent(CASCADE);
    await runSentence(page, 'hover over the "Export" Menuitem', { timeout: 2000 });
    await assert.rejects(
      () => runSentence(page, 'vertically hover over the "PDF" Menuitem', { timeout: 1000 }),
      /the mouse went vertically and/,
    );
    assert.ok((await entered()).includes('Import'), `went down first: ${await entered()}`);
  } finally {
    await browser.close();
  }
});
