// Saving rules (Dan, 2026-12-03, locked): "if" on an action skips it quietly on a miss; rules on a
// key throw unless marked ignore ("keeping ... only"); keep N with roll, ignore or error when full
// ("keeping the last 3", "keeping the first 3", "keeping 3 at most"); single and constant stay; a
// secret key works in steps and is masked wherever it could leak.
import { expect } from '@playwright/test';
import { maskText, pb, resolve, test } from 'playblocks';

test('"if" on an action: a miss skips it', async ({ page }) => {
  await page.setContent('<button onclick="this.textContent=\'Saved\'">Save</button>');
  await pb('if the "Cookie" Button is visible then click it. if the "Save" Button is visible then click it');
  await pb('ensure the "Saved" Button is visible');
  await pb('if "  " is not blank then save "  " as "order". if "A-1" is not blank then save "A-1" as "order"');
  expect(resolve('{{order}}')).toBe('A-1');
});

test('keep N: roll, ignore or error when full', async () => {
  await pb('save "{{[1, 2, 3, 4]}}" keeping the last 3 as "recent"');
  expect(resolve('{{recent[]}}')).toEqual([2, 3, 4]);
  await pb('save "{{[1, 2, 3]}}" keeping the first 2 as "firstTwo"');
  expect(resolve('{{firstTwo[]}}')).toEqual([1, 2]);
  await pb('save "a" keeping up to 1 as "locked"');
  await expect(pb('save "b" as "locked"')).rejects.toThrow(/keeps 1 value and is full/);
});

test('rules throw unless marked ignore', async () => {
  await pb('save "Ada" requiring non-blank as "name"');
  await expect(pb('save "" as "name"')).rejects.toThrow(/non-blank values only/);
  await pb('save "{{[\'12\', \'n/a\']}}" keeping numbers only as "totals"');
  expect(resolve('{{totals[]}}')).toEqual(['12']);
});

test('a secret key works in steps and is masked in text', async ({ page }) => {
  await page.setContent('<label>Password <input id="p" type="text"></label>');
  await pb('save "hunter2-xyz" kept secret as "pw"');
  await pb('enter "{{pw}}" into the "Password" Textbox');
  expect(await page.inputValue('#p')).toBe('hunter2-xyz');
  expect(maskText('typed hunter2-xyz here')).not.toContain('hunter2-xyz');
});
