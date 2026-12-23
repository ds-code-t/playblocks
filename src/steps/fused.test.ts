// Given lines (`given "x" is <thing>`) are lazy: the line runs nothing and goes into the next
// ordinary step's own definitions; each is worked out only when a step uses its name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { data, onDefinitionUse, scopeDefinition } from '../data/index.ts';
import { resolve } from '../template/index.ts';
import { stepEngine } from './core.ts';
import { bindLine } from './bind.ts';
import { pb } from './index.ts';

const uses: Record<string, number> = {};
onDefinitionUse((e) => {
  uses[e.name] = (uses[e.name] ?? 0) + 1;
});

test('a given line names a thing or a value: a value stays as written, a thing is found later', () => {
  const e = stepEngine();
  const next = bindLine('given "x" is the Row with a "red" Cell', e).actions[0];
  const { of, ...define } = next.define!;
  assert.deepEqual(define, { name: 'x', text: 'the Row with a "red" Cell' });
  assert.equal(of?.kind === 'thing' && of.type, 'Row');
  assert.equal(next.target && 'category' in next.target ? next.target.category : undefined, 'Row');
  assert.equal(next.nameAs, undefined); // nothing is found and named when the line is read
  assert.deepEqual(bindLine('given "total" is {{price}}', e).actions[0].define, {
    name: 'total',
    text: '{{price}}',
    value: '{{price}}',
  });
  assert.deepEqual(bindLine('given "n" is "5"', e).actions[0].define, {
    name: 'n',
    text: '"5"',
    value: '5',
  });
  // The marks of the other form are not words of the grammar.
  assert.throws(() => bindLine('"n" is "5" :>', e));
  assert.throws(() => bindLine('<: "n" is "5"', e));
});

test('a given line runs nothing and goes to the next step, worked out only when used, seen by nested steps', async () => {
  uses.a = 0;
  assert.equal(await pb('given "a" is "7"'), undefined);
  assert.equal(uses.a, 0);
  let nested: unknown;
  await pb('save "1" as "unused"', async () => {
    assert.equal(uses.a, 0); // not used yet: not worked out
    await pb('save "2" as "unused2"', async () => {
      nested = resolve('{{a}}');
    });
  });
  assert.equal(nested, '7');
  assert.equal(uses.a, 1);
  // Gone when its step finished: the step after it does not see it.
  await pb('save "{{a}}" as "after"');
  assert.notEqual(data.get('after'), '7');
});

test('a step reading the name works it out each use (lazy, counted)', async () => {
  uses.b = 0;
  await pb('given "b" is "x"');
  await pb('save "{{b}}" as "b1"', async () => {
    resolve('{{b}}');
    resolve('{{b}}');
  });
  assert.equal(uses.b, 3);
  assert.equal(data.get('b1'), 'x');
});

test('given lines stack and fuse to each other and to the same next step', async () => {
  await pb('given "c1" is "one"');
  await pb('given "c2" is "two"');
  let got: unknown[] = [];
  await pb('save "z" as "chain"', async () => {
    got = [resolve('{{c1}}'), resolve('{{c2}}')];
  });
  assert.deepEqual(got, ['one', 'two']);
});

test('a thing definition finds nothing when the line runs; the next step holds it', async () => {
  await pb('given "btn" is the "Save" Button');
  let held = false;
  await pb('save "q" as "holder"', async () => {
    for (let s: typeof data.scope | undefined = data.scope; s; s = s.parent)
      if (scopeDefinition(s, 'btn')) held = true;
  });
  assert.ok(held);
  assert.equal(data.get('btn'), undefined);
});

test('a given value read through a type is what the type gives', async () => {
  await pb('save "rgb(255, 0, 0)" as "painted"');
  await pb('given "five" is "5" number');
  await pb('given "red" is "{{painted}}" hex');
  let got: unknown[] = [];
  await pb('save "z" as "chain"', async () => {
    got = [resolve('{{five}}'), resolve('{{red}}')];
  });
  assert.equal(got[0], 5);
  assert.equal(`${got[1]}`, '#ff0000');
  assert.equal(resolve('{{red.original}}', { values: { red: got[1] } }), 'rgb(255, 0, 0)');
});
