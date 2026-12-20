import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import { writeReading } from '../backbone/index.ts';
import { stepEngine } from './core.ts';
import { parseSentence, rewrite } from './index.ts';
import { phraseForms } from './ops.ts';

test('playblocks parse', async () => {
  const env = await main(['parse', 'click', 'the', '"Save"', 'Button'], {
    out: () => {},
    cwd: process.cwd(),
    env: {},
  });
  assert.equal((env.items![0] as { actions: { word: string }[] }).actions[0].word, 'click');
});

test("every sentence form's example comes back as itself, and from the templates alone as the same plan", () => {
  const does = (as: unknown) => JSON.stringify(as, (k, v) => (k === 'reading' ? undefined : v));
  for (const p of phraseForms(process.cwd())) {
    const plan = parseSentence(p.example);
    assert.equal(rewrite(plan, plan.reading), p.example);
    const line = writeReading(stepEngine(), plan.reading);
    assert.equal(does(parseSentence(line).actions), does(plan.actions), `${p.example} => ${line}`);
  }
});

test('quoted values keep backslashes that do not escape a quote', () => {
  const a = parseSentence('enter "C:\\\\temp\\\\a.txt and \\\\d+ and \\"q\\"" into the "Path" Textbox')
    .actions[0];
  assert.equal(a.value, 'C:\\temp\\a.txt and \\d+ and "q"');
  const b = parseSentence('enter "a\\nb" into the "Path" Textbox').actions[0];
  assert.equal(b.value, 'a\\nb');
});

test("every one of PlayBlocks' $ functions has help", async () => {
  const { FUNCTION_HELP, queryFunctionNames } = await import('../template/index.ts');
  for (const f of queryFunctionNames()) assert.ok(FUNCTION_HELP[f], `no help for $${f}`);
});
