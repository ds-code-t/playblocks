// Steps: templates are values, steps return values, the project adds its own functions, and its
// one-off code is a code line in the test.
import { expect } from '@playwright/test';
import { data, pb, resolve, test } from 'playblocks';

test('log steps: levels, and error fails the step', async () => {
  await pb('log "Starting the order"');
  await pb('debug "{{users.alice.name}} is here"');
  await expect(pb('fail the step with "Something is wrong"')).rejects.toThrow(/Something is wrong/);
});

/** The project's own code is an ordinary function: a test calls it as a code line. */
async function pickTheme(theme: string): Promise<void> {
  data.set('theme', theme);
  await pb('click the "{{theme}}" Button');
}

test("the project's own code is a code line, and its own function comes from blocks/", async () => {
  await pb('navigate to the "Home" Page');
  await pickTheme('Dark');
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
