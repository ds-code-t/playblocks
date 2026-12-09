// G175 in the save check: `it` over a spec file's real nesting (playblocks check).
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';

test('check: it under a subjectless header is a save-time error at its line', async (t) => {
  const cwd = tempDir(t, 'pb-itreach-');
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  writeFileSync(
    join(cwd, 'a.spec.ts'),
    [
      "import { test, pb } from 'playblocks';",
      "test('t', async () => {",
      "  await pb('repeat 3 times:', async () => {",
      "    await pb('click it');",
      '  });',
      "  await pb('for every Row:', async () => {",
      "    await pb('click it');",
      '  });',
      '});',
      '',
    ].join('\n'),
  );
  const out = (await main(['check'], { out: () => {}, cwd, env: {} })).items as {
    line: number;
    problem: string;
  }[];
  const reach = out.filter((p) => /save-time error/.test(p.problem));
  assert.deepEqual(
    reach.map((p) => p.line),
    [4],
  );
});
