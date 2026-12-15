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

test("every action is explained by a word of the registry, and every one of PlayBlocks' $ functions has help", async () => {
  const { schema } = await import('./grammar.ts');
  const { stepEngine } = await import('./core.ts');
  const { FUNCTION_HELP, queryFunctionNames } = await import('../template/index.ts');
  const keys = stepEngine()
    .defs.words.filter((w) => w.about)
    .map((w) => w.key.toLowerCase());
  for (const v of schema().verbs)
    assert.ok(
      v.words.some((w) => keys.some((k) => w.toLowerCase() === k || w.toLowerCase().startsWith(`${k} `))),
      `no word of the registry explains ${v.verb} (${v.words.join(', ')})`,
    );
  for (const f of queryFunctionNames()) assert.ok(FUNCTION_HELP[f], `no help for $${f}`);
});

test('a line has one reading: a project pattern that overlaps the grammar or another pattern is an error', () => {
  registerSentence('custom:zed-own', /wiggle the "Zed" widget/);
  assert.equal(one('wiggle the "Zed" widget').custom, 'custom:zed-own');
  registerSentence('custom:zed-clash', /click the "Zed" Button/);
  assert.throws(
    () => parseSentence('click the "Zed" Button'),
    /the grammar reads, and the project step .* matches it too/,
  );
  registerSentence('custom:zed-over', /click the "Zed2" Button/, { override: true });
  assert.equal(one('click the "Zed2" Button').custom, 'custom:zed-over');
  registerSentence('custom:zed-twin', /wiggle the "(\w+)" widget/);
  assert.throws(() => parseSentence('wiggle the "Zed" widget'), /matches 2 project steps/);
  assert.equal(one('wiggle the "Yod" widget').custom, 'custom:zed-twin');
});

test('a project pattern registered again under its name is redefined, not added twice', () => {
  registerSentence('custom:again', /twirl the "(\w+)" knob/);
  registerSentence('custom:again', /twirl the "(\w+)" knob/);
  assert.equal(one('twirl the "A" knob').custom, 'custom:again');
});
