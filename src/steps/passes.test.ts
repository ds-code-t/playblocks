// A loop written in a line is a loop as `repeat` in code is: a value kept for a pass is one for each pass, and
// the limits on loops in force there hold for it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cache, data, defineValue, getWorkerScope, runInScope, Scope, undefineValue } from '../data/index.ts';
import type { Driver } from '../driver/index.ts';
import { profile, setRows, setSettings } from '../settings/index.ts';
import { resolve } from '../template/index.ts';
import { repeat } from './index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { Loop } from './passes.ts';
import { inTrigger } from './triggers.ts';

/** A live session on a page of five Buttons. */
const PAGE = {
  v: 1,
  kind: 'browser',
  viewport: { width: 400, height: 300 },
  html: `<body data-pb-box="0,0,400,300">${['One', 'Two', 'Three', 'Four', 'Five']
    .map(
      (x, i) =>
        `<button data-pb-id="b${i}" data-pb-box="10,${10 + 40 * i},80,30" data-pb-hit="5">${x}</button>`,
    )
    .join('')}</body>`,
};
const session = () =>
  driverHost(
    { kind: 'browser', snapshot: async () => PAGE, act: async () => {} } as unknown as Driver,
    process.cwd(),
  );
const inTest = <T>(fn: () => Promise<T>): Promise<T> =>
  runInScope(new Scope('test', 'a test', getWorkerScope()), fn);
/** What was saved under a name, each time. */
const each = (name: string) => resolve(`{{$all(${name})}}`);

test('a value kept for a pass is one for each pass of a loop in a line, whatever the loop goes by', async () => {
  let n = 0;
  defineValue(
    'ticket',
    cache.oncePerPass(() => ++n),
  );
  const lines: [string, number[]][] = [
    ['3 times, save "{{ticket}}" as "a", then save "{{ticket}}" as "b"', [1, 2, 3]],
    ['for every Data Row in {{rows}}, save "{{ticket}}" as "a", then save "{{ticket}}" as "b"', [1, 2]],
    ['for the first 2 Buttons as "it", save "{{ticket}}" as "a", then save "{{ticket}}" as "b"', [1, 2]],
    ['until "{{$loop}}" is "4", save "{{ticket}}" as "a", then save "{{ticket}}" as "b"', [1, 2, 3]],
    // The claim is of the pass it is asked in.
    ['until "{{ticket}}" is "3", save "{{ticket}}" as "a", then save "{{ticket}}" as "b"', [1, 2]],
    // Each time the loop inside runs it is another, of one pass alone too.
    ['2 times, 1 times, save "{{ticket}}" as "a", then save "{{ticket}}" as "b"', [1, 2]],
  ];
  try {
    for (const [line, made] of lines)
      await inTest(async () => {
        n = 0;
        data.set('rows', [{ id: 'A' }, { id: 'B' }]);
        setSettings(data.scope, { checkGap: 1 });
        await runOnDriver(session(), line, { timeout: 300 });
        assert.deepEqual([each('a'), each('b')], [made, made], line);
      });
  } finally {
    undefineValue('ticket');
  }
});

test('past the loop limit a loop fails, in a line as in code, and runs on where the row is off', async () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({ id: i }));
  const loops: [string, () => Promise<unknown>][] = [
    ['repeat 5 times', () => repeat(5, () => void data.set('n', '1'))],
    ...[
      '5 times',
      'for every Data Row in {{rows}}',
      'for the first 5 Buttons',
      'until "{{$loop}}" is "6"',
    ].map((loop): [string, () => Promise<unknown>] => [
      loop,
      () => runOnDriver(session(), `${loop}, save "1" as "n"`, { timeout: 300 }),
    ]),
  ];
  for (const [title, run] of loops)
    await inTest(async () => {
      data.set('rows', rows);
      setSettings(data.scope, { checkGap: 1 });
      setRows(data.scope, { triggers: { 'loop limit': { on: 'loop', passes: 3 } } });
      await assert.rejects(run, (e: Error) => {
        assert.match(e.message, / ran out: 3 passes(?!, out of time)/);
        assert.ok(e.message.includes(title), e.message);
        return true;
      });
      assert.deepEqual(each('n'), ['1', '1', '1'], title);
      profile({ whenever: { 'loop limit': 'off' } });
      await run();
      assert.equal((each('n') as unknown[]).length, 8, title);
    });
});

test('a loop that says itself how long it runs is held to that alone', async () => {
  const run = (line: string) => runOnDriver(session(), line, { timeout: 300 });
  await inTest(async () => {
    setSettings(data.scope, { checkGap: 1 });
    setRows(data.scope, { triggers: { 'loop limit': { on: 'loop', passes: 3 } } });
    await run(`until "a" is "b", or the Step's round is greater than 5 then save "1" as "n"`);
    assert.equal((each('n') as unknown[]).length, 5);
    await run(
      `until "a" is "b", or the Step's duration is greater than 200 milliseconds then save "1" as "m"`,
    );
    assert.ok((each('m') as unknown[]).length > 3);
  });
});

test('a loop runs 1000 passes at most by default; a whenever line on loops ends one past its passes or its time, but for a loop in its own step', async () => {
  await inTest(async () => {
    const stopped: unknown[] = [];
    const over = (loop: Loop, ran: number) => loop.goesOn(ran).then((x) => !x);
    assert.equal(await over(new Loop('a loop'), 999), false);
    await assert.rejects(over(new Loop('a loop'), 1000), /^PbError: a loop ran out: 1000 passes$/m);
    const begin = () => new Loop('a loop', { stopped: async (row) => void stopped.push(row.cleanup) });
    setRows(data.scope, {
      triggers: {
        'whenever a loop runs over 3 passes, log "many"': { on: 'loop', passes: 3, cleanup: 'log "many"' },
      },
    });
    const loop = begin();
    assert.equal(await over(loop, 2), false);
    assert.equal(await over(loop, 3), true);
    assert.deepEqual(stopped.splice(0), ['log "many"']);
    // Its own step may hold a loop, which it does not stop.
    assert.equal(await inTrigger.run(true, () => over(begin(), 3)), false);
    // A live session has no such lines.
    assert.equal(await over(new Loop('a loop'), 3), false);
    setRows(data.scope, {
      triggers: {
        'whenever a loop runs over 20 milliseconds, log "long"': {
          on: 'loop',
          over: 20,
          cleanup: 'log "long"',
        },
      },
    });
    const slow = begin();
    assert.equal(await over(slow, 1), false);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(await over(slow, 1), true);
    assert.deepEqual(stopped, ['log "long"']);
  });
});
