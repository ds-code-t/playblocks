import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';
import { parseSentence, writeLine } from './index.ts';
import { phraseForms } from './ops.ts';

test('playblocks parse', async () => {
  const env = await main(['parse', 'click', 'the', '"Save"', 'Button'], {
    out: () => {},
    cwd: process.cwd(),
    env: {},
  });
  assert.equal((env.items![0] as { actions: { verb: string }[] }).actions[0].verb, 'click');
});

// The sentence forms whose own example does not come back as the same plan: the binder refuses it, the
// writer throws, or the line it writes reads as another plan (open items, Bugs). The list only
// shrinks: a form that comes back whole fails here.
const ROUND_TRIP_GAPS = [
  'step.define',
  'actor.self',
  'endopts',
  'check.bare',
  'of.base',
  'of.quant.act',
  'of.number',
];

test("round trip: the line written from each sentence form's example reads as the same plan, and writes the same", () => {
  const gaps: string[] = [];
  for (const p of phraseForms(process.cwd())) {
    let line: string;
    try {
      const plan = parseSentence(p.example);
      line = writeLine(plan.actions);
      if (JSON.stringify(parseSentence(line).actions) !== JSON.stringify(plan.actions)) {
        gaps.push(p.template);
        continue;
      }
    } catch {
      gaps.push(p.template);
      continue;
    }
    assert.equal(writeLine(parseSentence(line).actions), line, p.example);
  }
  assert.deepEqual(gaps, ROUND_TRIP_GAPS);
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
