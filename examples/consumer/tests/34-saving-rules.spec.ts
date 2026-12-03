// Saving rules (Dan, 2026-12-03, locked): "if" on an action skips it quietly on a miss; rules on a
// key throw unless marked ignore ("keeping ... only"); keep N with roll, ignore or error when full
// ("keeping the last 3", "keeping the first 3", "keeping 3 at most"); single and constant stay; a
// secret key works in steps and is masked wherever it could leak.
import { expect } from '@playwright/test';
import { maskText, pb, resolve, test } from 'playblocks';

test('"if" on an action: a miss skips it', async ({ page }) => {
  await page.setContent('<button onclick="this.textContent=\'Saved\'">Save</button>');
  await pb('click the "Cookie" Button if visible, then click the "Save" Button if visible');
  await pb('ensure the "Saved" Button is visible');
  await pb('save "  " as "order" if non-blank, then save "A-1" as "order" if non-blank');
  expect(resolve('{{order}}')).toBe('A-1');
});

test('keep N: roll, ignore or error when full', async () => {
  await pb('save "{{[1, 2, 3, 4]}}" as "recent" keeping the last 3');
  expect(resolve('{{recent[]}}')).toEqual([2, 3, 4]);
  await pb('save "{{[1, 2, 3]}}" as "firstTwo" keeping the first 2');
  expect(resolve('{{firstTwo[]}}')).toEqual([1, 2]);
  await pb('save "a" as "locked" keeping 1 at most');
  await expect(pb('save "b" as "locked"')).rejects.toThrow(/keeps 1 value and is full/);
});

test('rules throw unless marked ignore', async () => {
  await pb('save "Ada" as "name" requiring non-blank');
  await expect(pb('save "" as "name"')).rejects.toThrow(/non-blank values only/);
  await pb('save "{{[\'12\', \'n/a\']}}" as "totals" keeping numbers only');
  expect(resolve('{{totals[]}}')).toEqual(['12']);
});

test('a secret key works in steps and is masked in text', async ({ page }) => {
  await page.setContent('<label>Password <input id="p" type="text"></label>');
  await pb('save "hunter2-xyz" as "pw" as a secret');
  await pb('enter "{{pw}}" into the "Password" Textbox');
  expect(await page.inputValue('#p')).toBe('hunter2-xyz');
  expect(maskText('typed hunter2-xyz here')).not.toContain('hunter2-xyz');
});
