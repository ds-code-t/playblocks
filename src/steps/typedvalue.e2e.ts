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
    // Nothing found: there is nothing to mask, and it is flagged as any unfilled value is.
    clearLooseFlags();
    await ok('set the "Note" Textbox to "{{nobody}}" mask');
    assert.equal(await note(), '{{nobody}}');
    assert.match(String(flagsNow()[0]?.detail), /still held \{\{nobody\}\}/);
    assert.equal(maskText('null {{nobody}}'), 'null {{nobody}}');
  });
});
