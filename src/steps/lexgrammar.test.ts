// The locked grammar's sentence forms in the step parser (batches 17 to 28, G166 to G177).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';
import { writeLine } from './write.ts';

const round = (s: string, want = s) => assert.equal(writeLine(parseSentence(s).actions), want);

test('no and not with actions do nothing, marked for the report (batch 28)', () => {
  assert.equal(parseSentence('click no Button').actions[0].noAction, 'no');
  assert.throws(() => parseSentence('do' + ' not click the "Save" Button'));
});

test('one quantified slot per step (batch 28)', () => {
  assert.throws(() => parseSentence('drag every Card to every Region'), /quantifier in two slots/);
  parseSentence('drag every Card to the "Archive" Region');
});

test('hints: older forms, spelling, and it under a subjectless header (batch 20, 26)', async () => {
  const { hintsFor } = await import('./hints.ts');
  const h = hintsFor([
    'repeat for every "Order" Rows: click it',
    'click the "Go" Chekbox',
    'repeat 3 times:',
    'click it',
  ]);
  const ids = h.map((x) => `${x.id}@${x.step}`);
  assert.ok(ids.includes('locked-form@0'), ids.join());
  assert.ok(h.find((x) => x.id === 'locked-form')?.fix?.sentence.startsWith('for every'));
  assert.ok(
    h.some((x) => x.id === 'spelling' && /Checkbox/.test(x.message)),
    ids.join(),
  );
  assert.ok(ids.includes('it-reach@3'), ids.join());
  assert.ok(!hintsFor(['for every Row:', 'click it']).some((x) => x.id === 'it-reach'));
});

test('save "x" mask as "k": the type word right after the value (held 2026-12-12 02:38)', () => {
  const a = parseSentence('save "secret" mask as "token"').actions[0];
  assert.equal(a.saveType, 'mask');
  assert.equal(a.saveAs, 'token');
  assert.equal(parseSentence('save "x" raw as "k"').actions[0].saveType, 'raw');
  round('save "secret" mask as "token"');
  round('save "{{tok}}" key as "k"');
  // as only names: the older forms are dropped.
  assert.throws(() => parseSentence('save "secret" as mask' + ' "token"'));
  assert.throws(() => parseSentence('save "x" as "k" as' + ' raw'));
});

test('it skips keys (batch 21)', async () => {
  const { setIt, currentIt } = await import('./outcome.ts');
  const { convertDataType } = await import('../template/index.ts');
  setIt('plain');
  setIt(convertDataType('order', 'key'));
  assert.equal(currentIt(), 'plain');
});
