// Nesting: flows inside flows, named steps inside named steps, a flow run by a sentence,
// describe blocks inside describe blocks, and test steps grouped with step().
import { expect } from '@playwright/test';
import { data, flow, pb, resolve, step, test, usePage } from 'playblocks';
import { checkout, chooseAndFill } from '../../flows/checkout.ts';

// A flow that reports what it can see: its input, what the test saved, what the group around its call holds.
const peek = flow(
  'Peek',
  { inputs: { note: { kind: 'text', default: 'default note' } } },
  async ({ note }) => ({ note, ofTheTest: data.has('ofTheTest'), ofTheGroup: data.has('ofTheGroup') }),
);

test.describe('checkout', () => {
  test.describe('nested flows', () => {
    test('a flow calls a flow that calls a flow; each gives back a value', async ({ page }) => {
      void page;
      const r = await checkout({ name: 'Ada' });
      expect(r).toEqual({ size: 'Medium', letters: 3, submitted: true });
      await pb('ensure the "submitted Ada" Text is visible');
      // No call gave a key, so what the innermost flow saved is the test's.
      expect(resolve('{{filled}}')).toBe('Ada');
      // A key keeps a run's values apart, with those of every flow inside it.
      await checkout({ name: 'Bo' }, { as: 'second' });
      expect(resolve('{{second.filled}}')).toBe('Bo');
      expect(resolve('{{filled}}')).toBe('Ada');
    });

    test('a sentence runs a flow by name and uses what it gave back', async () => {
      await pb('navigate to the "Kitchen" Page');
      await pb('save "Grace" as "who"');
      await pb('run "Fill the name" passing "name" set to "{{who}}" as "ran"');
      expect(resolve('{{ran}}')).toBe(5);
      expect(resolve('{{ran.filled}}')).toBe('Grace');
      await pb('ensure the "Full name" Textbox is "Grace"');
    });
  });

  test('what a flow sees: its inputs and what the test saved, never the groups around its call', async () => {
    data.set('ofTheTest', 1);
    await step('a group', async () => {
      data.step.set('ofTheGroup', 2);
      expect(await peek()).toEqual({ note: 'default note', ofTheTest: true, ofTheGroup: false });
      expect(await peek({ note: 'given' }, { isolated: true })).toEqual({
        note: 'given',
        ofTheTest: false,
        ofTheGroup: false,
      });
    });
    await expect(pb('run "Peek" passing "just text"')).rejects.toThrow(/map of named values/);
    await expect(pb('run "Peek" passing "nota" set to "x"')).rejects.toThrow(/takes no input "nota"/);
  });

  test('a flow acts where its caller is: code says which page that is', async ({ browser }) => {
    const other = await browser.newPage();
    usePage(other);
    await pb('navigate to the "Kitchen" Page');
    await chooseAndFill({ name: 'Bo' });
    await expect(other.getByLabel('Full name')).toHaveValue('Bo');
    await other.close();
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
    expect(resolve('{{outer.inner1.$status}}')).toBe('passed');
    expect(resolve('{{outer.inner2.b}}')).toBe('2');
    // The group has the values themselves too: a line's name changes nothing about where it saves.
    expect(resolve('{{outer.a}}')).toBe('1');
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
