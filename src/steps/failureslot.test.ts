// The failure-mode slot: ensure, verify and try are one
// family and differ only in what a failure does. In front of a step they are its "if it fails"
// (stop, soft, ignore); inside a condition they are `if verified` and `if able to`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allActions } from './bind.ts';
import { ACTOR_KEYWORD, failureSlot, parseSentence, readClaim, withFailure } from './grammar.ts';
import { writeReading } from '../backbone/index.ts';
import { stepEngine } from './core.ts';

test('the slot in front of a step: verify is soft, try is ignore; a check keeps its verb', () => {
  assert.deepEqual(failureSlot('verify click the "Save" Button'), {
    rest: 'click the "Save" Button',
    ifItFails: 'soft',
  });
  assert.deepEqual(failureSlot('try click the "Dismiss" Button'), {
    rest: 'click the "Dismiss" Button',
    ifItFails: 'ignore',
  });
  // in front of the actor too
  assert.deepEqual(failureSlot(`try ${ACTOR_KEYWORD} "Alice" clicks the "Save" Button`), {
    rest: `${ACTOR_KEYWORD} "Alice" clicks the "Save" Button`,
    ifItFails: 'ignore',
  });
  // try in front of a claim: a check whose failure is ignored
  assert.deepEqual(failureSlot('try the Toast is hidden'), {
    rest: 'ensure the Toast is hidden',
    ifItFails: 'ignore',
  });
  // ensure and verify in front of a claim are the checks they always were
  assert.equal(failureSlot('verify the Status is "Open"'), undefined);
  assert.equal(failureSlot('ensure the Toast is hidden'), undefined);
  // `try to` is dropped: not a slot
  assert.equal(failureSlot('try' + ' to click the "Dismiss" Button'), undefined);
  assert.equal(failureSlot('click the "Save" Button'), undefined);
});

test('the step reader carries the slot on the plan', () => {
  const soft = parseSentence('verify click the "Save" Button');
  assert.equal(soft.ifItFails, 'soft');
  assert.equal(soft.actions[0].word, 'click');
  assert.equal(soft.sentence, 'verify click the "Save" Button');
  const tried = parseSentence('try the Toast is hidden');
  assert.equal(tried.ifItFails, 'ignore');
  assert.equal(tried.actions[0].word, 'ensure');
  assert.equal(parseSentence('verify the Toast is hidden').ifItFails, undefined);
  // A check is one action whatever its mode word: how its failure counts is that word's meaning.
  const [checked] = parseSentence('verify the Toast is hidden').actions;
  assert.deepEqual([checked.word, checked.ifItFails], ['ensure', 'soft']);
});

test('a step written back from its reading keeps the word typed in front of it', () => {
  for (const s of [
    'verify click the "Save" Button',
    'try click the "Dismiss" Button',
    'try the Toast is hidden',
    'click the "Save" Button',
    'verify the Toast is hidden',
  ]) {
    const plan = parseSentence(s);
    const written = writeReading(stepEngine(), plan.reading);
    assert.equal(written, s, s);
    assert.equal(parseSentence(written).ifItFails, plan.ifItFails, s);
  }
});

test('a claim asked on its own reads as a check with the default mode word', () => {
  assert.equal(readClaim('the "Save" Button is visible').actions[0].word, 'ensure');
  assert.equal(readClaim('verify the "Save" Button is visible').actions[0].ifItFails, 'soft');
  assert.equal(withFailure('ignore', 'ensure the Toast is hidden'), 'try the Toast is hidden');
  assert.equal(withFailure('ignore', 'verify the Toast is hidden'), 'try the Toast is hidden');
  assert.equal(withFailure('soft', 'click the "Save" Button'), 'verify click the "Save" Button');
});

test('a claim asked past an opener is the line as written, and says its own mode word', () => {
  const [line] = readClaim('in the "Order" Form, ensure the "Save" Button is visible').actions;
  assert.deepEqual(
    allActions([line]).map((a) => a.word),
    ['in', 'ensure'],
  );
  assert.equal(readClaim('exactly 2 Buttons are visible').actions[0].word, 'ensure');
  // Refused, a line says what stops it where it stops, not at the opener.
  assert.throws(
    () => readClaim('in the "Order" Form, the "Save" Button is visible'),
    /: "the" cannot stand here/,
  );
  assert.throws(() => readClaim('the "Save" Button is vissible'), /"vissible"/);
  // A line that reads as written is refused for what it says.
  assert.throws(
    () =>
      readClaim('in the 2nd Tab, ensure the 1st Cell text in the "Alice" Browser equals the 1st Cell text'),
    /^PbError: (?!cannot read)/,
  );
});
