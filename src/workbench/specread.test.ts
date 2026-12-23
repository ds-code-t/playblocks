import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';

const cwd = new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const FILE = 'examples/consumer/tests/playblocks-self-tests/S9-tables-and-rows.spec.ts';
const run = async (...a: string[]) => {
  const e = await main(a, { out: () => {}, cwd, env: {} });
  assert.ok(e.ok, JSON.stringify(e));
  return (e.items as Record<string, unknown>[])[0] as Record<string, unknown>;
};

test('spec.tree lists a file one level at a time, each step with the run log key (file:line:hash)', async () => {
  const top = (await run('spec.tree', FILE)).rows as { at: string; kind: string; line: number }[];
  assert.deepEqual(
    top.map((r) => `${r.at} ${r.kind}`),
    ['2 test', '3 test'],
    'code blocks (imports) are left out by default',
  );
  const inside = (await run('spec.tree', FILE, '--at', '2')).rows as {
    at: string;
    label: string;
    line: number;
    key: string;
  }[];
  const save = inside.find((r) => r.label === 'save "{{users}}" as "people"')!;
  assert.equal(save.at, '2/3');
  assert.equal(save.line, 27);
  assert.match(
    save.key,
    /^examples\/consumer\/tests\/playblocks-self-tests\/S9-tables-and-rows\.spec\.ts:27:[0-9a-f]{12}$/,
  );
  assert.equal(((await run('spec.tree', FILE, '--line', '27')).rows as { at: string }[])[0].at, '2/3');
  assert.ok(((await run('spec.tree', FILE, '--find', 'letter')).rows as unknown[]).length >= 1);
});

test('spec.tree gives a step under another step its own line, where the same words stand further on too', async (t) => {
  const dir = tempDir(t, 'pb-tree-');
  writeFileSync(
    join(dir, 'n.spec.ts'),
    `import { pb, test } from 'playblocks';

test('t', async () => {
  await pb('click the "Top" Button', async () => {
    await pb('click the "A" Button');
  });
  await pb('click the "A" Button');
});
`,
  );
  const e = await main(['spec.tree', 'n.spec.ts', '--find', '"A"'], { out: () => {}, cwd: dir, env: {} });
  const rows = (e.items as { rows: { at: string; line?: number }[] }[])[0].rows;
  assert.deepEqual(
    rows.map((r) => [r.at, r.line]),
    [
      ['1/0/0', 5],
      ['1/1', 7],
    ],
  );
});

test('spec.scope gives what is in force at a block, each setting with its layer', async () => {
  const s = await run('spec.scope', FILE, '2/3');
  assert.equal(s.label, 'save "{{users}}" as "people"');
  assert.deepEqual(s.inside, [{ at: '2', kind: 'test', label: (s.inside as { label: string }[])[0].label }]);
  const settings = s.settings as { key: string; from: string }[];
  assert.ok(settings.length > 10);
  assert.ok(settings.every((r) => typeof r.from === 'string'));
  assert.ok(Array.isArray(s.profiles));
  const narrow = await run('spec.scope', FILE, '--line', '27', '--key', 'pause');
  assert.ok((narrow.settings as { key: string }[]).every((r) => r.key.toLowerCase().includes('pause')));
});

test('spec.scope lists the given lines fused to a step: those just above it', async () => {
  const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'pb-fused-'));
  try {
    mkdirSync(join(dir, 'tests'));
    writeFileSync(
      join(dir, 'tests', 'f.spec.ts'),
      [
        "import { pb, test } from 'playblocks';",
        "test('given', async () => {",
        '  await pb(\'given "row" is the Row with a "red" Cell\');',
        '  await pb(\'given "total" is {{price}}\');',
        "  await pb('click {{row}}');",
        '});',
        '',
      ].join('\n'),
    );
    const e = await main(['spec.scope', 'tests/f.spec.ts', '1/2'], { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e));
    const s = (e.items as { label: string; definitions: { name: string; text: string }[] }[])[0];
    assert.equal(s.label, 'click {{row}}');
    assert.deepEqual(
      s.definitions.map((d) => `${d.name} = ${d.text}`),
      ['row = the Row with a "red" Cell', 'total = {{price}}'],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
