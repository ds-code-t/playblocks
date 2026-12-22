// A value read through a value type is what the type gives, in whatever slot of a step it stands.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { data, withScope } from '../data/index.ts';
import { clearLooseFlags, flagsNow } from '../records/index.ts';
import { maskText } from '../template/index.ts';
import { runSentence } from './run.ts';

test('a value read through a type is typed, saved, logged and compared as the type gives it', async (t: TestContext) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(async () => {
    clearLooseFlags();
    await browser.close();
  });
  const page = await browser.newPage();
  await page.setContent('<label>Note <input id="n"></label><label>Other <input id="o"></label>');
  const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
  const note = () => page.locator('#n').inputValue();
  await withScope('test', 'typed values', async () => {
    data.set('c', 'rgb(255, 0, 0)');
    await ok('enter "{{c}}" hex into the "Note" Textbox');
    assert.equal(await note(), '#ff0000');
    await ok('ensure the "Note" Textbox is "{{c}}" hex');
    await ok('set the "Note" Textbox to {{c}} hex');
    assert.equal(await note(), '#ff0000');
    await ok('save "{{c}}" hex as "h"');
    assert.equal(data.get('h'), '#ff0000');
    assert.equal(await ok('return "7" number'), 7);
    await page.locator('#n').fill('');
    await ok('enter "Order ABC" lowercase into the "Note" Textbox');
    assert.equal(await note(), 'order abc');
    await ok('set the "Note" Textbox to "0.5 minutes" duration');
    assert.equal(await note(), '30000');
    // A value that is not one stops the step before it touches the page.
    await assert.rejects(ok('set the "Note" Textbox to "ten" number'), /"ten" cannot be read as number/);
    await assert.rejects(
      ok('enter "85003 Phoenix" zip-code into the "Note" Textbox'),
      /cannot be read as zip-code/,
    );
    assert.equal(await note(), '30000');
    // Masked: the page gets the value, and from then on nothing PlayBlocks says shows it.
    await ok('set the "Note" Textbox to "typ3d-in" mask');
    assert.equal(await note(), 'typ3d-in');
    assert.equal(maskText('typ3d-in'), '******');
    data.set('p', 'typ3d-ref');
    await ok('set the "Note" Textbox to "{{p}}!" mask');
    assert.equal(await note(), 'typ3d-ref!');
    assert.equal(maskText('typ3d-ref!'), '******');
    // Into each field a line names, and read off one.
    await ok('set every Textbox to "typ3d-all" mask');
    assert.equal(await page.locator('#o').inputValue(), 'typ3d-all');
    await page.locator('#o').fill('typ3d-read');
    await ok('save the "Other" Textbox mask as "kept"');
    assert.match(String(data.get('kept')), /^\[~mask: pbm-/);
    await ok('set the "Note" Textbox to "{{kept}}"');
    assert.equal(await note(), 'typ3d-read');
    assert.equal(maskText('typ3d-read'), '******');
    // In a check a masked value is its secret, written there, filled or stored; a raw one is its text.
    await ok('ensure the "Other" Textbox is {{kept}}');
    await ok('ensure {{kept}} is "typ3d-read"');
    await ok('ensure every Textbox is "{{kept}}" mask');
    data.set('t', 'typ3d-r');
    await ok('ensure every Textbox starts with "{{t}}" mask');
    await assert.rejects(ok('ensure the "Other" Textbox is "{{t}}" mask'), /typ3d|\*{6}|is/);
    await ok('save "12" raw as "twelve"');
    await ok('ensure {{twelve}} number is 12');
    await ok('ensure {{twelve}} is a number');
    // What a secret reads as is a secret too.
    data.set('mixed', 'TyP3d-Mixed');
    await ok('save "{{mixed}}" mask as "sealed"');
    await ok('set the "Note" Textbox to "{{sealed}}" lowercase');
    assert.equal(await note(), 'typ3d-mixed');
    assert.equal(maskText('typ3d-mixed'), '******');
    // Nothing found: there is nothing to mask, and it is flagged as any unfilled value is.
    clearLooseFlags();
    await ok('set the "Note" Textbox to "{{nobody}}" mask');
    assert.equal(await note(), '{{nobody}}');
    assert.match(String(flagsNow()[0]?.detail), /still held \{\{nobody\}\}/);
    assert.equal(maskText('null {{nobody}}'), 'null {{nobody}}');
  });
});
