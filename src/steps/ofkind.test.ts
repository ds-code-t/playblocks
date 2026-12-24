// What a function is given and gives back, and what a defined value gives, read as the kind each says.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { read } from '../backbone/index.ts';
import { data, defineValue, NamedElement, undefineValue, withScope } from '../data/index.ts';
import { putDefinitions } from '../registry/index.ts';
import { resolve, resolveAsync } from '../template/index.ts';
import { stepEngine } from './core.ts';
import type { FunctionSays } from './functions.ts';
import { holdsKind } from './ofkind.ts';
import './index.ts';

const stops = (template: string, why: RegExp) => assert.throws(() => resolve(template), why);

/** Put these template functions in force, each with what it says and the code it runs. */
function functions(
  t: TestContext,
  of: Record<string, FunctionSays & { run: (given: any) => unknown }>,
): void {
  putDefinitions(
    Object.entries(of).map(([key, parts]) => {
      const said = { ...parts } as Record<string, unknown>;
      const own = {
        kind: 'template function',
        key,
        parts: said,
        parked: [],
        outside: [],
        file: key,
        path: key,
      };
      return { kind: 'template function', key, profile: 'default', parts: said, own };
    }),
  );
  t.after(() => putDefinitions([]));
}

test('an input is read as its kind; a value that is none names the input and the function', (t) => {
  functions(t, {
    pbTimes: {
      inputs: {
        size: { kind: 'number' },
        how: { kind: 'up/down', default: 'up' },
        by: { kind: 'number/~none', default: 2 },
      },
      run: ({ size, how, by }) => (how === 'up' ? size * (by || 1) : size / (by || 1)),
    },
    pbAll: { inputs: { of: { kind: 'data' } }, run: ({ of }) => (of as unknown[]).join('+') },
    pbNote: { inputs: { note: { kind: 'text', default: null } }, run: ({ note }) => `${note}` },
    pbRow: { inputs: { row: { kind: 'Row' } }, run: () => 'a row' },
  });
  assert.equal(resolve('{{$pbTimes("1,200.5")}}'), 2401);
  // With null for its default one may be left out; a text is no thing.
  assert.deepEqual([resolve('{{$pbNote()}}'), resolve('{{$pbNote("x")}}')], ['null', 'x']);
  stops('{{$pbRow("Ada")}}', /the row of \$pbRow is a Row, and this is the text "Ada"/);
  assert.equal(resolve('{{$pbTimes("12", "down", "4")}}'), 3);
  // Nothing is given where the kind says so.
  assert.equal(resolve('{{$pbTimes(5, "up", "")}}'), 5);
  // Any value is taken as what it stands for.
  assert.equal(resolve('{{$pbAll(["a", 2])}}'), 'a+2');
  stops('{{$pbTimes("many")}}', /the size of \$pbTimes is a number, and this is "many"/);
  stops(
    '{{$pbTimes("1,200")}}',
    /the size of \$pbTimes is a number, and this is "1,200" \(it could be 1200 or 1\.2\)/,
  );
  stops('{{$pbTimes()}}', /the size of \$pbTimes is a number, and this is nothing/);
  stops('{{$pbTimes(5, "sideways")}}', /the how of \$pbTimes is "up" or "down", and this is "sideways"/);
  stops('{{$pbTimes(5, "up", 1, 9)}}', /\$pbTimes takes 3 \(size, how, by\), and this call gives 4/);
});

