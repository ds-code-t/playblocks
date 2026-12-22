import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { type Engine, engineFor, writeReading } from '../backbone/index.ts';
import type { PbError } from '../registry/index.ts';
import { bindLine } from './bind.ts';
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

test("parse's short reply says what a line's failure does to its test, and that steps nested under it follow", async () => {
  const short = async (line: string) => {
    const env = await main(['parse', line], { out: () => {}, cwd: process.cwd(), env: {} });
    assert.ok(env.ok, JSON.stringify(env.err));
    return env.items![0] as Record<string, unknown>;
  };
  assert.equal((await short('verify click the "Save" Button')).ifItFails, 'soft');
  assert.equal((await short('try the "Save" Button is visible')).ifItFails, 'ignore');
  assert.equal((await short('in the "Orders" Table:')).colon, true);
  const plain = await short('click the "Save" Button');
  assert.deepEqual(Object.keys(plain).sort(), ['actions', 'phrases']);
});

test("parse and hints read with the grammar of the project they are asked in, not the process's folder", async (t) => {
  const dir = tempDir(t, 'pb-parse-');
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(
    join(dir, 'grammar.json'),
    `${JSON.stringify({
      words: [{ key: 'archived', kind: 'state', about: 'Moved to the archive.' }],
      meanings: { 'state:archived': { shows: '.gone' } },
    })}\n`,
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

test('a refusal names the words nearest to the one the reader says it does not know, of its kind', () => {
  const refusal = (line: string, engine: Engine) => {
    try {
      bindLine(line, engine);
    } catch (e) {
      return e as PbError;
    }
    assert.fail(`${line} reads`);
  };
  const word = refusal('ensure the "Save" Button is chekd', stepEngine());
  assert.match(word.message, /"chekd" is not a known word/);
  assert.deepEqual(word.candidates, ['check', 'checks', 'checked']);
  // A name the shipped grammar does not know is matched with names, never with words.
  const name = refusal('ensure the "Go" Chekbos are vizible', engineFor());
  assert.match(name.message, /"Chekbos" is not a known name/);
  assert.ok(
    name.candidates?.length && name.candidates.every((c) => /^[A-Z]/.test(c)),
    JSON.stringify(name.candidates),
  );
  const none = refusal('ensure the "Save" Button is zzqx', stepEngine());
  assert.equal(none.candidates, undefined);
  assert.match(String(none.possibleCause), /nothing like "zzqx"/);
});

test('`as "name"` on a step that finds no thing is refused when the line is read, before anything runs', () => {
  for (const line of ['run "Checkout" as "checkout"', 'ensure "a" is "b" as "z"'])
    assert.throws(
      () => parseSentence(line),
      (e: PbError) =>
        e.message.startsWith(`cannot read "${line}": as `) &&
        /names the thing a step finds, and this step finds none/.test(e.message) &&
        /\{\{Checkout\.total\}\}/.test(String(e.possibleCause)),
    );
  // What finds a thing names it; a save, a get, a Browser and a screenshot keep a name of their own.
  assert.deepEqual(parseSentence('click the "Save" Button as "s"').actions[0].nameAs, { name: 's' });
  assert.deepEqual(parseSentence('ensure the "Save" Button is visible as "seen"').actions[0].nameAs, {
    name: 'seen',
  });
  assert.equal(parseSentence('save "x" as "y"').actions[0].saveAs, 'y');
});

test("a mode word says what its step's failure does by its meaning, so a project can add one", (t) => {
  const dir = tempDir(t, 'pb-mode-');
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
  const grammar = (meanings: object) =>
    writeFileSync(
      join(dir, 'grammar.json'),
      `${JSON.stringify({ words: [{ key: 'check', kind: 'mode', about: 'Notes a failure and goes on.' }], meanings })}\n`,
    );
  grammar({ 'mode:check': { ifItFails: 'soft' } });
  // The project's meanings are unloaded again, as a changed file is.
  t.after(() => {
    grammar({});
    stepEngine(dir);
  });
  const engine = stepEngine(dir);
  // In front of an action, the line's failure; in front of a check, the check's own.
  assert.equal(parseSentence('check click the "Save" Button', engine).ifItFails, 'soft');
  const [c] = parseSentence('check the "Save" Button is visible', engine).actions;
  assert.equal(c.word, 'ensure');
  assert.equal(c.ifItFails, 'soft');
  // The shipped words, by theirs.
  assert.equal(parseSentence('verify the "Save" Button is visible').actions[0].ifItFails, 'soft');
  assert.equal(parseSentence('try click the "Save" Button').ifItFails, 'ignore');
  assert.equal(parseSentence('ensure the "Save" Button is visible').actions[0].ifItFails, undefined);
  // A mode word with no meaning is refused when the line is read.
  grammar({});
  assert.throws(
    () => parseSentence('check click the "Save" Button', stepEngine(dir)),
    /`check` has no meaning in this profile/,
  );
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
