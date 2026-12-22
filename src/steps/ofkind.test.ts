// What a function is given and gives back, and what a defined value gives, read as the kind each says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { read } from '../backbone/index.ts';
import { defineValue, undefineValue } from '../data/index.ts';
import { resolve, resolveAsync } from '../template/index.ts';
import { stepEngine } from './core.ts';
import { defineFunction } from './index.ts';

const stops = (template: string, why: RegExp) => assert.throws(() => resolve(template), why);

test('a parameter is read as its kind; a value that is none names the parameter and the function', () => {
  defineFunction(
    'pbTimes',
    {
      params: [
        { name: 'size', kind: 'number' },
        { name: 'how', kind: 'up/down' },
        { name: 'by', kind: 'number/~none' },
      ],
    },
    (size: number, how = 'up', by: number | null = 2) => (how === 'up' ? size * (by ?? 1) : size / (by ?? 1)),
  );
  assert.equal(resolve('{{$pbTimes("1,200.5")}}'), 2401);
  assert.equal(resolve('{{$pbTimes("12", "down", "4")}}'), 3);
  // Nothing is given where the kind says so.
  assert.equal(resolve('{{$pbTimes(5, "up", null)}}'), 5);
  stops('{{$pbTimes("many")}}', /the size of \$pbTimes is a number, and this is "many"/);
  stops(
    '{{$pbTimes("1,200")}}',
    /the size of \$pbTimes is a number, and this is "1,200" \(it could be 1200 or 1\.2\)/,
  );
  stops('{{$pbTimes(null)}}', /the size of \$pbTimes is a number, and this is nothing/);
  stops('{{$pbTimes(5, "sideways")}}', /the how of \$pbTimes is "up" or "down", and this is "sideways"/);
});

test('what a function gives is read as its kind, a promise too', async () => {
  defineFunction('pbFee', { gives: 'money' }, () => '$12.50');
  assert.equal(String(resolve('{{$pbFee()}}')), '$12.50');
  defineFunction('pbFree', { gives: 'money' }, () => 'free');
  stops('{{$pbFree()}}', /\$pbFree gives a money, and this is "free"/);
  defineFunction('pbSoon', { gives: 'number' }, async () => '1,200.5');
  assert.equal(await resolveAsync('{{$pbSoon()}}'), 1200.5);
  defineFunction('pbNone', { gives: 'number' }, () => undefined);
  stops('{{$pbNone()}}', /\$pbNone gives a number, and this is nothing/);
  defineFunction('pbMaybe', { gives: 'number/~none' }, () => '');
  assert.equal(resolve('{{$pbMaybe()}}'), '');
  defineFunction('pbWrong', { gives: 'nmber' }, () => 1);
  stops('{{$pbWrong()}}', /\$pbWrong gives/);
});

test('a defined value gives its kind, once it is made', () => {
  let n = 0;
  defineValue('pbTotal', (c: { last?: unknown }) => c.last ?? `1,200.${n++}5`, { gives: 'number' });
  defineValue('pbDay', () => 'someday', { gives: 'date' });
  try {
    assert.equal(resolve('{{pbTotal}}'), 1200.05);
    assert.equal(resolve('{{pbTotal}}'), 1200.05);
    stops('{{pbDay}}', /pbDay gives a date, and this is "someday"/);
  } finally {
    undefineValue('pbTotal');
    undefineValue('pbDay');
  }
});

test('a line knows the kind of a reference that is one definition alone', () => {
  defineFunction('pbSum', { gives: 'number' }, () => 5);
  const said = (line: string) => {
    const r = read(stepEngine(), line);
    return r.ok ? '' : r.message;
  };
  assert.equal(said('ensure {{$pbSum()}} is greater than 3'), '');
  assert.equal(said("click '{{$pbSum()}}'"), 'a thing stands after "click", and {{$pbSum()}} is a value');
  // Where more is made of it, its kind is known only when the step runs.
  assert.equal(said("click '{{$pbSum() > 3}}'"), '');
  defineValue('pbDue', () => '2026-05-01', { gives: 'date' });
  try {
    assert.equal(said("ensure '{{pbDue}}'s year equals 2026"), '');
    assert.match(said("ensure '{{pbDue}}'s label equals 2026"), /\{\{pbDue\}\} has no member label/);
  } finally {
    undefineValue('pbDue');
  }
  assert.equal(said("click '{{pbDue}}'"), '');
});
