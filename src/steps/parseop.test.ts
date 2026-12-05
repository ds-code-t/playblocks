// The parse reply an agent reads (field trial 2026-12-04; Dan, voice, 17:40): a quoted part is a
// `value` with its quote kind, its matching rule and its role, never the internal `exact`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';
import { readableActions } from './ops.ts';

test('a quoted part is reported as a value with its quotes and rule', () => {
  const out = JSON.stringify(
    readableActions(
      parseSentence(`enter "Ava" into the 'name' Textbox and click the Button containing \`Save\``).actions,
    ),
  );
  assert.ok(!out.includes('"exact"'), out);
  const [enter, click] = readableActions(
    parseSentence(`enter "Ava" into the 'name' Textbox and click the Button containing \`Save\``).actions,
  ) as { target: { value: Record<string, string> } }[];
  assert.deepEqual(enter.target.value, {
    text: 'name',
    quotes: 'single',
    rule: 'any case; extra spaces and line breaks ignored',
    compare: 'whole text',
    role: 'element text',
  });
  assert.equal(click.target.value.quotes, 'backtick');
  assert.equal(click.target.value.compare, 'contains');
  const plain = readableActions(parseSentence('click the "Save" Button').actions) as {
    target: { value: Record<string, string> };
  }[];
  assert.equal(plain[0].target.value.quotes, 'double');
  assert.match(plain[0].target.value.rule, /case kept/);
});
