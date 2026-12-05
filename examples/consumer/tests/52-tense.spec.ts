// Tense on checks (Dan, 2026-12-04, locked): present (is visible), past (was visible, had value: at
// some moment since the last block), new (has appeared, has become: not so when it began), each
// negatable, over "since the last block" or a window of its own.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('a toast that showed for a moment: was visible, has appeared; now it is not visible', async () => {
  await pb('click the "Flash" Button');
  await pb('wait 1 second');
  await pb('ensure the "Saved for a moment" Text is not visible');
  await pb('ensure the "Saved for a moment" Text was visible in the last 10 seconds');
  await pb('ensure the "Saved for a moment" Text has appeared in the last 10 seconds');
  await expect(pb('ensure the "Never shown" Text was visible')).rejects.toThrow(/no/);
  await pb('ensure the "Never shown" Text was not visible');
});

test('has become: a status that changed; one that stayed the same has not', async () => {
  await pb('click the "Flash" Button, then ensure the "Done" Text has appeared');
  await pb('ensure the "Done" Text was visible');
  // Shown since the page loaded, so it has not appeared lately.
  await pb('wait 2 seconds');
  await expect(pb('ensure the "Hover me" Button has appeared in the last 1 second')).rejects.toThrow();
});

test('had value: what a field held at some moment, now included', async () => {
  await pb('enter "Ada" into the "Full name" Textbox');
  await pb('overwrite the "Full name" Textbox with "Bo"');
  await pb('ensure the "Full name" Textbox had value "Ada" in the last 10 seconds');
  await pb('ensure the "Full name" Textbox had value "Bo"');
  await pb('ensure the "Full name" Textbox did not have value "Cy" in the last 10 seconds');
});

test('a secret field keeps no past values, and the log is not on the page (R12-1)', async ({ page }) => {
  await pb('enter "hunter2-r12" into the "Password" Textbox');
  // Now included, the field still holds it; once cleared, nothing in the past does.
  await pb('ensure the "Password" Textbox had value "hunter2-r12"');
  await pb('clear the "Password" Textbox');
  await expect(pb('ensure the "Password" Textbox had value "hunter2-r12" in the last 10 seconds')).rejects.toThrow();
  // Nothing a page script can read: no global, no value anywhere on the window.
  const found = await page.evaluate(() => {
    const w = window as unknown as Record<string | symbol, unknown>;
    const plain = Object.getOwnPropertyNames(w).some((k) => {
      try {
        const v = w[k];
        return typeof v === 'object' && v !== null && !(v instanceof Node) && (JSON.stringify(v)?.includes('hunter2') ?? false);
      } catch {
        return false;
      }
    });
    // PlayBlocks' reader sits under a symbol and gives nothing without its token.
    const bySymbol = Object.getOwnPropertySymbols(w).some((k) => {
      const v = w[k];
      return typeof v === 'function' && JSON.stringify((v as (t: string) => unknown)('guess')).includes('hunter2');
    });
    return plain || bySymbol;
  });
  expect(found).toBe(false);
});
