// How a line is put together: who does it, what joins its steps, how many things it means, where one
// thing stands to another, and claims in a group. Each is shown to hold and shown to fail.
import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';

test.beforeEach(async ({ page }) => {
  void page;
  await pb('navigate to the "Board" Page');
});

test('who does it, and what joins two steps: a semicolon, an arrow', async () => {
  await pb('I click the "Add" Button, then ensure the "added 1" Text is visible');
  await pb('click the "Add" Button; click the "Add" Button');
  await pb('ensure the "added 3" Text is visible');
  await pb('click the "Add" Button -> click the "Add" Button');
  await pb('ensure the "added 5" Text is visible');
  await pb('click the "Add" Button 2 times -> click the "Add" Button');
  await pb('ensure the "added 8" Text is visible');
});

test('a colon after a place, and after how many times', async () => {
  await pb('in the "Team" Table: click the 1st "View" Button');
  await pb('ensure the "viewed Ada" Text is visible');
  await pb('3 times: click the "Add" Button');
  await pb('ensure the "added 3" Text is visible');
});

test('if … then …: the step runs only when the condition holds', async () => {
  await pb('if the "Pay" Button is visible then click the "Add" Button');
  await pb('if the "Refund" Button is visible then click the "Add" Button');
  await pb('ensure the "added 1" Text is visible');
});

test('how many to act on: 2 of them, 3 of them', async () => {
  await pb('click 2 of the "View" Buttons, then ensure the "viewed Bo" Text is visible');
  await pb('click 3 "View" Buttons, then ensure the "viewed Cy" Text is visible');
  await expect(pb('click 4 "View" Buttons', { timeout: 500 })).rejects.toThrow();
});

test('how many a check holds for: at least, at most, some', async () => {
  await pb('ensure at least 2 of the Checkboxes are checked');
  await expect(pb('ensure at least 3 of the Checkboxes are checked', { timeout: 500 })).rejects.toThrow(/2 of 3/);
  await pb('ensure at most 3 Rows are visible');
  await expect(pb('ensure at most 2 Rows are visible', { timeout: 500 })).rejects.toThrow(/3 of 3/);
  await pb('ensure some Row contains "Ada"');
  await expect(pb('ensure some Row contains "Zoe"', { timeout: 500 })).rejects.toThrow(/0 of 3/);
});

