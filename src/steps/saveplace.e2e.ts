// Where a save goes, in a real run: one test for each place a line can name and each kind of block a plain
// save stands in, what `set`, `insert` and `forget` change, a step kept for the run, and what the record
// says of each save.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { data, flow, log, onFailure, pb, repeat, resolve, step, table, test, walk } from 'playblocks';

const PAGE = '<ul><li>Ada</li><li>Bo</li></ul><p>10%</p>';
const is = (name, value) => expect(resolve('{{' + name + '}}'), name).toEqual(value);

test('a plain save goes past every block with no name', async ({ page }) => {
  await page.setContent(PAGE);
  await step('a group', async () => pb('save "in a group" as "a"'));
  is('a', 'in a group');
  await log('a log block', async () => pb('save "in a log block" as "b"'));
  is('b', 'in a log block');
  await pb('if the "10%" Text is visible:', async () => {
    await pb('save the "10%" Text as "discount"');
  });
  is('discount', '10%');
  await pb('if the "20%" Text is visible:', async () => {});
  await pb('else:', async () => pb('save "in an else" as "c"'));
  is('c', 'in an else');
  await pb('for every List Item as "who":', async () => pb('save "{{who}}" as "seen"'));
  is('seen', 'Bo');
  is('$all(seen)', ['Ada', 'Bo']);
  is('who', null);
  await pb('for every List Item as "who", save "{{who}}" as "line"');
  is('$all(line)', ['Ada', 'Bo']);
  await repeat(2, async () => pb('save "pass {{pass}}" as "d"'));
  is('d', 'pass 2');
  is('d[0]', 'pass 1');
  is('pass', null);
  await pb('whenever a step ends, save "seen" as "watched"', async () => pb('log "x"'));
  is('watched', 'seen');
  await pb('verify:', async () => pb('save "in a verify" as "e"'));
  is('e', 'in a verify');
  await pb('save "nested" as "f"', async () => pb('save "{{f}} under a line" as "f"'));
  is('f', 'nested under a line');
});

test('a group and a flow with a name keep what is saved in them under it', async () => {
  await step('Place the order', async () => {
    await step('a group in it', async () => pb('save "O-1" as "id"'));
    await pb('ensure "{{id}}" is "O-1"');
  }, { name: 'order' });
  is('id', null);
  is('order.id', 'O-1');
  is('order.$status', 'passed');
  await log('Pay', async () => pb('save "P-1" as "id"'), { name: 'pay' });
  is('pay.id', 'P-1');
  is('pay', true);
  await pb('try as "found":', async () => pb('save "F-1" as "id"'));
  is('found', true);
  is('id', 'F-1');
  flow('Ship', async () => pb('save "S-1" as "id"'));
  await pb('run "Ship" as "sent"');
  is('sent.id', 'S-1');
  is('id', 'F-1');
  await pb('run "Ship"');
  is('id', 'S-1');
  is('Ship.id', null);
  await pb('run "Ship" as "sent"');
  is('sent.$runs', 2);
  await pb('save "L-1" as "line"', { name: 'saver' }, async () => pb('save "under it" as "below"'));
  is('line', 'L-1');
  is('saver.line', 'L-1');
  is('saver.below', 'under it');
  is('below', null);
});

test('the places a line can name', async () => {
  await step('a group', async () => {
    await pb('save "s" to the step as "own", then ensure "{{own}}" is "s"', async () => {
      await pb('ensure "{{own}}" is "s"');
    });
    is('own', null);
    await pb('save "p" to the parent as "around"');
    await pb('ensure "{{around}}" is "p"');
  });
  is('around', null);
  // The group around a line in a loop is the pass.
  const before = [];
  for (const line of ['2 times:', 'for every Data Row in {{rows}}:'])
    await pb(line, { with: { rows: [{ x: 1 }, { x: 2 }] } }, async () => {
      before.push(resolve('{{mine}}'));
      await pb('save "{{$loop}}" to the parent as "mine"');
    });
  await repeat({ forEveryRow: table([['x', 'y'], ['1', 'a'], ['2']]) }, async () => {
    before.push(resolve('{{mine}}'), resolve('{{y}}'));
    await pb('save "{{x}}" to the parent as "mine"');
  });
  expect(before).toEqual([null, null, null, null, null, 'a', null, null]);
  await step('Named', async () => {
    await pb('save "t" to the test as "ours"');
    await pb('save "r" to the run as "all"');
    await pb('save "u" as "kept.x"');
  }, { name: 'named' });
  is('ours', 't');
  is('all', 'r');
  is('named.kept.x', 'u');
  await pb('save "again" as "named.ours"');
  is('named.ours', 'again');
  is('ours', 't');
  await pb('save "more" as "named.ours"');
  is('named.ours[0]', 'again');
});

test('set, insert and forget work where a read finds the value', async () => {
  await pb('save "1" as "count"');
  // Its own name: tests of a run may run at once, and share what is kept for the run.
  await pb('save "r" to the run as "shared"');
  data.set('order', { status: 'new', lines: [] });
  await step('Named', async () => {
    await pb('save "5" as "total"');
    await pb('set "count" to "9"');
    await pb('set "order.status" to "paid"');
    await pb('insert "a" into "order.lines"');
    await pb('set "shared" to "changed"');
    await pb('set "made" to "here"');
  }, { name: 'named' });
  is('$all(count)', ['9']);
  is('order', { status: 'paid', lines: ['a'] });
  is('run:shared', 'changed');
  is('named.made', 'here');
  await pb('set "named.total" to "6"');
  is('$all(named.total)', ['6']);
  await step('a group', async () => pb('forget "count" and "named.total"'));
  is('count', null);
  is('named.total', null);
  is('named.made', 'here');
});

