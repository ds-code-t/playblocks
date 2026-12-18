// One set of match modes everywhere, said by the comparing adverb: none (whitespace tidied, case
// kept), loosely (any case), literally (exact), alphanumerically (letters and digits only); line
// breaks count only when the expected text has one.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test('the comparing adverb decides how text matches, for values and elements', async ({ page }) => {
  await page.setContent(
    '<button>Save Draft</button><p id="addr" style="width:60px">12 Main Street Phoenix</p><pre id="two">Line one\nLine two</pre>',
  );
  // Elements: a name keeps case; a label compared with an adverb matches its way.
  await pb('click the "Save Draft" Button');
  await pb('click the Button with a label that loosely equals "save draft"');
  await pb('click the Button with a label that literally equals "Save Draft"');
  await pb('click the Button with a label that loosely equals "save draft"');
  await expect(pb('click the "save draft" Button', { profile: { waitTime: 300 } })).rejects.toThrow();
  // Values: the same adverbs.
  await pb('ensure "Hello   World" is "Hello World"');
  await pb('ensure "HELLO world" loosely equals "hello WORLD"');
  await expect(pb('ensure "Hello  World" literally equals "Hello World"')).rejects.toThrow();
  // Wrapping on the page doesn't matter when the expected text has no line break.
  await pb('ensure the "12 Main Street Phoenix" Text is "12 Main Street Phoenix"');
  await pb('ensure "{{\'Line one\\nLine two\'}}" is "Line one Line two"');
  // An expected line break must line up with one on the page.
  await pb('ensure the Text containing "Line one" is "{{\'Line one\\nLine two\'}}"');
  await expect(
    pb('ensure the Text containing "Line one" is "{{\'Line one Line\\ntwo\'}}"', { profile: { waitTime: 300 } }),
  ).rejects.toThrow();
});
