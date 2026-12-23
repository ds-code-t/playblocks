// The locked grammar's sentence forms in the step parser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeReading } from '../backbone/index.ts';
import { valueTypeDef } from '../lexicon/index.ts';
import { stepDefinitions, stepEngine } from './core.ts';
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
  assert.throws(() => parseSentence('drag 2 Cards to every Region'), /quantifier in two slots/);
  assert.throws(() => parseSentence('drag 2 Cards to 2 Regions'), /quantifier in two slots/);
  parseSentence('drag every Card to the "Archive" Region');
  parseSentence('drag 2 Cards to 1 Region');
});

test('hints: it under a subjectless header', async () => {
  const { hintsFor } = await import('./hints.ts');
  const h = hintsFor(['click the "Go" Button', 'repeat 3 times:', 'click it']);
  const ids = h.map((x) => `${x.id}@${x.step}`);
  assert.ok(ids.includes('it-reach@2'), ids.join());
  assert.ok(!hintsFor(['for every Row:', 'click it']).some((x) => x.id === 'it-reach'));
});

test('a value read through a type: the plan keeps the value and its types, in any slot of any phrase', () => {
  const plan = (line: string) => parseSentence(line).actions[0];
  const a = plan('save "secret" mask as "token"');
  assert.deepEqual(a.readAs, [{ written: 'secret', types: ['mask'] }]);
  assert.equal(a.value, 'secret');
  assert.equal(a.saveAs, 'token');
  assert.deepEqual(plan('save "x" raw as "k"').readAs, [{ written: 'x', types: ['raw'] }]);
  for (const line of [
    'enter "{{d}}" date text into the "Due" Textbox',
    'set the "Due" Textbox to "{{d}}" date text',
    'log "{{d}}" date text',
    'answer "{{d}}" date text to the Dialog',
    'run "Pay" passing "{{d}}" date text',
    'ensure the "Due" Textbox is not "{{d}}" date text',
  ])
    assert.deepEqual(plan(line).readAs, [{ written: '{{d}}', types: ['date', 'text'] }], line);
  assert.equal(plan('enter "x" into the "Due" Textbox').readAs, undefined);
  round('save "secret" mask as "token"');
  round('save "{{tok}}" key as "k"');
  // `as` only names: a type word never stands after it.
  assert.throws(() => parseSentence('save "secret" as mask' + ' "token"'));
  assert.throws(() => parseSentence('save "x" as "k" as' + ' raw'));
});

test('it and them pass over a value whose type the grammar tags metadata: a key', async () => {
  const { setIt, currentIt } = await import('./itvalue.ts');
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

test('what the writer writes reads back: members, and what is said of several and of their count', () => {
  round(`ensure the "Email" Textbox's label is "Email address"`);
  round(`ensure the Buttons' labels are "Save"`);
  round('ensure the Buttons are visible then ensure their count is 4');
  round('ensure the Buttons are visible then ensure their labels are "Save"');
  round('click the Row then ensure its "id" attribute is "r1"');
  round('click the Textbox whose label is "Name" and whose error is empty');
  round(`ensure "{{due}}" date's month is 12`);
  round(`clear the Browser's cookies then clear the Browser's "cart" local-storage`);
});

test('a type nobody defined may begin with the name of a member', () => {
  for (const type of ['Red Button', 'Zip Field', 'City Card'])
    assert.deepEqual(parseSentence(`click the ${type}`).actions[0].target, {
      ...parseSentence('click the Order Card').actions[0].target,
      category: type,
    });
});

test('a status with no Request named is what a Request is answered with', () => {
  const [a] = parseSentence('answer "/api/pay" with a "503" status').actions;
  assert.deepEqual([a.net, a.value, a.status], ['answer', '/api/pay', 503]);
});

test('every value type a step may name is a definition of the lexicon, never a word alone', () => {
  const words = stepDefinitions().words.filter((w) => w.kind === 'valuetype');
  assert.ok(words.length > 40, `${words.length} value types`);
  assert.deepEqual(
    words.filter((w) => !valueTypeDef(w.key)).map((w) => w.key),
    [],
  );
});
