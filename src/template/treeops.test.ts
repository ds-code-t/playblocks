import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { resetCatalog, resetTree } from '../data/index.ts';
import { dataFiles, dataTree, keysRename, templateCheck } from './ops.ts';

const ctxOf = (cwd: string) => ({ cwd }) as never;
const run = <T>(op: { run: (i: never, c: never) => unknown }, i: unknown, cwd: string) =>
  op.run(i as never, ctxOf(cwd)) as T;

test('the click-in tree, the file selector, red pills and rename everywhere', (t) => {
  const dir = tempDir(t, 'pb-treeops-');
  mkdirSync(join(dir, 'data', 'users'), { recursive: true });
  writeFileSync(
    join(dir, 'data', 'users', 'alice.yaml'),
    '# Alice\nname: Alice\nrole: admin\nemails: [a@x, b@x]\n',
  );
  writeFileSync(join(dir, 'data', 'order-items.json'), '{"first": {"sku": "A1"}}');
  mkdirSync(join(dir, 'tests'));
  writeFileSync(
    join(dir, 'tests', 'a.spec.ts'),
    'pb(\'enter "{{users.alice.role}}" into the "Role" Textbox\');\n',
  );
  writeFileSync(join(dir, 'package.json'), '{"name":"x"}');
  resetTree();
  resetCatalog();
  t.after(() => {
    resetTree();
    resetCatalog();
  });
  const top = run<{ parts: { name: string; kind: string }[] }>(dataTree, {}, dir);
  assert.deepEqual(
    top.parts.map((p) => p.name),
    ['order-items', 'users'],
  );
  const alice = run<{ parts: { name: string; kind: string; preview: string }[] }>(
    dataTree,
    { path: 'users/alice' },
    dir,
  );
  assert.deepEqual(
    alice.parts.map((p) => `${p.name}:${p.kind}`),
    ['name:value', 'role:value', 'emails:list'],
  );
  const inFile = run<{ parts: { name: string }[] }>(
    dataTree,
    { file: 'order-items.json', path: 'first' },
    dir,
  );
  assert.deepEqual(
    inFile.parts.map((p) => p.name),
    ['sku'],
  );
  const files = run<{ files: string[] }>(dataFiles, { query: 'ALICE' }, dir);
  assert.deepEqual(files.files, ['users/alice.yaml']);
  assert.deepEqual(
    run<{ problems: string[] }>(templateCheck, { text: '{{users.alice.name}}' }, dir).problems,
    [],
  );
  assert.equal(run<{ problems: string[] }>(templateCheck, { text: '{{users[}}' }, dir).problems.length, 1);
  // A hyphenated name is a name in a path (Dan, 2026-12-02 night); subtraction goes in parentheses.
  assert.deepEqual(
    run<{ problems: string[] }>(templateCheck, { text: '{{order-items.first}}' }, dir).problems,
    [],
  );
  assert.match(
    run<{ problems: string[] }>(templateCheck, { text: '{{x | upper}}' }, dir).problems[0],
    /old pipe form/,
  );
  const dry = run<{ places: { file: string }[] }>(
    keysRename,
    { from: 'users.alice.role', to: 'users.alice.title' },
    dir,
  );
  assert.equal(dry.places.length, 1);
  assert.match(
    readFileSync(join(dir, 'tests', 'a.spec.ts'), 'utf8'),
    /alice\.role/,
    'a dry run changes nothing',
  );
  run(keysRename, { from: 'users.alice.role', to: 'users.alice.title', apply: true }, dir);
  assert.match(readFileSync(join(dir, 'tests', 'a.spec.ts'), 'utf8'), /\{\{users\.alice\.title\}\}/);
  const y = readFileSync(join(dir, 'data', 'users', 'alice.yaml'), 'utf8');
  assert.match(y, /^title: admin$/m);
  assert.match(y, /# Alice/, 'comments stay');
});
