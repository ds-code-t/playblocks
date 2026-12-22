// Slots: a reference with the kind of what may fill it in front, and what a function says it gives.
import { expect } from '@playwright/test';
import { data, pb, test } from 'playblocks';

test('a slot says what may fill it: a thing by its name, a value of a type, a word', async () => {
  await pb('navigate to the "Kitchen" Page');
  // A text is the name of a thing of that type; what is no such thing stops the step.
  await pb('save "Full name" as "field"');
  await pb(`enter "Ada Lovelace" into '@typeable: {{field}}'`);
  await pb(`ensure 'Textbox: {{field}}' is "Ada Lovelace"`);
  await expect(pb(`click 'Button: {{field}}'`, { timeout: 500 })).rejects.toThrow(/nothing was found/);
  // A text is read as the type; one that is none of it stops the step.
  await pb('save "42" as "answer"');
  await pb(`ensure 'number: {{answer}}' is less than 100`);
  await expect(pb(`ensure 'number: {{field}}' is less than 100`)).rejects.toThrow(
    /'number: \{\{field\}\}' takes a number, and \{\{field\}\} holds "Full name"/,
  );
});

test('a slot for a word is filled before the step is read', async () => {
  await pb('navigate to the "Kitchen" Page');
  for (const state of ['visible', 'enabled']) {
    data.set('state', state);
    await pb(`ensure the "Full name" Textbox is '~state: {{state}}'`);
  }
  data.set('how', 'loosely');
  await pb(`ensure "ADA" '~adverb/~none: {{how}}' equals "ada"`);
  // One that may be filled with nothing vanishes.
  await pb(`ensure "ada" '~adverb/~none: {{nobody}}' equals "ada"`);
  await expect(pb(`'click/hover over: {{state}}' the "Full name" Textbox`)).rejects.toThrow(
    /takes one of click, hover over/,
  );
});

test('a function says the kind it takes and the kind it gives', async () => {
  await pb('ensure {{$initials("Ada Lovelace")}} is "AL"');
  await expect(pb('log {{$initials(5)}}')).rejects.toThrow(/the text of \$initials is a text, and this is/);
});
