// run test "…" and run flow "…" (held by Dan on 2026-12-11 15:20, not locked): the run step with the
// kind of thing it runs said. They are ordinary steps: the failure-mode slot, use as a condition,
// saving and nested steps are the run step's own.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { PbError } from '../registry/index.ts';
import { testNamed } from './flows.ts';
import { parseSentence, writeSentence } from './grammar.ts';

test('run test and run flow read as the run step, with the kind said', () => {
  const t = parseSentence('run test "checkout as a guest"').actions[0];
  assert.equal(t.verb, 'run');
  assert.equal(t.runs, 'test');
  assert.equal(t.value, 'checkout as a guest');
  const f = parseSentence('run flow "login"').actions[0];
  assert.equal(f.verb, 'run');
  assert.equal(f.runs, 'flow');
  // without the word, the step is the one it always was
  assert.equal(parseSentence('run "login"').actions[0].runs, undefined);
  // everything the run step takes
  const full = parseSentence('run flow "Greet" with {{m}} using the "admin" profile in the background')
    .actions[0];
  assert.deepEqual(
    { runs: full.runs, set: full.set, input: full.input, background: full.background },
    { runs: 'flow', set: 'admin', input: '{{m}}', background: true },
  );
  const end = parseSentence('when the test ends, run flow "Delete the order" with "{{order}}"').actions[0];
  assert.equal(end.atEnd, true);
  assert.equal(end.runs, 'flow');
  // the name is quoted, as every name the run step takes
  assert.throws(() => parseSentence('run flow login'));
});

test('they are written back with their word', () => {
  for (const s of [
    'run test "checkout as a guest"',
    'run flow "login"',
    'run "login"',
    'run flow "Greet" using the "admin" profile in the background',
    'run test "tests/pay.spec.ts > Pay by card" with "{{buyer}}"',
    'when the test ends, run flow "Delete the order" with "{{order}}"',
  ])
    assert.equal(writeSentence(parseSentence(s).actions), s);
});

test('ordinary steps: the failure-mode slot, and use as a condition', () => {
  assert.equal(parseSentence('verify run flow "login"').ifItFails, 'soft');
  assert.equal(parseSentence('try run test "smoke"').ifItFails, 'ignore');
  const cond = parseSentence('if run flow "login" then click the "OK" Button').actions[0];
  assert.equal(cond.verb, 'if');
  assert.equal(cond.works?.runs, 'flow');
  const able = parseSentence('if able to run test "smoke" then click the "OK" Button').actions[0];
  assert.equal(able.able, true);
  assert.equal(able.works?.runs, 'test');
});

test('a written name is the one test of the project with that title', (t) => {
  const dir = tempDir(t, 'pb-runkinds-');
  mkdirSync(join(dir, 'tests', 'deep'), { recursive: true });
  const spec = (...titles: string[]) =>
    `import { test } from 'playblocks';\n${titles.map((x) => `test('${x}', async () => {});`).join('\n')}\n`;
  writeFileSync(join(dir, 'tests', 'pay.spec.ts'), spec('Pay by card', 'twice'));
  writeFileSync(join(dir, 'tests', 'deep', 'guest.spec.ts'), spec('checkout as a guest', 'twice'));
  assert.deepEqual(testNamed('checkout as a guest', dir), {
    kind: 'test',
    file: 'tests/deep/guest.spec.ts',
    title: 'checkout as a guest',
  });
  // letter case is not part of a written name
  assert.equal(testNamed('pay by card', dir).title, 'Pay by card');
  assert.throws(
    () => testNamed('nothing like it', dir),
    (e: PbError) => e.code === 'E_NOT_FOUND' && /no test called "nothing like it"/.test(e.message),
  );
  assert.throws(
    () => testNamed('twice', dir),
    (e: PbError) => e.code === 'E_INPUT' && /2 tests are called "twice"/.test(e.message),
  );
});
