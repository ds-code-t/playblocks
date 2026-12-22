// Nesting: flows inside flows, named steps inside named steps, a flow run by a sentence,
// describe blocks inside describe blocks, and test steps grouped with step().
import { expect } from '@playwright/test';
import { data, flow, pb, resolve, step, test } from 'playblocks';
import { checkout, chooseAndFill } from '../../flows/checkout.ts';

// A flow that reports what it can see, to prove the seal.
const peek = flow(
  'Peek',
  async ({ parent }) => ({
    note: data.get('note') ?? 'unset',
    secret: data.has('secret'),
    fromParent: parent.get('secret'),
    viaTemplate: resolve('{{parent: secret}}'),
  }),
  { defaults: { note: 'default note' } },
);

test.describe('checkout', () => {
  test.describe('nested flows', () => {
    test('a flow calls a flow that calls a flow; each gives back a value', async ({ page }) => {
      void page;
      const r = await checkout({ name: 'Ada' });
      expect(r).toEqual({ size: 'Medium', letters: 3, submitted: true });
      await pb('ensure the "submitted Ada" Text is visible');
      // What a flow saved is read by its name, from the flow it ran in.
      expect(resolve('{{Checkout.Choose and fill.Fill the name.filled}}')).toBe('Ada');
    });

    test('a sentence runs a flow by name and uses what it gave back', async () => {
      await pb('navigate to the "Kitchen" Page');
      await pb('save "Grace" as "who"');
      await pb('run "Fill the name" passing {{({"name": who})}}', { name: 'ran' });
      expect(resolve('{{ran}}')).toBe(5);
      await pb('ensure the "Full name" Textbox is "Grace"');
    });
  });

  test('a flow is sealed: defaults, an explicit map, and the caller only through parent', async () => {
    data.set('secret', 's3');
    expect(await peek()).toEqual({ note: 'default note', secret: false, fromParent: 's3', viaTemplate: 's3' });
    expect((await peek({ note: 'given' })).note).toBe('given');
    await expect(pb('run "Peek" passing "just text"')).rejects.toThrow(/map of named values/);
  });

  test('a flow takes a page passed on purpose', async ({ browser }) => {
    const other = await browser.newPage();
    await pb('navigate to the "Kitchen" Page', { page: other });
    await chooseAndFill({ name: 'Bo', page: other });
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
