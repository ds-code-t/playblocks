// What a save keeps and refuses, how long it lasts, who wrote it, and what a tracked value was to the
// test. Then values read out of data handed to a step, and the lines a test writes to its log.
import { expect } from '@playwright/test';
import { data, flow, log, pb, repeat, resolve, test, trackedValues } from 'playblocks';

test('what a save drops: keeping text, keeping what is not blank, keeping what is something', async () => {
  data.set('mixed', ['1', '', 'x', null, 2]);
  await pb('save "{{mixed}}" keeping text only as "texts"');
  expect(resolve('{{$all(texts)}}')).toEqual(['1', '', 'x']);
  await pb('save "{{mixed}}" keeping non-blank only as "filled"');
  expect(resolve('{{$all(filled)}}')).toEqual(['1', 'x', 2]);
  await pb('save "{{mixed}}" keeping non-null only as "there"');
  expect(resolve('{{$all(there)}}')).toEqual(['1', '', 'x', 2]);
});

test('what a save refuses: requiring numbers, text, something', async () => {
  data.set('mixed', ['1', '', 'x', null, 2]);
  data.set('amounts', ['1', 2]);
  data.set('names', ['Ada', 'Bo']);
  await pb('save "{{amounts}}" requiring numbers as "sums"');
  await expect(pb('save "{{names}}" requiring numbers as "bad sums"')).rejects.toThrow(/takes numbers values only/);
  await pb('save "{{names}}" requiring text as "people"');
  await expect(pb('save "{{amounts}}" requiring text as "bad people"')).rejects.toThrow(/takes text values only/);
  await pb('save "{{names}}" requiring non-null as "all"');
  await expect(pb('save "{{mixed}}" requiring non-null as "bad all"')).rejects.toThrow(/takes non-null values only/);
});

test('how many a name keeps: the last ones, the first ones, up to a number', async () => {
  for (const x of ['a', 'b', 'c']) {
    data.set('x', x);
    await pb('save "{{x}}" keeping the last 2 as "latest"');
    await pb('save "{{x}}" keeping the first 2 as "earliest"');
  }
  expect(resolve('{{$all(latest)}}')).toEqual(['b', 'c']);
  expect(resolve('{{$all(earliest)}}')).toEqual(['a', 'b']);
  await pb('save "a" keeping up to 1 as "one"');
  await expect(pb('save "b" keeping up to 1 as "one"')).rejects.toThrow(/is full/);
});

test('how long a save lasts: to the step, to the parent, and with no place named', async () => {
  await log('Outer', async () => {
    await pb('save "short" to the step as "brief"', async () => {
      await pb('ensure "{{brief}}" is "short"');
    });
    expect(data.has('brief')).toBe(false);
    await pb('save "longer" to the parent as "kept"');
    await pb('save "longest" as "always"');
    expect(data.get('kept')).toBe('longer');
  });
  expect(data.has('kept')).toBe(false);
  expect(data.get('always')).toBe('longest');
});

const inputs = { drink: { kind: 'text' } };
const noteTea = flow('Ada notes', { inputs }, async () => {
  await pb('save "{{drink}}" kept per writer to the test as "drinks"');
});
const noteCoffee = flow('Bo notes', { inputs }, async () => {
  await pb('save "{{drink}}" kept per writer to the test as "drinks"');
});

test('each writer keeps its own value under one name', async () => {
  await noteTea({ drink: 'tea' });
  await noteCoffee({ drink: 'coffee' });
  await noteTea({ drink: 'water' });
  // The writer is the flow; what it writes again takes the place of what it wrote before.
  expect(resolve('{{$linked(drinks)}}')).toEqual({ 'Ada notes': 'water', 'Bo notes': 'coffee' });
});

test('what a tracked value was to the test: reused, modified, closed', async () => {
  await pb('track "U-1" under "customer" that was reused');
  await pb('track "O-1" under "customer" that was modified');
  await pb('track "O-2" under "customer" that was closed');
  expect(trackedValues('customer').map((v) => [v.value, v.role])).toEqual([
    ['U-1', 'reused'],
    ['O-1', 'modified'],
    ['O-2', 'closed'],
  ]);
});

