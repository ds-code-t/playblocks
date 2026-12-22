// A field answers to its own label, on Chrome: words tie to a field by where they stand only where
// nothing names it already, and to the one a person would read them for. Each page lays its fields
// out as a real one does; the first test acts, the second asks what each line finds.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { query } from '../snapshot/index.ts';
import { pageFrame } from './capture.ts';
import { registerEngine } from './pagequery.ts';
import { runSentence } from './run.ts';

async function open(t: TestContext): Promise<Page> {
  await registerEngine();
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  return browser.newPage();
}

const quick = { timeout: 600 };

test('a labelled field is not typed into, checked or ticked by other words near it', async (t) => {
  const page = await open(t);
  await page.setContent(`
    <form><label>Name <input id="name"></label> <label for="amount">Amount</label> <input id="amount">
      <label><input type="checkbox" id="gift"> Gift wrap</label>
      <p>All fields are needed</p></form>
    <p>Price</p>
    <table><tr><th>Name</th><th>Amount</th><th>Price</th></tr><tr><td>Pen</td><td>2</td><td>3</td></tr></table>`);
  const held = () =>
    page.locator('input').evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value));
  for (const line of [
    'enter "9" into the "Price" Textbox',
    'ensure the "Price" Textbox is visible',
    'ensure the "All fields are needed" Textbox is visible',
    'click the "Price" Checkbox',
    'enter "9" into the "Gift wrap" Textbox',
  ])
    await assert.rejects(runSentence(page, line, quick), /Textbox|Checkbox/, line);
  assert.deepEqual(await held(), ['', '', 'on']);
  assert.equal(await page.locator('#gift').isChecked(), false);
  // Each by its own label, though the table has titles of the same words.
  await runSentence(page, 'enter "Ada" into the "Name" Textbox', quick);
  await runSentence(page, 'enter "9" into the "Amount" Textbox', quick);
  await runSentence(page, 'click the "Gift wrap" Checkbox', quick);
  assert.deepEqual(await held(), ['Ada', '9', 'on']);
  assert.equal(await page.locator('#gift').isChecked(), true);
});

