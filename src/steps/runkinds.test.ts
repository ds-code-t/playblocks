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
import { parseSentence } from './grammar.ts';
import { writeLine } from './write.ts';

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
