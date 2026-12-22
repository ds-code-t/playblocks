import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { catalogKeys, resetCatalog, resetTree } from '../data/index.ts';
import { resolve } from './index.ts';
import { dataFiles, dataTree, keysRename, templateCheck } from './ops.ts';

const ctxOf = (cwd: string) => ({ cwd }) as never;
const run = <T>(op: { run: (i: never, c: never) => unknown }, i: unknown, cwd: string) =>
  op.run(i as never, ctxOf(cwd)) as T;

test('a key is renamed where its file says it, however the file is written, or nothing changes', (t) => {
  const dir = tempDir(t, 'pb-rename-');
  const files: Record<string, [string, string]> = {
    // A comment beside it, a file on one line, quotes, a field of the same name.
    'a.yaml': ['# A\n$key: ka # the party\nkey: ka\n', '# A\n$key: kaz # the party\nkey: ka\n'],
    'b.yaml': ['{$key: kb, key: J-1}\n', '{$key: kbz, key: J-1}\n'],
    'c.json': ['{"$key":"kc","key":"J-1"}', '{"$key":"kcz","key":"J-1"}'],
    'd.json': ['{\n\t"key": "J-1",\n\t"$key" : "kd"\n}\n', '{\n\t"key": "J-1",\n\t"$key" : "kdz"\n}\n'],
    'e.yaml': ['key: J-1\n"$key": \'ke\'\n', 'key: J-1\n"$key": \'kez\'\n'],
  };
  mkdirSync(join(dir, 'data'));
  for (const [name, [text]] of Object.entries(files)) writeFileSync(join(dir, 'data', name), text);
  // A key inside a file: the rest of the file stays as it is written.
  writeFileSync(join(dir, 'data', 'f.yaml'), 'list:\n    - {id: 1,  old: 2}   # odd\n');
  writeFileSync(join(dir, 'a.spec.ts'), '// {{key:ka.key}} {{f.list.0.old}} {{f.list.0.gone}}\n');
  writeFileSync(join(dir, 'package.json'), '{"name":"x"}');
  const fresh = () => {
    resetTree();
    resetCatalog();
  };
  fresh();
  t.after(fresh);
  for (const [name, [before, after]] of Object.entries(files)) {
    const from = `k${name[0]}`;
    assert.equal(resolve(`{{key:${from}.key}}`, { cwd: dir }), before.includes('J-1') ? 'J-1' : 'ka', name);
    const did = run<{ entry?: string }>(keysRename, { from, to: `${from}z`, apply: true }, dir);
    assert.equal(did.entry, `data/${name}`);
    assert.equal(readFileSync(join(dir, 'data', name), 'utf8'), after);
    assert.equal(resolve(`{{key:${from}z.key}}`, { cwd: dir }), before.includes('J-1') ? 'J-1' : 'ka', name);
  }
  run(keysRename, { from: 'f.list.0.old', to: 'f.list.0.new', apply: true }, dir);
  assert.equal(readFileSync(join(dir, 'data', 'f.yaml'), 'utf8'), 'list:\n    - {id: 1,  new: 2}   # odd\n');
  // A file that goes by its name is renamed itself, wherever it stands, and a reference in it changes too.
  mkdirSync(join(dir, 'other'));
  writeFileSync(join(dir, 'other', 'g.yaml'), 'one: 1\ntwo: "{{key:g.one}}"\n');
  fresh();
  run(keysRename, { from: 'g', to: 'gz', apply: true }, dir);
  assert.equal(readFileSync(join(dir, 'other', 'gz.yaml'), 'utf8'), 'one: 1\ntwo: "{{key:gz.one}}"\n');
  run(keysRename, { from: 'gz.one', to: 'gz.uno', apply: true }, dir);
  assert.equal(readFileSync(join(dir, 'other', 'gz.yaml'), 'utf8'), 'uno: 1\ntwo: "{{key:gz.uno}}"\n');
  // What the file does not hold is told before any reference changes.
  for (const apply of [false, true])
    assert.throws(
      () => run(keysRename, { from: 'f.list.0.gone', to: 'f.list.0.lost', apply }, dir),
      /data\/f\.yaml holds no key "gone"/,
    );
  assert.equal(
    readFileSync(join(dir, 'a.spec.ts'), 'utf8'),
    '// {{key:kaz.key}} {{f.list.0.new}} {{f.list.0.gone}}\n',
  );
});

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
  // A hyphenated name is a name in a path; subtraction goes in parentheses.
  assert.deepEqual(
    run<{ problems: string[] }>(templateCheck, { text: '{{order-items.first}}' }, dir).problems,
    [],
  );
  assert.equal(run<{ problems: string[] }>(templateCheck, { text: '{{x | upper}}' }, dir).problems.length, 1);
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

test("a file's own key is its $key; a field called key is data like any other", (t) => {
  const dir = tempDir(t, 'pb-ownkey-');
  mkdirSync(join(dir, 'data'));
  const at = (name: string) => join(dir, 'data', name);
  writeFileSync(at('license.yaml'), 'key: ABC-123\nowner: Ada\n');
  writeFileSync(at('badge.json'), '{ "key": "K-9", "owner": "Bo" }');
  writeFileSync(at('staff.yaml'), '$key: people\nkey: P-1\nadmin: Ada\n');
  writeFileSync(at('extra.json'), '{\n  "$key": "more",\n  "key": "M-1"\n}\n');
  const fresh = () => {
    resetTree();
    resetCatalog();
  };
  fresh();
  t.after(fresh);
  assert.deepEqual(
    catalogKeys(dir)
      .map((k) => k.key)
      .sort(),
    ['badge', 'license', 'more', 'people'],
  );
  const read = (text: string) => resolve(text, { cwd: dir });
  assert.deepEqual(read('{{key: license}}'), { key: 'ABC-123', owner: 'Ada' });
  assert.deepEqual(read('{{key: badge}}'), { key: 'K-9', owner: 'Bo' });
  assert.deepEqual(read('{{key: people}}'), { key: 'P-1', admin: 'Ada' });
  assert.equal(read('{{key: more.key}}'), 'M-1');
  // Renaming a key changes the $key of its file and no other field.
  run(keysRename, { from: 'people', to: 'crew', apply: true }, dir);
  run(keysRename, { from: 'more', to: 'rest', apply: true }, dir);
  assert.equal(readFileSync(at('staff.yaml'), 'utf8'), '$key: crew\nkey: P-1\nadmin: Ada\n');
  assert.equal(readFileSync(at('extra.json'), 'utf8'), '{\n  "$key": "rest",\n  "key": "M-1"\n}\n');
});
