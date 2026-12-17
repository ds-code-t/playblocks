// True and false: ifs written inside a sentence, with else if and
// else; the false-values rule as the default wherever a value is read as true or false; and a
// value that carries its own rule ($truthy, $hasValue, $hasNoValue, $asWritten).
import { expect } from '@playwright/test';
import { isTrue, pb, resolve, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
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
  // An unknown capitalised type name goes to Custom * since 2026-12-09; a lowercase
  // one is still unknown, and the condition is an error.
  await expect(pb('if the "Cookie" banner thing is visible, click it')).rejects.toThrow(
    /"banner" is not a known word/,
  );
});
