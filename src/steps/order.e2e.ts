// Order and length in steps: text has no order unless alphabetically; longer and shorter compare
// lengths. A value is held against one read off the page as against a written one, and that one has to be there.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runSentence } from './run.ts';

test('order and length on values and on what the page shows', async (t: TestContext) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<label>Name <input value="Robert"></label><p>Total: <span id="t">$40.00</span></p>');
  const ok = (s: string) => runSentence(page, s, { timeout: 1500 });
  await ok('ensure "Bob" is alphabetically greater than "al"');
  await ok('ensure "Robert" is longer than 3');
  await ok('ensure "{{x}}" is shorter than "Robert"'.replace('{{x}}', 'Bob'));
  await ok('ensure the "Name" Textbox is longer than 5');
  // Held against what the page shows, by the adverb too.
  await page.setContent(`<title>Bo</title><h1>Ada</h1><h2>Zed</h2><table><tr><td>ada</td><td>10</td></tr><tr><td>Bo</td><td>20</td></tr></table>
    <label>Name <input value="nm"></label>`);
  for (const line of [
    'ensure the 1st Heading text is alphabetically less than the 2nd Heading text',
    'ensure the 1st Heading text loosely equals the 1st Cell text',
    'ensure the 2nd Cell number is between 5 and the 4th Cell number',
    'ensure 15 is between the 2nd Cell number and the 4th Cell number',
    'ensure 15 is between 10 and (the 2nd Cell number in the 2nd Row)',
    'ensure 25 is not between the 2nd Cell number and the 4th Cell number',
    'ensure the 2nd Cell is between the 1st Cell and the 3rd Cell',
    'ensure the 2nd Row contains the 3rd Cell text',
    'ensure the 2nd Row does not contain the 1st Cell text',
    'ensure the 3rd Cell equals the title',
    // The text "10" is two characters long, as the field's is.
    'ensure the "Name" Textbox value is not shorter than the 2nd Cell text',
    'ensure the 1st Cell text does not equal the 3rd Cell text',
    // None is meant: a how-many word, and a thing that is looked for inside another.
    'ensure the 1st Cell text does not equal any "Nope" Cell text',
    'ensure the 1st Row does not contain the "Nope" Cell',
    'ensure the 1st Cell is not the "Nope" Cell',
  ])
    await ok(line);
  const off = (s: string) => runSentence(page, s, { timeout: 300 });
  for (const line of [
    'ensure the 1st Heading text precisely equals the 1st Cell text',
    'ensure the 2nd Row contains the 1st Cell text',
    'ensure the 2nd Cell number is not between 5 and the 4th Cell number',
    'ensure the "Name" Textbox value is shorter than the 2nd Cell text',
  ])
    await assert.rejects(off(line), /it holds for 0 of 1/, line);
  // Held against what is not there, no comparison holds, with `not` or without.
  for (const [line, what] of [
    ['ensure the 1st Cell text does not equal the "Nope" Cell text', 'the "Nope" Cell'],
    ['ensure the 1st Cell text equals the "Nope" Cell text', 'the "Nope" Cell'],
    ['ensure the title does not contain the 9th Cell text', 'the Cell'],
    ['ensure "x" is not the "Nope" Cell text', 'the "Nope" Cell'],
    ['ensure the 1st Cell text does not equal the 3rd Cell text or the "Nope" Cell text', 'the "Nope" Cell'],
    ['ensure the 2nd Cell number is not between 5 and the 9th Cell number', 'the Cell'],
    ['ensure the Rows do not contain the "Nope" Cell text', 'the "Nope" Cell'],
  ])
    await assert.rejects(off(line), new RegExp(`${what} it is held against is not there`), line);
  // One of a list that is not there decides where the others leave it open: all are meant, or none.
  await page.evaluate(() => {
    document.querySelector('h2')!.textContent = 'ada and Bo';
  });
  for (const line of [
    'ensure the 2nd Heading text contains (the 1st Cell text and the 3rd Cell text)',
    'ensure the 2nd Heading text contains (the 1st Cell text or the "Nope" Cell text)',
    'ensure the 2nd Heading contains (the 1st Cell text or the "Nope" Cell text)',
    'ensure the 2nd Cell text contains (a number or the "Nope" Cell text)',
  ])
    await ok(line);
  for (const line of [
    'ensure the 2nd Heading text contains (the 1st Cell text and the "Nope" Cell text)',
    'ensure the 2nd Heading text does not contain (the 1st Cell text and the "Nope" Cell text)',
    'ensure the 2nd Heading contains (the 1st Cell text and the "Nope" Cell text)',
    'ensure the 2nd Cell number is less than (the 4th Cell number and the "Nope" Cell number)',
    'ensure the 2nd Cell text contains (a number and the "Nope" Cell text)',
    'ensure "Bo" is (the 3rd Cell text and the "Nope" Cell text)',
  ])
    await assert.rejects(off(line), /the "Nope" Cell it is held against is not there/, line);
  // So it is said of what a thing is described by.
  for (const line of [
    'ensure exactly 2 Rows that do not contain the "Nope" Cell text exist',
    'ensure the Row that contains the "Nope" Cell text is visible',
    'click the Row that contains the "Nope" Cell text',
  ])
    await assert.rejects(off(line), {
      possibleCause: /the "Nope" Cell it is held against is not there/,
    });
  await ok('if the 1st Cell text does not equal the "Nope" Cell text, ensure the "Gone" Button is visible');
  // It is waited for, and then compared.
  await page.evaluate(() =>
    setTimeout(
      () => document.body.append(Object.assign(document.createElement('h3'), { textContent: 'Late' })),
      400,
    ),
  );
  await ok('ensure the 1st Cell text does not equal the 3rd Heading text');
  // An adverb says how values are compared, and changes nothing of which thing it is.
  await assert.rejects(ok('ensure the 1st Cell is loosely the 3rd Cell'), /how two values are compared/);
  // Text has no order of its own: the line is refused as it is read, naming the adverb that gives one.
  await assert.rejects(ok('ensure "Bob" is greater than "Al"'), /alphabetically gives it one/);
});
