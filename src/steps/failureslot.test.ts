// The failure-mode slot (held by Dan on 2026-12-11 09:44, not locked): ensure, verify and try are one
// family and differ only in what a failure does. In front of a step they are its "if it fails"
// (stop, soft, ignore); inside a condition they are `if verified` and `if able to`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTOR_KEYWORD, failureSlot, parseSentence, withFailureSlot, writeSentence } from './grammar.ts';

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
  assert.equal(failureSlot(`try ${ACTOR_KEYWORD} Alice clicks the "Save" Button`)?.ifItFails, 'ignore');
  // try in front of a claim: a check whose failure is ignored
  assert.deepEqual(failureSlot('try the Toast is hidden'), {
    rest: 'ensure the Toast is hidden',
    ifItFails: 'ignore',
  });
  // ensure and verify in front of a claim are the checks they always were
  assert.equal(failureSlot('verify the Status is "Open"'), undefined);
  assert.equal(failureSlot('ensure the Toast is hidden'), undefined);
  // `try to` is dropped (2026-12-12): not a slot
  assert.equal(failureSlot('try' + ' to click the "Dismiss" Button'), undefined);
  assert.equal(failureSlot('click the "Save" Button'), undefined);
});

test('the step reader carries the slot on the plan', () => {
  const soft = parseSentence('verify click the "Save" Button');
  assert.equal(soft.ifItFails, 'soft');
  assert.equal(soft.actions[0].verb, 'click');
  assert.equal(soft.sentence, 'verify click the "Save" Button');
  const tried = parseSentence('try the Toast is hidden');
  assert.equal(tried.ifItFails, 'ignore');
  assert.equal(tried.actions[0].check, 'ensure');
  assert.equal(parseSentence('verify the Toast is hidden').ifItFails, undefined);
  assert.equal(parseSentence('verify the Toast is hidden').actions[0].check, 'verify');
});

test('the slot inside a condition: if able to (try) and if verified (verify), after else if too', () => {
  const able = parseSentence('if able to click the "Close" Button then click the "OK" Button').actions[0];
  assert.equal(able.verb, 'if');
  assert.equal(able.able, true);
  assert.equal(able.works?.verb, 'click', 'the step is attempted; whether it worked is the condition');
  const verified = parseSentence('if verified the Dialog is visible then click the "OK" Button').actions[0];
  assert.equal(verified.verb, 'if');
  assert.equal(verified.verified, true);
  assert.ok(verified.cond, 'the condition itself is read as any condition');
  const plain = parseSentence('if the Dialog is visible then click the "OK" Button').actions[0];
  assert.equal(plain.verified, undefined);
  // after else if, in the one sentence that holds the if
  const chain = parseSentence(
    'if the Dialog is visible then click the "OK" Button, else if able to click the "Close" Button then click the "X" Button',
  ).actions;
  assert.deepEqual(
    chain.map((a) => a.verb),
    ['if', 'click', 'elseif', 'click'],
  );
  assert.equal(chain[2].able, true);
  const chain2 = parseSentence(
    'if the Dialog is visible then click the "OK" Button, else if verified the Toast is visible then click the "X" Button',
  ).actions;
  assert.equal(chain2[2].verb, 'elseif');
  assert.equal(chain2[2].verified, true);
});

test('a rewritten step keeps the word typed in front of it', () => {
  for (const s of [
    'verify click the "Save" Button',
    'try click the "Dismiss" Button',
    'try the Toast is hidden',
    'click the "Save" Button',
    'verify the Toast is hidden',
  ]) {
    const plan = parseSentence(s);
    assert.equal(withFailureSlot(s, writeSentence(plan.actions)), s, s);
    assert.equal(parseSentence(withFailureSlot(s, writeSentence(plan.actions))).ifItFails, plan.ifItFails, s);
  }
});
