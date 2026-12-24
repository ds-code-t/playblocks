// The answers ready on a browser: who is given one, and what none was given means.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inLine, withHands } from '../driver/index.ts';
import { answerDialog, Answers, readyAll, unspoken } from './answers.ts';

const yes = { action: 'accept' } as const;

test('the answers of a line come before those that were ready, each for one Dialog', async () => {
  const on = new Answers();
  const [caller, first, second] = [{ ...yes }, { ...yes }, { ...yes }];
  on.add([caller]);
  on.add([first, second]);
  assert.deepEqual([on.give() === first, on.give() === second, on.ready], [true, true, true]);
  // The caller's has not been given, whoever's were.
  assert.deepEqual([on.given(first), on.given(caller)], [true, false]);
  assert.deepEqual(
    [on.takeBack(second), on.takeBack(caller), on.ready, on.give()],
    [false, true, false, undefined],
  );
  assert.equal(await on.givenIn({ ...yes }, 1), false);
});

test('a line takes back what no Dialog has, and makes its answers ready anew for the next thing', async () => {
  const on = new Answers();
  const its = readyAll(on, [yes, { action: 'dismiss' }]);
  assert.equal(on.give()?.action, 'accept');
  assert.deepEqual([await its.given(0, 1), await its.given(1, 1), on.ready], [true, false, false]);
  its.again();
  assert.equal(on.give()?.action, 'accept');
  assert.deepEqual([its.back(), on.ready], [1, false]);
});

test('of the answers of several lines a Dialog has that of the line whose input opened it', async () => {
  const on = new Answers();
  const page = {};
  const tab = {};
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const opens = (at?: object) => on.give(at)?.text;
  /** A line with its answer ready before it presses. */
  const line = (text: string, does: () => Promise<unknown>) =>
    inLine(async () => {
      on.add([{ action: 'accept', text }], true);
      await does();
    });
  const press = (during: () => unknown = () => {}) => withHands(page, async () => void during());

  // It opens as it is pressed: in its own page, or in a tab that the press opens.
  for (const at of [page, tab]) {
    const got: unknown[] = [];
    await Promise.all(['a', 'b'].map((x) => line(x, () => press(() => got.push(opens(at))))));
    assert.deepEqual(got, ['a', 'b']);
  }
  // It opens later: the one that pressed first has it, though the other was ready last.
  await Promise.all([
    line('first', () => press()),
    line('last', async () => {
      await sleep(5);
      await press();
      assert.deepEqual([opens(page), opens(page)], ['first', 'last']);
    }),
  ]);
  // One that has pressed nothing yet has opened none, but where its phrase is over or gives no input.
  await line('waits', async () => {
    assert.equal(on.next(page), undefined);
    assert.equal(on.ready, true);
    await press();
    assert.equal(opens(page), 'waits');
  });
  await inLine(async () => {
    const its = readyAll(on, [{ action: 'accept', text: 'over' }], true);
    const given = its.given(0, 200);
    assert.equal(opens(page), 'over');
    assert.equal(await given, true);
  });
  // A line that runs another has what that one leaves, though it gave the first input.
  await inLine(async () => {
    on.add([{ action: 'accept', text: 'outer' }]);
    await line('inner', async () => {
      await press();
      assert.deepEqual([opens(page), opens(page)], ['inner', 'outer']);
    });
  });
  // So it is where its answer stands alone, and another line of the outer one pressed.
  await inLine(async () => {
    on.add([{ action: 'accept', text: 'outer' }]);
    await inLine(() => press());
    await inLine(async () => {
      on.add([{ action: 'accept', text: 'alone' }]);
      assert.deepEqual([opens(page), opens(page)], ['alone', 'outer']);
    });
  });
  assert.equal(on.ready, false);
});

test('what no line speaks of is dismissed each time, and gives no other line its answer', async () => {
  const on = new Answers();
  const caller = { ...yes };
  on.add([caller]);
  await unspoken(on, async () => {
    assert.deepEqual([on.give()?.action, on.give()?.action], ['dismiss', 'dismiss']);
  });
  assert.equal(on.give(), caller);
});

test('a prompt accepted keeps its own text where none is typed', async () => {
  const said: unknown[] = [];
  const d = {
    defaultValue: () => 'Bo',
    accept: async (text?: string) => void said.push(text),
    dismiss: async () => void said.push('dismissed'),
  };
  await answerDialog(d, yes);
  await answerDialog(d, { ...yes, text: '' });
  await answerDialog(d, { action: 'dismiss' });
  assert.deepEqual(said, ['Bo', '', 'dismissed']);
});
