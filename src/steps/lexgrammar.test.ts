// The locked grammar's sentence forms in the step parser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeReading } from '../backbone/index.ts';
import { stepEngine } from './core.ts';
import { parseSentence } from './grammar.ts';

/** A line's plan written back from its reading by the templates alone, in the grammar's wording. */
const round = (s: string, want = s) =>
  assert.equal(writeReading(stepEngine(), parseSentence(s).reading), want);

test('no and not with actions do nothing, marked for the report', () => {
  assert.equal(parseSentence('click no Button').actions[0].noAction, 'no');
  assert.throws(() => parseSentence('do' + ' not click the "Save" Button'));
});

test('one quantified slot per step', () => {
  assert.throws(() => parseSentence('drag every Card to every Region'), /quantifier in two slots/);
  parseSentence('drag every Card to the "Archive" Region');
});

test('hints: spelling, and it under a subjectless header', async () => {
  const { hintsFor } = await import('./hints.ts');
  const h = hintsFor(['click the "Go" Button', 'click the "Go" Chekbox', 'repeat 3 times:', 'click it']);
  const ids = h.map((x) => `${x.id}@${x.step}`);
  assert.ok(
    h.some((x) => x.id === 'spelling' && /Checkbox/.test(x.message)),
    ids.join(),
  );
  assert.ok(ids.includes('it-reach@3'), ids.join());
  assert.ok(!hintsFor(['for every Row:', 'click it']).some((x) => x.id === 'it-reach'));
});

test('save "x" mask as "k": the type word right after the value', () => {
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

test('it and them pass over a value whose type the grammar tags metadata: a key', async () => {
  const { setIt, currentIt } = await import('./outcome.ts');
  const { convertDataType } = await import('../template/index.ts');
  setIt('plain');
  setIt(convertDataType('order', 'key'));
  assert.equal(currentIt(), 'plain');
});

test('what the writer writes reads back: keys for each system and a resolved check', () => {
  round("press 'Mac: Meta+A; Windows, Linux: Control+A'");
  round('ensure "Hi {{name}}" is resolved');
  round('ensure "Hi {{name}}" is not resolved');
});

test('what the writer writes reads back: a picture with room around it, a save kept per writer', () => {
  round('take a screenshot of the "Total" Section reaching 20 pixels around it');
  round('save "{{x}}" kept per writer as "seen"');
});

test('what the writer writes reads back: the desktop as the context', () => {
  round('in the Root Context, click the "Start" Button');
});
