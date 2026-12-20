// The arrow joiner: phrases joined by -> are one unbroken gesture, with
// nothing at all between them (no pause, no focus change, no hooks), and fail as one unit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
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
