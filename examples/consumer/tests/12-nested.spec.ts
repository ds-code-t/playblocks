// Nesting: flows inside flows, named steps inside named steps, a flow run by a sentence,
// describe blocks inside describe blocks, and test steps grouped with step().
import { expect } from '@playwright/test';
import { pb, resolve, step, test } from 'playblocks';
import { checkout } from '../flows/checkout.ts';

test.describe('checkout', () => {
  test.describe('nested flows', () => {
    test('a flow calls a flow that calls a flow; each gives back a value', async ({ page }) => {
      const r = await checkout(page, 'Ada');
      expect(r).toEqual({ size: 'Medium', letters: 3, submitted: true });
      await pb('ensure the "submitted Ada" Text is visible');
      // Each flow's values are reachable by its name once it finishes.
      expect(resolve('{{Fill the name.filled}}')).toBe('Ada');
    });

    test('a sentence runs a flow by name and uses what it gave back', async () => {
      await pb('navigate to the "Kitchen" Page');
      await pb('run "Fill the name" with "Grace"', { name: 'ran' });
      expect(resolve('{{ran}}')).toBe(5);
      await pb('ensure the "Full name" Textbox has value "Grace"');
    });
  });

  test('named steps inside a named group: each keeps its record and what it saved', async () => {
    await step(
      'outer',
      async () => {
        await pb('save "1" as "a"', { name: 'inner1' });
        await pb('save "2" as "b"', { name: 'inner2' });
      },
      { name: 'outer' },
    );
    expect(resolve('{{inner1.$status}}')).toBe('passed');
    expect(resolve('{{inner2.b}}')).toBe('2');
  });

  test('test.step groups and pb steps nest in the report', async () => {
    await test.step('first group', async () => {
      await test.step('a nested group', async () => {
        await pb('save "deep" as "where"');
      });
    });
    expect(resolve('{{where}}')).toBe('deep');
  });
});