test('data handed to a step: its rows, their cells, every thing in it', async () => {
  data.set('orders', [
    { id: 'O-1', buyer: 'Ada', state: 'open' },
    { id: 'O-2', buyer: 'Bo', state: 'closed' },
  ]);
  await pb('ensure the Data Row containing "Ada" in {{orders}} exists');
  await expect(pb('ensure the Data Row containing "Cy" in {{orders}} exists', { timeout: 300 })).rejects.toThrow();
  await pb('ensure the "state" Data Cell of the 1st Data Row in {{orders}} is "open"');
  await pb('ensure every Data Row in {{orders}} contains "O-"');
  await expect(pb('ensure every Data Row in {{orders}} contains "open"', { timeout: 300 })).rejects.toThrow();
  await pb('ensure the Data Table in {{orders}} contains "Ada"');
});

test('a value masked when it is saved: used as it is, never written down', async ({ page }) => {
  await page.setContent('<label>Pin <input id="pin"></label>');
  data.set('pin', 'tok-9431');
  await pb('save {{pin}} mask as "secret"');
  await pb('enter {{secret}} unmask into the "Pin" Textbox');
  expect(await page.locator('#pin').inputValue()).toBe('tok-9431');
});

test('lines of the log at their own level', async () => {
  await pb('trace "the smallest detail", then warn "slow search"');
});

test('the levels of those lines are in the record', async () => {
  const { existsSync, readdirSync, readFileSync } = await import('node:fs');
  const own = process.env.PLAYBLOCKS_LAUNCH_ID;
  test.skip(!own, 'no record of this launch: the reporter is off');
  const root = `playblocks-results/${own}`;
  const lines = () =>
    readdirSync(root)
      .map((d) => `${root}/${d}/log.jsonl`)
      .filter((f) => existsSync(f))
      .flatMap((f) => readFileSync(f, 'utf8').trim().split('\n'));
  await expect.poll(() => lines().some((l) => l.includes('slow search') && l.includes('"warn"'))).toBe(true);
  expect(lines().some((l) => l.includes('the smallest detail') && l.includes('"trace"'))).toBe(true);
});

test('for every Data Row, and every Thing, in stored data: the steps run once for each', async () => {
  data.set('orders', [{ id: 'O-1' }, { id: 'O-2' }]);
  const seen: unknown[] = [];
  await pb('for every Data Row in {{orders}}:', async () => {
    seen.push(resolve('{{id}}'));
  });
  await pb('for every Thing in {{orders}}:', async () => {
    seen.push(resolve('{{$current.id}}'));
  });
  expect(seen).toEqual(['O-1', 'O-2', 'O-1', 'O-2']);
});

test('every Thing in a list handed to the step', async () => {
  data.set('orders', [{ id: 'O-1' }, { id: 'O-2' }]);
  await pb('ensure every Thing in {{orders}} contains "O-"');
  await expect(pb('ensure every Thing in {{orders}} contains "O-1"', { timeout: 300 })).rejects.toThrow(/1 of 2/);
  await pb('ensure no Thing in {{orders}} contains "O-3"');
  await expect(pb('ensure no Thing in {{orders}} contains "O-1"', { timeout: 300 })).rejects.toThrow(/1 of 2/);
});

test('how many times a loop has gone round', async () => {
  await repeat(2, async () => {
    await pb(`ensure the Step's round is less than 3, then save the Step's round to the test as "round"`);
    await pb(`log the Step's round`);
  });
  expect(resolve('{{round}}')).toBe(2);
  await expect(pb(`log the Step's round`)).rejects.toThrow(/loop/);
});

test('a save of several things keeps each of them', async ({ page }) => {
  await page.setContent('<table><tr><td>Ada</td><td>Bo</td><td>Cy</td></tr></table>');
  await pb('save the Cells keeping text only as "names"');
  // Each is the Cell itself, so its parts go by name.
  expect(resolve('{{$all(names).text}}')).toEqual(['Ada', 'Bo', 'Cy']);
  await pb('save every Cell as "each", then save 2 Cells as "two"');
  expect(resolve('{{$all(each).text}}')).toEqual(['Ada', 'Bo', 'Cy']);
  expect(resolve('{{$all(two).text}}')).toEqual(['Ada', 'Bo']);
  await pb('ensure {{$all(two)}} contains "Bo"');
});
