// The answers ready on a browser: who is given one, and what none was given means.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerDialog, Answers, readyAll, unspoken } from './answers.ts';

const yes = { action: 'accept' } as const;

test('the answers of a line come before those that were ready, each for one Dialog', async () => {
  const on = new Answers();
  const [caller, first, second] = [{ ...yes }, { ...yes }, { ...yes }];
  on.add(caller);
  on.add(first, second);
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

test('what no line speaks of is dismissed each time, and gives no other line its answer', async () => {
  const on = new Answers();
  const caller = { ...yes };
  on.add(caller);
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
