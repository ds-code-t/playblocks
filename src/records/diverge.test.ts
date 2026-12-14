import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diverge, durationApart, scriptVersion } from './diverge.ts';

const step = (key: string, title: string, ok = true, ms = 10, err?: string) => ({
  key,
  title,
  ok,
  ms,
  ...(err ? { err } : {}),
});

test('a script version follows the ordered keys, and an insert does not move the later steps', () => {
  const a = [step('shop.spec.ts:4:aaa', 'open'), step('shop.spec.ts:8:ccc', 'pay', false, 20, 'declined')];
  const b = [
    step('shop.spec.ts:4:aaa', 'open'),
    step('shop.spec.ts:6:bbb', 'fill'),
    step('shop.spec.ts:8:ccc', 'pay'),
  ];
  assert.notEqual(scriptVersion(a), scriptVersion(b));
  const d = diverge(a, b);
  assert.equal(d.otherDefinition, true);
  assert.deepEqual(d.added, []);
  assert.deepEqual(d.removed, ['fill']);
  assert.equal(d.diverge?.step, 2);
  assert.equal(d.diverge?.why, 'status');
  assert.equal(d.diverge?.title, 'pay');
});

test('the same steps in another order still match, and a sentence edit is a change', () => {
  const a = [step('a.ts:1:one', 'one'), step('a.ts:2:two', 'two')];
  const b = [step('a.ts:2:two', 'two'), step('a.ts:1:one', 'one')];
  assert.equal(diverge(a, b).diverge, undefined);
  const edited = [step('a.ts:1:one', 'one'), step('a.ts:2:TWO', 'two')];
  const d = diverge(a, edited);
  assert.deepEqual(d.changed, ['two']);
  assert.equal(d.diverge, undefined);
});

test('identical steps do not diverge, a deletion does not shift the rest, and every different key is named', () => {
  const same = [step('a.ts:1:h', 'hold'), step('a.ts:2:n', 'next')];
  const ident = diverge(same, [...same]);
  assert.equal(ident.otherDefinition, false);
  assert.equal(ident.diverge, undefined);
  const deleted = diverge(same, [step('a.ts:2:n', 'next')]);
  assert.deepEqual(deleted.added, ['hold']);
  assert.equal(deleted.diverge, undefined);
  const foreign = diverge([step('a.ts:1:h', 'hold')], [step('b.ts:9:z', 'other')]);
  assert.deepEqual(foreign.added, ['hold']);
  assert.deepEqual(foreign.removed, ['other']);
  assert.equal(foreign.diverge, undefined);
});

test('a definition hash both sides recorded marks another script; a missing hash does not', () => {
  const full = (def: string) => [{ key: 'a.ts:1:h', title: 'hold', ok: true, ms: 10, hash: 'h', def }];
  const d = diverge(full('d1'), full('d2'));
  assert.equal(d.otherDefinition, true);
  assert.equal(d.changed.length, 0);
  const bare = [{ key: 'a.ts:1:h', title: 'hold', ok: true, ms: 10 }];
  assert.equal(diverge(full('d1'), bare).otherDefinition, false);
});

test('a duration counts only past the margin and half the shorter step', () => {
  assert.equal(durationApart(10, 20), false);
  assert.equal(durationApart(100, 400), true);
  const a = [step('a.ts:1:h', 'hold', true, 100)];
  const b = [step('a.ts:1:h', 'hold', true, 400)];
  assert.equal(diverge(a, b).diverge?.why, 'duration');
  assert.equal(diverge(a, [step('a.ts:1:h', 'hold', true, 120)]).diverge, undefined);
});
