import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import {
  agree,
  PHRASES,
  parseSentence,
  registerActorName,
  registerSentence,
  underTheHood,
  writeAction,
  writeLine,
} from './index.ts';

const one = (s: string) => {
  const p = parseSentence(s);
  assert.equal(p.actions.length, 1, s);
  return p.actions[0];
};

test('playblocks parse', async () => {
  const env = await main(['parse', 'click', 'the', '"Save"', 'Button'], {
    out: () => {},
    cwd: process.cwd(),
    env: {},
  });
  assert.equal((env.items![0] as { actions: { verb: string }[] }).actions[0].verb, 'click');
});

test('round trip: writing a parsed example gives the example back', () => {
  for (const p of PHRASES) {
    const plan = parseSentence(p.example);
    assert.equal(writeLine(plan.actions), p.example, p.example);
    assert.deepEqual(parseSentence(writeLine(plan.actions)).actions, plan.actions, p.example);
  }
});

test('quoted values keep backslashes that do not escape a quote', () => {
  const a = parseSentence('enter "C:\\\\temp\\\\a.txt and \\\\d+ and \\"q\\"" into the "Path" Textbox')
    .actions[0];
  assert.equal(a.value, 'C:\\temp\\a.txt and \\d+ and "q"');
  const b = parseSentence('enter "a\\nb" into the "Path" Textbox').actions[0];
  assert.equal(b.value, 'a\\nb');
});

test("the schema has help for every action and every one of PlayBlocks' $ functions", async () => {
  const { schema } = await import('./grammar.ts');
  const { FUNCTION_HELP, queryFunctionNames } = await import('../template/index.ts');
  for (const v of schema().verbs) assert.ok(v.help, `no help for ${v.verb}`);
  for (const f of queryFunctionNames()) assert.ok(FUNCTION_HELP[f], `no help for $${f}`);
});