/** What each line finds, by id: none is nothing. A page of its own for each layout. */
const LAYOUTS: Record<string, [string, Record<string, string>]> = {
  'a field with no label beside one that has its own': [
    '<label>Name <input id="name"></label> <span>Price</span> <input id="price">',
    { 'the "Name" Textbox': 'name', 'the "Price" Textbox': 'price' },
  ],
  'a label only a screen reader hears leaves the words a person reads': [
    `<style>.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0) }</style>
     <div>Price <label class="sr" for="price">In dollars</label><input id="price"></div>
     <div>Notes <input id="notes" aria-label="Free text"></div>`,
    { 'the "Price" Textbox': 'price', 'the "Notes" Textbox': 'notes' },
  ],
  'a label that says only how a box stands is not what it is called; a radio button is called Yes': [
    `<div>Dark mode <label><input type="checkbox" id="dark"><span>On</span></label></div>
     <div>News? <label><input type="radio" id="yes"> Yes</label></div>`,
    { 'the "Dark mode" Checkbox': 'dark', 'the "Yes" Radio': 'yes', 'the "News?" Radio': 'none' },
  ],
  'words in the box of their own field': [
    '<p>All are needed</p><div>Name <input id="name"></div><div>Amount <input id="amount"></div><p>Price</p>',
    {
      'the "Name" Textbox': 'name',
      'the "Amount" Textbox': 'amount',
      'the "Price" Textbox': 'none',
      'the "All are needed" Textbox': 'none',
    },
  ],
  'bare words and line breaks': [
    '<form>Name: <input id="name"><br>Amount: <input id="amount"><br><p>Price</p></form>',
    { 'the "Name:" Textbox': 'name', 'the "Amount:" Textbox': 'amount', 'the "Price" Textbox': 'none' },
  ],
  'labels in a line over their fields': [
    `<style>span, input { display: inline-block; width: 200px; box-sizing: border-box }</style>
     <div><span>First</span><span>Last</span></div><div><input id="first"><input id="last"></div>`,
    { 'the "First" Textbox': 'first', 'the "Last" Textbox': 'last' },
  ],
  'labels in the rows of a table over their fields': [
    `<table><tr><td>First</td><td>Last</td></tr><tr><td><input id="first"></td><td><input id="last"></td></tr>
     <tr><td>Email</td><td>Phone</td></tr><tr><td><input id="email"></td><td><input id="phone"></td></tr></table>`,
    { 'the "First" Textbox': 'first', 'the "Last" Textbox': 'last', 'the "Phone" Textbox': 'phone' },
  ],
  "a column's title names the fields under it, and none beside the table": [
    `<div>Total <input id="total"></div><table><tr><th>Item</th><th>Name</th><th>Price</th></tr>
     <tr><td>1</td><td><input id="n1"></td><td><input id="p1"></td></tr>
     <tr><td>2</td><td><input id="n2"></td><td><input id="p2"></td></tr></table>`,
    {
      'the "Price" Textbox in the 3rd Row': 'p2',
      'every "Price" Textbox': 'p1,p2',
      'every "Name" Textbox': 'n1,n2',
      'the "Item" Textbox': 'none',
      'the "Total" Textbox': 'total',
    },
  ],
  'words over a table of fields': [
    `<p>Price</p><table><tr><th>Name</th><th>Town</th></tr><tr><td><input id="name"></td><td><input id="town"></td></tr></table>`,
    { 'the "Price" Textbox': 'none', 'the "Name" Textbox': 'name', 'the "Town" Textbox': 'town' },
  ],
  "a filter in a title's own cell, and a form laid out in a table": [
    `<table><tr><th>Name <input id="fn"></th><th>Price <input id="fp"></th></tr><tr><td>Pen</td><td>3</td></tr></table>
     <table><tr><th>Site</th><td><input id="site"></td></tr><tr><th>Tagline</th><td><input id="tag"></td></tr></table>`,
    {
      'the "Price" Textbox': 'fp',
      'the "Name" Textbox': 'fn',
      'the "Site" Textbox': 'site',
      'the "Tagline" Textbox': 'tag',
    },
  ],
  'the box of another line is not the line that has none': [
    `<table><tr><td>Pen</td><td>none left</td></tr><tr><td>Ink</td><td><input type="checkbox" id="ink"></td></tr></table>
     <ul><li>Tea</li><li>Milk <input type="checkbox" id="milk"></li></ul>`,
    {
      'the "Pen" Checkbox': 'none',
      'the "Ink" Checkbox': 'ink',
      'the "Tea" Checkbox': 'none',
      'the "Milk" Checkbox': 'milk',
    },
  ],
  'titles over their fields, more than once in a table': [
    `<table><tr><th>First</th><th>Last</th></tr><tr><td><input id="first"></td><td><input id="last"></td></tr>
     <tr><th>Email</th><th>Phone</th></tr><tr><td><input id="email"></td><td><input id="phone"></td></tr></table>`,
    { 'every "Last" Textbox': 'last', 'every "Phone" Textbox': 'phone' },
  ],
  'any words of a line name its one field, before it or behind': [
    `<table><tr><td>Pen</td><td><input id="pens"></td><td>A-1</td></tr>
     <tr><td>Ink</td><td><input id="inks"></td><td>A-2</td></tr></table>`,
    { 'the "Ink" Textbox': 'inks', 'the "A-2" Textbox': 'inks' },
  ],
  'a heading over fields that words stand in front of': [
    `<h2>Billing</h2><span>Name</span> <input id="name"> <span>Town</span> <input id="town">
     <section><h2>Delivery</h2><div>Street <input id="street"></div></section>`,
    {
      'the "Name" Textbox': 'name',
      'the "Street" Textbox': 'street',
      'the "Billing" Textbox': 'none',
      'the "Delivery" Textbox': 'none',
    },
  ],
  'any words of a line name its one box': [
    `<table><tr><td><input type="checkbox" id="pen"></td><td>A-1</td><td>Pen</td></tr>
     <tr><td><input type="checkbox" id="ink"></td><td>A-2</td><td>Ink</td></tr></table>`,
    { 'the "Pen" Checkbox': 'pen', 'the "A-2" Checkbox': 'ink' },
  ],
  'boxes with their words behind them, under a heading': [
    '<h4>Options</h4><input type="checkbox" id="a"> Gift wrap <input type="checkbox" id="b"> Express<p>Price</p>',
    {
      'the "Gift wrap" Checkbox': 'a',
      'the "Express" Checkbox': 'b',
      'the "Options" Checkbox': 'none',
      'the "Price" Checkbox': 'none',
    },
  ],
  'boxes with their words in front of them': [
    '<div>Ann <input type="checkbox" id="a"> Bob <input type="checkbox" id="b"></div><p>Price</p>',
    { 'the "Ann" Checkbox': 'a', 'the "Bob" Checkbox': 'b', 'the "Price" Checkbox': 'none' },
  ],
  'one box with its words, under a heading and over other words': [
    '<h4>Letters</h4><div><input type="checkbox" id="mail"> <span>By mail</span></div><p>Price</p>',
    { 'the "By mail" Checkbox': 'mail', 'the "Price" Checkbox': 'none', 'the "Letters" Checkbox': 'none' },
  ],
  "another field's words": [
    `<div>Country <select id="country"><option>Peru</option></select> Town <input id="town"></div>`,
    {
      'the "Country" Dropdown': 'country',
      'the "Town" Textbox': 'town',
      'the "Country" Textbox': 'none',
      'the "Town" Dropdown': 'none',
    },
  ],
  'a field that says what it is for, over the rest of the page': [
    '<header><input id="search" placeholder="Search"></header><main><h1>Shop</h1><p>Price</p></main>',
    { 'the "Search" Textbox': 'search', 'the "Price" Textbox': 'none', 'the "Shop" Textbox': 'none' },
  ],
  'a unit in front, a hint behind and a label that lies in the field': [
    `<style>.in { position: relative; margin: 20px } .in span { position: absolute; left: 4px; top: 2px }</style>
     <section><div>Price</div><div><span>USD</span> <input id="price"></div></section>
     <section><div>Weight</div><div><input id="weight"><small>In kilos</small></div></section>
     <section class="in"><div><input id="first" placeholder=" "></div><span>First name</span></section>`,
    {
      'the "Price" Textbox': 'price',
      'the "Weight" Textbox': 'weight',
      'the "First name" Textbox': 'first',
    },
  ],
  'a card and its picture': [
    `<div style="display: flex"><div><input type="radio" id="basic"><div style="height: 300px"></div><p>Basic</p><p>5 a month</p></div>
     <div><input type="radio" id="pro"><div style="height: 300px"></div><p>Pro</p><p>9 a month</p></div></div>`,
    { 'the "Basic" Radio': 'basic', 'the "Pro" Radio': 'pro' },
  ],
  'a button that is on or off by what stands on it, or beside it where it says only that': [
    `<div>Dark mode <button aria-pressed="true" id="dark">On</button></div>
     <div><button aria-pressed="false" id="bold">Bold</button></div><p>Price</p>`,
    { 'the "Dark mode" Toggle': 'dark', 'the "Bold" Toggle': 'bold', 'the "Price" Toggle': 'none' },
  ],
  'a Field is the value beside its label, never a box of another': [
    '<form><label>Name <input id="name"></label></form><div><span>Price</span> <b id="price">3</b></div>',
    { 'the "Name" Field': 'name', 'the "Price" Field': 'price' },
  ],
};

test('words name the field a person reads them for, however the page lays them out', async (t) => {
  const page = await open(t);
  const wrong: string[] = [];
  for (const [layout, [html, lines]] of Object.entries(LAYOUTS)) {
    await page.setContent(html);
    const { snap } = await pageFrame(page);
    for (const [line, want] of Object.entries(lines)) {
      const got = query(snap, line, { mode: 'human' }).map((m) => snap.node(m.ref).el.getAttribute('id'));
      if ((got.join(',') || 'none') !== want)
        wrong.push(`${layout}: ${line} is ${got.join(',') || 'none'}, not ${want}`);
    }
  }
  assert.deepEqual(wrong, []);
});
