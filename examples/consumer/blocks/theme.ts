// A project step with a typed slot. The Workbench shows the slot as a dropdown with these choices,
// with the help text on its info icon; the builder ("New step…") writes files like this one.
import { data, defineStep, pb } from 'playblocks';

defineStep(
  'set the {theme} theme',
  {
    help: 'Pick the colour theme of the demo shop.',
    slots: { theme: { type: 'choice', values: ['Dark'], help: 'Which theme' } },
  },
  async ({ page }, theme) => {
    data.set('theme', theme);
    await pb('click the "{{theme}}" Button', { page });
  },
);