test('how many: a count less than, the only, a margin', async () => {
  await pb(`ensure the Rows' count is less than 5`);
  await expect(pb(`ensure the Rows' count is less than 3`, { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('ensure the only 3 Rows are visible');
  await expect(pb('ensure the only 2 Rows are visible', { timeout: 500 })).rejects.toThrow(/3 of 3/);
  await pb('ensure exactly 3 Rows within 1 are visible');
  await expect(pb('ensure exactly 5 Rows within 1 are visible', { timeout: 500 })).rejects.toThrow(/3 of 3/);
});

test('acting by where a thing stands: left of, right of, between', async () => {
  await pb('click the Checkbox left of the 2nd "View" Button, then ensure every Checkbox is checked');
  await pb('click the Button right of the "Ada" Text, then ensure the "viewed Ada" Text is visible');
  await pb('click the "View" Button between the "Bo" Text and the "Cy" Text');
  await pb('ensure the "viewed Bo" Text is visible');
});

test('where a thing stands, as a check: between, before, over another, left of, in', async () => {
  await pb('ensure the 1st List is between the 1st Table and the Form');
  await expect(pb('ensure the 1st Table is between the 1st List and the Form', { timeout: 500 })).rejects.toThrow(
    /0 of 1/,
  );
  await pb('ensure the 1st Row is before the 2nd Row');
  await expect(pb('ensure the 2nd Row is before the 1st Row', { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('ensure the Card overlaps the "Pay" Button');
  await expect(pb('ensure the Card overlaps the "Docs" Link', { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('ensure the 1st Checkbox is left of the "Ada" Text');
  await expect(pb('ensure the 1st "View" Button is left of the "Ada" Text', { timeout: 500 })).rejects.toThrow(
    /0 of 1/,
  );
  await pb('ensure the 1st "View" Button is in the "Team" Table');
  await expect(pb('ensure the "Pay" Button is in the "Team" Table', { timeout: 500 })).rejects.toThrow(/0 of 1/);
});

test('is there or not, alone and in a place', async () => {
  await pb('ensure the "Pay" Button exists, then ensure the 1st "View" Button exists in the "Team" Table');
  await pb('ensure exactly 3 Rows existing are visible');
  await expect(pb('ensure the "Refund" Button exists', { timeout: 500 })).rejects.toThrow(/nothing matches it/);
  await expect(pb('ensure the "Pay" Button exists in the "Team" Table', { timeout: 500 })).rejects.toThrow(
    /nothing matches it/,
  );
});

test('claims in a group', async () => {
  await pb('ensure the 1st Row (contains "Ada" or contains "Zoe") and is visible');
  await expect(
    pb('ensure the 1st Row (contains "Yan" or contains "Zoe") and is visible', { timeout: 500 }),
  ).rejects.toThrow(/0 of 1/);
});

test('a claim turned round, states in a group, one more thing said of the same noun', async () => {
  await pb('ensure the 1st Row does not contain "Bo"');
  await expect(pb('ensure the 1st Row does not contain "Ada"', { timeout: 500 })).rejects.toThrow(/Ada/);
  await pb('ensure the 1st Checkbox is (checked and enabled)');
  await expect(pb('ensure the 2nd Checkbox is (checked or disabled)', { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('ensure the Item that contains "A" and that contains "B" is the 1st Item');
});

test('the next thing is one thing, not every one after it', async () => {
  await pb('click the 1st "View" Button, then click the next "View" Button');
  await pb('ensure the "viewed Bo" Text is visible', { timeout: 1000 });
});

test('before means earlier on the page, wherever the two stand', async () => {
  await pb('ensure the "Ada" Text is before the "Bo" Text', { timeout: 1000 });
});

test('left of a text is on its own row, not on the one below too', async ({ page }) => {
  await pb('click the Checkbox left of the "Bo" Text');
  expect(await page.getByRole('checkbox').evaluateAll((l) => l.map((x) => (x as HTMLInputElement).checked))).toEqual([
    true,
    true,
    true,
  ]);
  await pb('ensure the Cell above the "Bo" Text is "Ada", then ensure the Cell below the "Bo" Text is "Cy"');
});

test('what a thing sits in: its Parent, its Ancestors', async () => {
  await pb('ensure the Parent of the 1st "View" Button is a Cell');
  await pb('ensure the Parent of the Parent of the 1st "View" Button is the 1st Row');
  await expect(pb('ensure the Parent of the 1st "View" Button is a Row', { timeout: 500 })).rejects.toThrow(/0 of 1/);
  await pb('ensure an Ancestor of the 1st "View" Button is a Table');
  await expect(pb('ensure an Ancestor of the 1st "View" Button is a List', { timeout: 500 })).rejects.toThrow(/0 of/);
});

test('what sits in a thing: its Children, its Descendants', async () => {
  await pb('ensure the 1st Child of the "Letters" List contains "A and B"');
  await pb('ensure exactly 3 Children of the "Letters" List are visible');
  await expect(pb('ensure exactly 4 Children of the "Letters" List are visible', { timeout: 500 })).rejects.toThrow();
  await pb('ensure exactly 4 Descendants of the "Letters" List are visible');
  await expect(pb('ensure no Descendant of the "Letters" List is visible', { timeout: 500 })).rejects.toThrow(/4 of 4/);
  await pb('ensure no Descendant of the 1st Child of the "Letters" List is visible');
});

test('the Default Context is where the line started: the whole page again', async () => {
  await pb('in the Default Context, click the "Pay" Button');
  await pb('in the "Order" Form, ensure the "Phone" Textbox is visible, then in the Default Context, click the "Add" Button');
  await pb('ensure the "added 1" Text is visible');
  await pb('in the "Order" Form:', async () => {
    await expect(pb('in the Default Context, click the "Add" Button', { timeout: 500 })).rejects.toThrow(
      /no Button is called "Add"/,
    );
  });
});

test('a margin on a count: three rows are four within one', async () => {
  await pb('ensure exactly 4 Rows within 1 are visible');
  await expect(pb('ensure exactly 5 Rows within 1 are visible', { timeout: 500 })).rejects.toThrow(/3 of 3/);
});
