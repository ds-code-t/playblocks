// `it` in the save check, over a spec file's real nesting (playblocks check).
import assert from 'node:assert/strict';
import { utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { resetCatalog } from '../data/index.ts';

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
      `    await pb('enter it into the "Name" Textbox');`,
      '  });',
      "  await pb('for every Row:', async () => {",
      "    await pb('click it');",
      `    await pb('enter it into the "Name" Textbox');`,
      '  });',
      `  await pb('get the "Total" Text as "t":', async () => {`,
      `    await pb('enter it into the "Name" Textbox');`,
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
    [4, 5],
  );
});

test('check: a guessed plural or word form is unsure until confirmed', async (t) => {
  const cwd = tempDir(t, 'pb-forms-');
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
  writeFileSync(
    join(cwd, 'categories.selectors.yaml'),
    'categories:\n  Zorbon:\n    css: .zorbon\n    plural: Zorbons\n  Gadget Box:\n    css: .gb\n    plural: Gadget Boxes\n',
  );
  const run = async () =>
    ((await main(['check'], { out: () => {}, cwd, env: {} })).items as { problem: string }[]).filter((p) =>
      /^unsure/.test(p.problem),
    );
  const before = await run();
  assert.ok(
    before.some((p) => /type "zorbon" is a guess/.test(p.problem)),
    JSON.stringify(before),
  );
  assert.ok(!before.some((p) => /gadget box/.test(p.problem)), 'box is in the dictionary');
  writeFileSync(
    join(cwd, 'categories.selectors.yaml'),
    'categories:\n  Zorbon:\n    css: .zorbon\n    plural: Zorbons\n    formsConfirmed: true\n',
  );
  // A later time, so the file is read again within this process (the catalog rescans on its own).
  utimesSync(
    join(cwd, 'categories.selectors.yaml'),
    new Date(Date.now() + 5000),
    new Date(Date.now() + 5000),
  );
  resetCatalog();
  assert.ok(!(await run()).some((p) => /zorbon/.test(p.problem)));
});
