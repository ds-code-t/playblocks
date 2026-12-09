// Unfilled templates (Dan, 2026-12-05 02:03 to 02:09, locked; batch 14, G158): a missing reference
// inside text stays as written; where the text leaves PlayBlocks (typed, selected, navigated to,
// sent) it is a warning and a flag on the step by default, and fails naming the template when the
// block's `unresolved` setting is `error` (`allow` or `off` sends it as written, no flag). Braces
// that come inside a value are never templates.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('typing text with an unfilled template fails and names it where the block says error', async () => {
  // The default (batch 14, G158) is a warning and a flag: the text is typed as written.
  await pb('enter "Hi {{nobody}}" into the "Full name" Textbox', { timeout: 500 });
  await pb('ensure the "Full name" Textbox has value "Hi {{nobody}}"', { settings: { unresolved: 'allow' } });
  await pb('clear the "Full name" Textbox');
  await expect(
    pb('enter "Hi {{nobody}}" into the "Full name" Textbox', { timeout: 500, settings: { unresolved: 'error' } }),
  ).rejects.toThrow(/\{\{nobody\}\} is not filled/);
  await pb('save "Ada" as "nobody"');
  await pb('enter "Hi {{nobody}}" into the "Full name" Textbox');
  await pb('ensure the "Full name" Textbox has value "Hi Ada"');
});

test('a block can allow it', async () => {
  await pb('enter "Hi {{nobody2}}" into the "Full name" Textbox', { settings: { unresolved: 'allow' } });
  await pb('ensure the "Full name" Textbox has value "Hi {{nobody2}}"', { settings: { unresolved: 'allow' } });
});

test('text saved now is filled when it is read later', async () => {
  await pb('save "Dear {{guest}}" as "greeting"');
  await expect(
    pb('enter "{{greeting}}" into the "Full name" Textbox', { timeout: 500, settings: { unresolved: 'error' } }),
  ).rejects.toThrow(/\{\{guest\}\} is not filled/);
  await pb('save "Bo" as "guest"');
  await pb('enter "{{greeting}}" into the "Full name" Textbox');
  await pb('ensure the "Full name" Textbox has value "Dear Bo"');
});

test('a check asks for it anywhere: is fully resolved', async () => {
  await pb('save "Order for {{buyer}}" as "subject"');
  await expect(pb('ensure "{{subject}}" is fully resolved', { timeout: 500 })).rejects.toThrow(
    /\{\{buyer\}\} is not filled/,
  );
  await pb('ensure "{{subject}}" is not fully resolved');
  await pb('if "{{subject}}" is fully resolved, save "yes" as "ready", else save "no" as "ready"');
  await pb('ensure "{{ready}}" is "no"');
  await pb('save "Ada" as "buyer"');
  await pb('ensure "{{subject}}" is fully resolved');
});
