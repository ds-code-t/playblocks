// True and false (Dan, 2026-12-03, locked): ifs written inside a sentence, with else if and
// else; the false-values rule as the default wherever a value is read as true or false; and a
// value that carries its own rule ($truthy, $hasValue, $hasNoValue, $asWritten).
import { expect } from '@playwright/test';
import { isTrue, pb, resolve, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('an inline if runs the rest of the sentence only when its check passes', async () => {
  // The details are hidden, so the first if is false; the else runs.
  await pb(
    'if the "Extra details" Text is visible, save "open" as "state", else click the "More details" Button, then save "opened it" as "state"',
  );
  expect(resolve('{{state}}')).toBe('opened it');
  // Now they are visible: the if runs, the else does not.
  await pb('if the "Extra details" Text is visible, save "open" as "state", otherwise save "closed" as "state"');
  expect(resolve('{{state}}')).toBe('open');
});

test('else if: the first true branch wins, later ones are not even looked at', async () => {
  await pb('save "Pro" as "plan"');
  await pb(
    'if "{{plan}}" equals "Basic", save "b" as "picked", else if "{{plan}}" equals "Pro", save "p" as "picked", else if {{missing.deep.path}}, save "never" as "picked", else save "none" as "picked"',
  );
  expect(resolve('{{picked}}')).toBe('p');
});

test('phrases before the if always run', async () => {
  await pb('enter "Ada" into the "Full name" Textbox, then if {{nothing}}, enter "Bo" into the "Full name" Textbox');
  await pb('ensure the "Full name" Textbox has value "Ada"');
});

test('values read by the false-values rule, or by their own rule', async () => {
  for (const [value, expected] of [
    ['0', false],
    ['0.0', false],
    ['no', false],
    ['nil', false],
    [' ', false],
    ['yes', true],
    ['12', true],
  ] as const) {
    await pb(`save "${value}" as "v", then save "false" as "r", then if {{v}}, save "true" as "r"`);
    expect(resolve('{{r}}'), value).toBe(String(expected));
    expect(isTrue(value), value).toBe(expected);
  }
  await pb('save "" as "note", then save "no" as "empty", then if {{note}} has no value, save "yes" as "empty"');
  expect(resolve('{{empty}}')).toBe('yes');
  // A value carries its own rule wherever it goes.
  expect(resolve('{{$truthy("0")}}')).toBe(false);
  expect(resolve('{{$asWritten("0")}}')).toBe(true);
  expect(resolve('{{$hasValue(0)}}')).toBe(true);
});

test('a broken condition is an error, not false', async () => {
  // An unknown capitalised type name goes to Custom * since 2026-12-09 (lexicon row 9); a lowercase
  // one is still unknown, and the condition is an error.
  await expect(pb('if the "Cookie" banner thing is visible, click it')).rejects.toThrow(
    /unknown element category "banner thing"/,
  );
});
