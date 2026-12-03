// Steps: templates are values, steps return values, and the project adds its own steps and functions.
import { expect } from '@playwright/test';
import { data, pb, resolve, test } from 'playblocks';

test('return values, key: and step:', async () => {
  // A named step's return value is its $RETURN; key: runs it again and gives what it returned.
  await pb('return "{{(40 + 2)}}"', { name: 'answer' });
  expect(resolve('{{answer}}')).toBe(42);
  await pb('save "{{key:answer}}" as "a2"');
  expect(resolve('{{a2}}')).toBe(42);
  // step: runs one sentence inline and uses its return value.
  await pb('save "{{step:return [[inline]]}}" as "a3"');
  expect(resolve('{{a3}}')).toBe('inline');
});

test('log steps: levels, and error fails the step', async () => {
  await pb('log "Starting the order" as info');
  await pb('log "{{users.alice.name}} is here" as debug');
  await expect(pb('log "Something is wrong" as error')).rejects.toThrow(/Something is wrong/);
});

test("the project's own step and function (from blocks/)", async () => {
  await pb('navigate to the "Home" Page');
  // blocks/theme.ts: defineStep('set the {theme} theme', { slots: ... }, ...)
  await pb('set the "Dark" theme');
  await pb('ensure the "Theme: Dark" Text is visible');
  // blocks/initials.ts: defineFunction('initials', ...), used as $initials(...).
  expect(resolve('{{$initials("Ada Lovelace")}}')).toBe('AL');
});

test('dynamic steps: a template supplies the verb', async () => {
  await pb('navigate to the "Home" Page');
  data.set('verb', 'click');
  await pb('{{verb}} the "Save" Button', { dynamic: true });
  await pb('ensure the "Saved" Text is visible');
});

test('a service call stored as data', async () => {
  // data/calls/stock.yaml: a SQLite query; {{qty}} becomes a bound parameter, never SQL text.
  data.set('qty', 21);
  await pb('call the "stock" Service', { name: 'stockCall' });
  expect(JSON.stringify(resolve('{{stockCall}}'))).toMatch(/42/);
});
