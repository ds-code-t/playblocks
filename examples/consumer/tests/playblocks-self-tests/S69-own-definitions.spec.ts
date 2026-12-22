// What a project defines for itself, one definition to a file in profiles/default/: a verb that says
// the steps it runs, an adverb whose meaning is code, a shortcut by name. Steps use them as they use
// PlayBlocks' own.
import { expect, pb, test } from 'playblocks';

test.beforeEach(async ({ page }) => {
  await page.setContent(`
    <ul>
      <li>Bread <input type="checkbox" aria-label="Bread"></li>
      <li>Milk <input type="checkbox" aria-label="Milk"></li>
      <li>Tea <input type="checkbox" aria-label="Tea"></li>
    </ul>
    <label>City <input value="Zürich"></label>
    <p id="saved"></p>
    <script>
      addEventListener('keydown', (e) => {
        if (e.altKey && e.code === 'KeyS') saved.textContent = 'Saved with ' + (e.metaKey ? 'Meta' : 'Control');
      });
    </script>`);
});

test('a verb of its own runs the steps it says, on what the step names', async ({ page }) => {
  await pb('tick off the "Milk" List Item');
  await expect(page.getByLabel('Milk')).toBeChecked();
  await expect(page.getByLabel('Bread')).not.toBeChecked();
  // `it` is what it acted on, as after any verb.
  await pb('ensure the "Tea" List Item is visible, then tick off it, then ensure it contains "Tea"');
  await expect(page.getByLabel('Tea')).toBeChecked();
  // On its own lines `it` is that too, whatever was read before.
  await pb('get "5", then tick off the "Bread" List Item, then save it as "done"');
  await expect(page.getByLabel('Bread')).toBeChecked();
  await pb('ensure "{{done}}" is "Bread"');
});

test('a loop does it to each, in turn', async ({ page }) => {
  await pb('for every List Item, tick off it');
  await expect(page.locator('input:checked')).toHaveCount(3);
});

test('every item at once, and one that cannot be ticked fails with the step that did', async ({ page }) => {
  await pb('tick off every List Item');
  await expect(page.locator('input:checked')).toHaveCount(3);
  const failed = pb('tick off the "City" Textbox');
  await expect(failed).rejects.toThrow(/Checkbox/);
});

test('an adverb of its own compares as its code says; without it, accents count', async () => {
  await pb('ensure the "City" Textbox text accent-blindly equals "Zurich"');
  await pb('ensure the "City" Textbox text does not equal "Zurich"');
  await pb('ensure the "City" Textbox text does not accent-blindly equal "Geneva"');
});

test('a shortcut of its own is pressed by its name', async () => {
  await pb('press "Save order"');
  await pb('ensure the Text containing "Saved with" is visible');
});
