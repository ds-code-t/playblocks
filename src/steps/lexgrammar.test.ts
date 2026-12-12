// The locked grammar's sentence forms in the step parser (batches 17 to 28, G166 to G177).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence, writeSentence } from './grammar.ts';

const round = (s: string, want = s) => assert.equal(writeSentence(parseSentence(s).actions), want);

test('for every|any|no with an as name; repeat for every reads as for (batch 28, judgment call 5)', () => {
  const p = parseSentence('for every Row containing a Link as "order":');
  assert.deepEqual(p.actions[0].each, {
    need: 'every',
    what: 'Row containing a Link',
    context: true,
    as: 'order',
    // A lone colon header keeps its colon (round 2 finding 1).
    colon: true,
  });
  round('for no Row, click it');
  round('repeat for every "Order" Rows: click it', 'for every "Order" Rows: click it');
  round('for any Row, click it');
});

test('repeat by times or by a claim, with or limits; times is a value type (batch 28)', () => {
  round('repeat 3 times, click the "Add" Button');
  round('repeat {{n}} times:');
  assert.deepEqual(
    parseSentence('repeat until the "Done" Text is visible or 3 minutes or 5 times:').actions[0].loop,
    {
      kind: 'until',
      claim: 'the "Done" Text is visible',
      limits: { times: 5, ms: 180000 },
    },
  );
  assert.throws(() => parseSentence('repeat 3 Rows, click it'), /a number of times or a claim/);
  round('click the "Add" Button 3 times');
});

test('wait until a claim; Loading defines its own wait for (batch 28)', () => {
  round('wait until the "Done" Text is visible or 20 seconds');
  round('wait until the "Done" Text is visible');
  assert.equal(parseSentence('wait until the "Upload" step has finished').actions[0].stepState, 'finished');
  assert.equal(parseSentence('wait for the Loading').actions[0].loading, true);
  assert.equal(parseSentence('wait for loading').actions[0].loading, true);
});

test('no and not with actions do nothing, marked for the report (batch 28)', () => {
  assert.equal(parseSentence('click no Button').actions[0].noAction, 'no');
  assert.throws(() => parseSentence('do' + ' not click the "Save" Button'));
});

test('one quantified slot per step (batch 28)', () => {
  assert.throws(() => parseSentence('drag every Card to every Region'), /quantifier in two slots/);
  parseSentence('drag every Card to the "Archive" Region');
});

test('the locked Queries go to the lexicon, written back as typed (G167 to G176)', () => {
  for (const s of [
    'ensure the Row with every Checkbox checked',
    'verify every Row with any Cell checked has 2 Cells',
    'ensure Checkbox #2 is checked',
    'ensure every 2nd Cell is checked',
    'ensure the Row with at least 2 checked Cells',
    'ensure Cells count equals 6',
    'click the 2nd Cell in every Row',
    'click every 2nd Checkbox',
  ]) {
    const a = parseSentence(s).actions[0];
    assert.ok(a.lex, s);
    round(s);
  }
  // A check with its claim popped from the subject's own level (batch 24, judgment call 4).
  const c = parseSentence('ensure the Row with every Cell checked').actions[0].lex!.check!;
  assert.equal(c.claim.kind, 'couple');
  // The older forms still read the older way.
  assert.equal(parseSentence('ensure the "Save" Button is visible').actions[0].lex, undefined);
});

test('an if takes a locked claim; "if {{x}} exists" is a value condition (provisional P10)', () => {
  const a = parseSentence('if every Row with any Cell checked exists, click the "Go" Button').actions[0];
  assert.ok(a.cond?.lex);
  assert.equal(parseSentence('if {{x}} exists, click the "Go" Button').actions[0].truth, 'value');
});

test('type names are case-sensitive (batch 18)', () => {
  assert.throws(() => parseSentence('click the "Save" button'), /lowercase/);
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
