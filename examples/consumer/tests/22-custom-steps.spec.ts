// A step of the project's own (profiles/default/custom-steps/send-order.ts): its words, with what fills each
// slot in parentheses.
import { expect } from '@playwright/test';
import { data, pb, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('a custom step is given a thing and a word, and gives a value', async () => {
  await pb(`'(send (the Row containing "A-2") by (express))', then save it as "sent"`);
  await pb('ensure the "viewing A-2" Text is visible, and the "Express" Radio is checked');
  await pb('ensure "{{sent}}" is "A-2"');
  // What fills its slots is there while it runs, and no longer.
  expect(data.get('order')).toBeUndefined();
});

test('it stands wherever an action does', async () => {
  await pb('save the Row containing "A-3" as "order"');
  await pb(`click the "Express" Radio, then try '(send ({{order}}) by (standard))'`);
  await pb('ensure the "viewing A-3" Text is visible, and the "Standard" Radio is checked');
  await pb(`if '(send (the Row containing "A-1") by (standard))' then log "sent {{it}}", else log "none"`);
});

test('a slot filled with another kind, and words of no step, are refused as the line is read', async () => {
  await expect(pb(`'(send (the "Submit" Button) by (express))'`)).rejects.toThrow(
    /\(order\) takes a Row, and this is a Button/,
  );
  await expect(pb(`'(send (the 1st Row) by (rocket))'`)).rejects.toThrow(
    /\(speed\) takes "standard" or "express", and this is the value "rocket"/,
  );
  await expect(pb(`'(sent (the 1st Row) by (express))'`)).rejects.toThrow(
    /no custom step "sent \(\) by \(\)"; did you mean "send \(\) by \(\)"\?/,
  );
});
