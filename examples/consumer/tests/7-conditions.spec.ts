// Ifs written inside a sentence: if, else if and else; the phrases before the if always run.
import { pb, test } from 'playblocks';

test('an inline if runs the rest of the sentence only when its check passes', async () => {
  await pb('navigate to the "Kitchen" Page');
  // The details are hidden, so the first if is false; the else runs.
  await pb(
    'if the "Extra details" Text is visible, save "open" as "state", else click the "More details" Button, then save "opened it" as "state"',
  );
  await pb('ensure "{{state}}" is "opened it"');
  // Now they are visible: the if runs, the else does not.
  await pb('if the "Extra details" Text is visible, save "open" as "state", else save "closed" as "state"');
  await pb('ensure "{{state}}" is "open"');
});

test('else if: the first true branch wins, later ones are not even looked at', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('save "Pro" as "plan"');
  await pb(
    'if "{{plan}}" equals "Basic", save "b" as "picked", else if "{{plan}}" equals "Pro", save "p" as "picked", else if {{missing.deep.path}}, save "never" as "picked", else save "none" as "picked"',
  );
  await pb('ensure "{{picked}}" is "p"');
});

test('phrases before the if always run', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('enter "Ada" into the "Full name" Textbox, then if {{nothing}}, enter "Bo" into the "Full name" Textbox');
  await pb('ensure the "Full name" Textbox is "Ada"');
});
