// G219: fused definitions (`"x" is <thing> :>`, `<: "x" is <thing>`) are lazy: the line runs
// nothing; `:>` goes into the next ordinary step's own definitions, `<:` joins its scope for the
// steps after it; each is worked out only when a step uses its name.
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

test('the grammar tags the direction; a value stays as written, a thing is found later', () => {
  const e = stepEngine();
  const next = bindLine('"x" is the Row with a "red" Cell :>', e).actions[0];
  assert.deepEqual(next.define, { name: 'x', dir: 'next', text: 'the Row with a "red" Cell' });
  assert.equal(next.target && 'category' in next.target ? next.target.category : undefined, 'Row');
  assert.equal(next.nameAs, undefined); // nothing is found and named when the line is read
  assert.deepEqual(bindLine('<: "total" is {{price}}', e).actions[0].define, {
    name: 'total',
    dir: 'prev',
    text: '{{price}}',
    value: '{{price}}',
  });
  assert.deepEqual(bindLine('"n" is "5" :>', e).actions[0].define, {
    name: 'n',
    dir: 'next',
    text: '"5"',
    value: '5',
  });
});

test(':> runs nothing and goes to the next step, worked out only when used, seen by nested steps', async () => {
  uses.a = 0;
  assert.equal(await pb('"a" is "7" :>'), undefined);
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
  await pb('"b" is "x" :>');
  await pb('save "{{b}}" as "b1"', async () => {
    resolve('{{b}}');
    resolve('{{b}}');
  });
  assert.equal(uses.b, 3);
  assert.equal(data.get('b1'), 'x');
});

test('several :> lines chain onto the same next step', async () => {
  await pb('"c1" is "one" :>');
  await pb('"c2" is "two" :>');
  let got: unknown[] = [];
  await pb('save "z" as "chain"', async () => {
    got = [resolve('{{c1}}'), resolve('{{c2}}')];
  });
  assert.deepEqual(got, ['one', 'two']);
});

test('<: joins the scope for the steps after it, and never runs by itself', async () => {
  await pb('save "3" as "price"');
  uses.total = 0;
  await pb('<: "total" is {{price}}');
  assert.equal(uses.total, 0);
  await pb('save "{{total}}" as "t"');
  assert.equal(String(data.get('t')), '3');
  assert.equal(uses.total, 1);
});

test('a thing definition finds nothing when the line runs; the next step holds it', async () => {
  await pb('"btn" is the "Save" Button :>');
  let held = false;
  await pb('save "q" as "holder"', async () => {
    for (let s: typeof data.scope | undefined = data.scope; s; s = s.parent)
      if (scopeDefinition(s, 'btn')) held = true;
  });
  assert.ok(held);
  assert.equal(data.get('btn'), undefined);
});
