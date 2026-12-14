// One set of match modes everywhere (Dan, 2026-12-03, locked): "x" normal (whitespace tidied, case
// kept), 'x' any case, `x` exact, ~x~ letters only; line breaks count only when the expected text
// has one.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test('the quotes decide how text matches, for values and elements', async ({ page }) => {
  await page.setContent(
    '<button>Save Draft</button><p id="addr" style="width:60px">12 Main Street Phoenix</p><pre id="two">Line one\nLine two</pre>',
  );
  // Elements: double quotes keep case, single quotes any case, backticks exact, tildes letters only.
  await pb('click the "Save Draft" Button');
  await pb('click the Button with a label that loosely equals "save draft"');
  await pb('click the Button with a label that literally equals "Save Draft"');
  await pb('click the Button with a label that loosely equals "save draft"');
  await expect(pb('click the "save draft" Button', { settings: { waitTime: 300 } })).rejects.toThrow();
  // Values: the same quotes.
  await pb('ensure "Hello   World" is "Hello World"');
  await pb('ensure "HELLO world" loosely equals "hello WORLD"');
  await expect(pb('ensure "Hello  World" literally equals "Hello World"')).rejects.toThrow();
  // Wrapping on the page doesn't matter when the expected text has no line break.
  await pb('ensure the "12 Main Street Phoenix" Text is "12 Main Street Phoenix"');
  await pb('ensure "{{\'Line one\\nLine two\'}}" is "Line one Line two"');
  // An expected line break must line up with one on the page.
  await pb('ensure the Text containing "Line one" is "{{\'Line one\\nLine two\'}}"');
  await expect(
    pb('ensure the Text containing "Line one" is "{{\'Line one Line\\ntwo\'}}"', { settings: { waitTime: 300 } }),
  ).rejects.toThrow();
});