test('an input whose kind is a tag takes what carries it, and hands it on', (t) => {
  functions(t, {
    pbMore: { inputs: { of: { kind: '@orderable' } }, run: ({ of }) => `${typeof of} ${of}` },
    pbDay: { inputs: { of: { kind: '@dated' } }, run: ({ of }) => of.day },
    pbSize: { inputs: { of: { kind: '@sized' } }, gives: '@orderable', run: ({ of }) => of.length },
  });
  assert.equal(resolve('{{$pbMore("042")}}'), 'string 042');
  assert.equal(resolve('{{$pbMore(42)}}'), 'number 42');
  assert.equal(resolve('{{$pbMore("$5")}}'), 'object $5');
  assert.equal(resolve('{{$pbDay("2026-12-24")}}'), 24);
  assert.equal(resolve('{{$pbSize("Ada")}}'), 3);
  assert.equal(resolve('{{$pbSize([1, 2])}}'), 2);
  stops('{{$pbMore("many")}}', /the of of \$pbMore is what carries @orderable \(.*\), and this is "many"/);
  stops('{{$pbSize(5)}}', /the of of \$pbSize is what carries @sized \(.*\), and this is the number 5/);
  // The code of a custom step asks the same.
  assert.deepEqual(
    [holdsKind('42', '@orderable'), holdsKind('Ada', '@orderable'), holdsKind(5, '@sized')],
    [true, false, false],
  );
});

test('an input that is a type is given the thing, and one that is a value what the thing holds', async (t) => {
  functions(t, {
    pbLabel: { inputs: { row: { kind: 'Row' } }, run: ({ row }) => row.label },
    pbWords: { inputs: { said: { kind: 'text' } }, run: ({ said }) => `${typeof said} ${said}` },
    pbAny: { inputs: { of: { kind: 'data' } }, run: ({ of }) => `${typeof of} ${of}` },
  });
  const row = (type: string) =>
    new NamedElement({
      type,
      description: `the 1st ${type}`,
      value: 'Ada $40',
      parts: { label: () => 'Order of Ada' },
      is: (x) => x === type,
    });
  await withScope('test', 'a thing', () => {
    data.set('row', row('Row'));
    data.set('button', row('Button'));
    assert.equal(resolve('{{$pbLabel(row)}}'), 'Order of Ada');
    assert.equal(resolve('{{$pbWords(row)}}'), 'string Ada $40');
    assert.equal(resolve('{{$pbAny(row)}}'), 'string Ada $40');
    stops('{{$pbLabel(button)}}', /the row of \$pbLabel is a Row, and this is the 1st Button/);
  });
});

test('what a function gives is read as its kind, a promise too', async (t) => {
  functions(t, {
    pbFee: { gives: 'money', run: () => '$12.50' },
    pbFree: { gives: 'money', run: () => 'free' },
    pbSoon: { gives: 'number', run: async () => '1,200.5' },
    pbNone: { gives: 'number', run: () => undefined },
    pbMaybe: { gives: 'number/~none', run: () => '' },
    pbWrong: { gives: 'nmber', run: () => 1 },
  });
  assert.equal(String(resolve('{{$pbFee()}}')), '$12.50');
  stops('{{$pbFree()}}', /\$pbFree gives a money, and this is "free"/);
  assert.equal(await resolveAsync('{{$pbSoon()}}'), 1200.5);
  stops('{{$pbNone()}}', /\$pbNone gives a number, and this is nothing/);
  assert.equal(resolve('{{$pbMaybe()}}'), '');
  stops('{{$pbWrong()}}', /\$pbWrong gives/);
});

test("a function over one of PlayBlocks' own takes its place, and gives it back when it goes", (t) => {
  const before = resolve('{{$uppercase("a")}}');
  assert.equal(resolve('{{$firstNonBlank("", "b")}}'), 'b');
  const inputs = { a: { kind: 'data' }, b: { kind: 'data' } };
  functions(t, { firstNonBlank: { inputs, run: () => 'mine' } });
  assert.equal(resolve('{{$firstNonBlank("", "b")}}'), 'mine');
  putDefinitions([]);
  assert.equal(resolve('{{$firstNonBlank("", "b")}}'), 'b');
  assert.equal(resolve('{{$uppercase("a")}}'), before);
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

test('a line knows the kind of a reference that is one definition alone', (t) => {
  functions(t, { pbSum: { gives: 'number', run: () => 5 } });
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