test('what a line with a name saves is under its name from the moment it is saved', async () => {
  await pb('save "5" as "total"', { name: 'order' }, async () => {
    is('order.total', '5');
    await pb('set "order.total" to "9"');
    is('order.total', '9');
  });
  is('order.total', '9');
  is('$all(order.total)', ['9']);
  is('total', '5');
  await pb('save "5" as "count"', { name: 'again' }, async () => pb('save "9" as "count"'));
  is('$all(again.count)', ['5', '9']);
  is('count', '5');
  // By its ID, and for a block with one.
  await pb('save "a" as "x"', { id: 'sabcde' }, async () => pb('ensure "{{#sabcde.x}}" is "a"'));
  await step('a block', async () => {
    await pb('save "1" as "n"');
    is('#sbcdef.n', '1');
    await pb('save "2" as "#sbcdef.n"');
  }, { id: 'sbcdef' });
  is('#sbcdef.n', '2');
  // What it lets go itself, or puts something else in the place of, is not what it left.
  await pb('save "5" as "gone", then forget "gone"', { name: 'let' });
  is('let.gone', null);
  await pb('save "5" as "put", then set "put" to "6"', { name: 'let' });
  is('$all(let.put)', ['6']);
  // Let go by a later line, it is still what that step saved.
  await pb('save "K" as "kept"', { name: 'let' });
  await pb('forget "kept"');
  is('kept', null);
  is('let.kept', 'K');
});

test('a step kept for the run is told of as any other where it fails, and runs again', async () => {
  for (const n of [1, 2]) {
    await expect(pb('ensure "1" is "2"', { name: 'once', reuse: 'run' })).rejects.toThrow(/expected "1" to be "2"/);
    is('once.$status', 'failed');
    is('once.$passed', false);
    is('once.$runs', n);
    expect(resolve('{{once.$error.message}}')).toMatch(/expected "1" to be "2"/);
  }
});

test('one name is one thing', async () => {
  await pb('save "T-1" as "ticket"');
  await expect(pb('log "x"', { name: 'ticket' })).rejects.toThrow(/"ticket" is a value saved in .*, so no step is given that name/);
  await pb('log "x"', { name: 'logged' });
  expect(await pb('try log "x"', { name: 'ticket' })).toBe(false);
  is('ticket', 'T-1');
  await expect(pb('save "T-2" as "logged"')).rejects.toThrow(/"logged" is the name of a step \\(log "x"\\)/);
});
`;

/** The same in two files, so two workers run it: the first keeps what the step left, the other has it back. */
const KEPT = (n: number) => `import { expect } from '@playwright/test';
import { defineValue, maskText, pb, resolve, test } from 'playblocks';

// A secret no line writes: a line that keeps a written one makes it a secret by itself.
defineValue('odd', () => ['K', '1'].join('-'));

test('kept for the run ${n}', async () => {
  await pb('save "{{odd}}" kept secret as "key", then save "K-2" as "key", then save "x" as "left", then forget "left"', { name: 'logIn', reuse: 'run' });
  expect(resolve('{{key}}')).toBe('K-2');
  expect(resolve('{{$all(logIn.key)}}')).toEqual(['K-1', 'K-2']);
  expect(resolve('{{logIn.$status}}')).toBe('passed');
  // What it let go is not had back either.
  expect(resolve('{{left}}')).toBe(null);
  // Known for a secret here too, and not only in what the run records.
  expect(maskText('it is ' + resolve('{{key[0]}}'))).toMatch(/^it is \\*+$/);
  await pb('log "it is {{key[0]}}"');
  await new Promise((r) => setTimeout(r, 1500));
});
`;

interface Told {
  test: { title: string };
  events: Record<string, unknown>[];
}

test('where a save goes, and what the record says of it', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 3 });\n",
    'places.spec.ts': SPEC,
    'kept1.spec.ts': KEPT(1),
    'kept2.spec.ts': KEPT(2),
  });
  const s = await runTests(dir, {}).catch((e) => {
    console.log((e as Error).message);
    throw e;
  });
  assert.equal(s.failed, 0);
  const results = join(dir, 'playblocks-results');
  const launch = join(results, readdirSync(results).find((d) => !d.startsWith('.'))!);
  const records = readdirSync(launch, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => JSON.parse(readFileSync(join(launch, d.name, 'record.json'), 'utf8')) as Told);
  const recordOf = (title: string): Told => records.find((r) => r.test.title.startsWith(title))!;
  const saves = (title: string) =>
    recordOf(title)
      .events.filter((e) => e.type === 'save')
      .map((e) => `${e.key} to ${e.to}: ${e.value}`);
  // A save says the address its value is read by, and the kind of map it is in.
  const named = saves('a group and a flow');
  for (const line of [
    'order.id to test: O-1',
    'pay.id to test: P-1',
    'sent.id to test: S-1',
    'line to test: L-1',
  ])
    assert.ok(named.includes(line), `${line} in ${named.join(', ')}`);
  const places = saves('the places a line');
  for (const line of [
    'own to step: s',
    'around to step: p',
    'ours to test: t',
    'all to run: r',
    'named.ours to test: again',
  ])
    assert.ok(places.includes(line), `${line} in ${places.join(', ')}`);
  // A secret a step kept for the run is one in the test that has it back.
  for (const n of [1, 2]) {
    const told = JSON.stringify(recordOf(`kept for the run ${n}`));
    assert.match(told, /it is \*+/);
    assert.doesNotMatch(told, /K-1/);
  }
});
