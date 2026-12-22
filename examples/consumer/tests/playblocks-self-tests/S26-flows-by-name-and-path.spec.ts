// Finding what a run step runs: a plain name looks in the flows folder
// (no import needed), a path reaches any flow or test, a named set of defaults is picked by name,
// "passing the current context" hands the enclosing step's values (a repeat's row) to the call, and a
// run's key keeps what it saves apart.
import { expect } from '@playwright/test';
import { data, log, pb, profile, repeat, resolve, step, table, test } from 'playblocks';

test('a plain name finds the flow in the flows folder, without importing it', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('run "Fill the name" passing "name" set to "Folder" as "typed"');
  expect(resolve('{{typed}}')).toBe(6);
  await pb('ensure the "Full name" Textbox is "Folder"');
});

test('a named set of values, and what the call passes over it', async () => {
  await pb('run "Greet" using the "admin" Profile as "a"');
  expect(resolve('{{a}}')).toBe('Hello Alice!');
  await pb('run "Greet" passing "punctuation" set to "?" using the "guest" Profile as "g"');
  expect(resolve('{{g}}')).toBe('Hello Guest?');
  // No set named: the first set.
  await pb('run "Greet" as "first"');
  expect(resolve('{{first}}')).toBe('Hello Alice!');
  await expect(pb('run "Greet" using the "nobody" Profile')).rejects.toThrow(/no set of values named "nobody"/);
});

test('a save to the test inside a flow reaches the test, past the key of its run', async () => {
  await pb('run "Note the order" passing "order" set to "1042" as "note"');
  expect(resolve('{{noted}}')).toBe('1042');
  expect(resolve('{{note.own}}')).toBe('1042');
  expect(resolve('{{own}}')).toBeNull();
});

test('the same key twice is the same map; a whole map fills the inputs its names match', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('save {{({"name": "Ada", "age": 36})}} as "buyer"');
  await pb('run "Fill the name" passing "{{buyer}}" as "fill"');
  await pb('run "Fill the name" passing "{{buyer}}" passing "name" set to "Bo" as "fill"');
  expect(resolve('{{fill.filled}}')).toBe('Bo');
  expect(resolve('{{fill.filled[0]}}')).toBe('Ada');
  expect(resolve('{{fill.$runs}}')).toBe(2);
});

test('a thing passed to a flow is the element: the flow finds the row again', async () => {
  await pb('navigate to the "Kitchen" Page');
  await pb('run "View the row" passing "row" set to the "A-2 open View" Row');
  await pb('ensure the "viewing A-2" Text is visible');
  await expect(pb('run "View the row" passing "row" set to the "Submit" Button')).rejects.toThrow(
    /the row of "View the row" is a Row, and this is the "Submit" Button/,
  );
});

test('a path reaches a flow in any file', async () => {
  await pb('run "flows/checkout.ts > Greet" using the "guest" Profile as "p"');
  expect(resolve('{{p}}')).toBe('Hello Guest!');
  await expect(pb('run "flows/nowhere.ts > Greet"')).rejects.toThrow(/no file/);
});

test("passing the current context: each row of a repeat goes into the call", async () => {
  const seen: unknown[] = [];
  await repeat({ forEveryRow: table([['who'], ['Ada'], ['Bo']]) }, async () => {
    seen.push(await pb("run \"Greet\" passing the current context"));
  });
  expect(seen).toEqual(['Hello Ada!', 'Hello Bo!']);
});

test('a test called by path runs as its own run and gives back what it saved', async () => {
  test.setTimeout(90_000);
  await pb(
    'run "tests/12-target.spec.ts > saves what it was given" passing "given" set to "from the caller" as "nested"',
  );
  // What the called test saved comes back as the step's result, and is read by the key as a flow's is.
  expect(resolve('{{nested}}')).toEqual({ echo: 'from the caller' });
  expect(resolve('{{nested.echo}}')).toBe('from the caller');
});

test('steps nested under a step run after it, inside it, with its result', async () => {
  let given: unknown;
  await pb('run "Greet" using the "guest" Profile', async (result) => {
    given = result;
    await pb('save "{{$RETURN}}" as "got"');
  });
  expect(given).toBe('Hello Guest!');
  expect(resolve('{{got}}')).toBe('Hello Guest!');
});

test('a disabled step is skipped, with everything nested under it', async () => {
  let ran = false;
  await pb('save "x" as "never"', { skip: true }, async () => {
    ran = true;
  });
  expect(ran).toBe(false);
  expect(resolve('{{never}}')).toBeNull();
  expect(await repeat({ times: 3, skip: true }, () => {})).toBe(0);
  // Groups and log blocks too.
  await step('Off group', async () => {
    ran = true;
  }, { skip: true });
  await log('Off block', async () => {
    ran = true;
  }, { type: 'container', skip: true });
  expect(ran).toBe(false);
});

// The named step as an entity: status, runs from 1, result, worked and
// error, the same shape whether the step is a sentence, a group or a flow.
test("a named step's record: status, runs, result, worked and error", async () => {
  await pb('save "1" as "x"', { name: 'Saver' });
  await pb('save "2" as "x"', { name: 'Saver' });
  expect(resolve('{{Saver.$status}}')).toBe('passed');
  expect(resolve('{{Saver.$runs}}')).toBe(2);
  expect(resolve('{{Saver.$passed}}')).toBe(true);
  await pb('run "Greet" using the "admin" Profile as "Greeting"');
  expect(resolve('{{Greeting.$RETURN}}')).toBe('Hello Alice!');
  expect(resolve('{{Greeting.$passed}}')).toBe(true);
  await pb('ensure the "Nowhere" Text is visible', { name: 'Missing', ifItFails: 'ignore', timeout: 300 });
  expect(resolve('{{Missing.$status}}')).toBe('failed');
  expect(resolve('{{Missing.$passed}}')).toBe(false);
  expect(String(resolve('{{Missing.$error.message}}'))).toMatch(/Nowhere/);
  // A group (step()) records the same fields.
  const { step } = await import('playblocks');
  await expect(
    step('Breaks', async () => {
      throw new Error('on purpose');
    }, { name: 'Breaks' }),
  ).rejects.toThrow('on purpose');
  expect(resolve('{{Breaks.$status}}')).toBe('failed');
  expect(resolve('{{Breaks.$passed}}')).toBe(false);
  expect(resolve('{{Breaks.$error.message}}')).toBe('on purpose');
  expect(resolve('{{Breaks.$runs}}')).toBe(1);
});

test("a flow takes the caller's settings and reads what the test saved; the run line changes both", async () => {
  profile({ stepPause: 7 });
  data.set('ofTheTest', 'saved');
  await step('a group', async () => {
    data.step.set('onlyTheGroup', 'near');
    const usual = { pause: 7, groupValue: null, testValue: 'saved' };
    expect(await pb('run "Read my pause"')).toEqual(usual);
    expect(await pb('run "Read my pause" with own settings')).toEqual({ ...usual, pause: 0 });
    expect(await pb('run "Read my pause" passing the current context')).toEqual({ ...usual, groupValue: 'near' });
    expect(await pb('run "Read my pause" in isolation')).toEqual({ ...usual, testValue: null });
    profile({ isolated: true });
    expect(await pb('run "Read my pause"')).toEqual({ ...usual, testValue: null });
  });
});
