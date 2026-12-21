import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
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

test("parse and hints read with the grammar of the project they are asked in, not the process's folder", async (t) => {
  const dir = tempDir(t, 'pb-parse-');
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(
    join(dir, 'grammar.json'),
    `${JSON.stringify({ words: [{ key: 'archived', kind: 'state', about: 'Moved to the archive.' }] })}\n`,
  );
  const line = 'ensure the "Case 7" Row is archived';
  const ask = (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
  const parsed = await ask('parse', line);
  assert.ok(parsed.ok, JSON.stringify(parsed.err));
  assert.match(JSON.stringify(parsed.items), /"expect":"archived"/);
  const hints = await ask('hints', line);
  assert.deepEqual(hints.items, []);
  // The process's own folder has no such word.
  assert.notEqual(process.cwd(), dir);
  assert.throws(() => parseSentence(line), /"archived" is not a known word/);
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
