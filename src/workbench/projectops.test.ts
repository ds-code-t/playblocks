// The project view's operations: the project tree and the value types.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { resetValueTypes } from '../lexicon/index.ts';
import {
  dataEdit,
  projectFile,
  projectFiles,
  valueTypesGenerate,
  valueTypesList,
  valueTypesRemove,
  valueTypesSave,
  valueTypesTry,
} from './projectops.ts';

const ctxOf = (cwd: string) => ({ cwd }) as never;

test('the project tree: folders first, kinds by what a file holds, tools output left out', (t) => {
  const dir = tempDir(t, 'pb-proj-');
  for (const d of [
    'tests',
    'flows',
    'lib',
    'data',
    'node_modules/x',
    'profiles/Shop',
    'playblocks-results/r1',
  ])
    mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, 'tests/a.spec.ts'), '');
  // A flow is a flow by what the file holds, wherever it is; a plain code file in flows/ is code.
  const flowText = "import { flow } from 'playblocks';\nexport const pay = flow('Pay', async () => {});\n";
  writeFileSync(join(dir, 'flows/checkout.ts'), flowText);
  writeFileSync(join(dir, 'flows/helpers.ts'), 'export const x = 1;\n');
  writeFileSync(join(dir, 'lib/pay.ts'), flowText);
  writeFileSync(join(dir, 'tests/b.spec.ts'), `${flowText}test('b', async () => {});\n`);
  writeFileSync(join(dir, 'playblocks-results/r1/copy.spec.ts'), '');
  writeFileSync(join(dir, 'data/users.yaml'), 'ada: { name: Ada }\n');
  writeFileSync(join(dir, 'shop.selectors.yaml'), 'categories: {}\n');
  const { tree } = projectFiles.run({} as never, ctxOf(dir)) as {
    tree: { name: string; kind: string; children?: { name: string; kind: string }[] }[];
  };
  assert.deepEqual(
    tree.map((n) => [n.name, n.kind]),
    [
      ['data', 'folder'],
      ['flows', 'folder'],
      ['lib', 'folder'],
      ['profiles', 'folder'],
      ['tests', 'folder'],
      ['shop.selectors.yaml', 'types'],
    ],
  );
  const kids = (name: string) =>
    (tree.find((n) => n.name === name)!.children as { name: string; kind: string; defines?: string[] }[]).map(
      (c) => [c.name, c.kind, c.defines ?? []],
    );
  assert.deepEqual(kids('tests'), [
    ['a.spec.ts', 'test', ['test']],
    ['b.spec.ts', 'test', ['test', 'flow']],
  ]);
  assert.deepEqual(kids('flows'), [
    ['checkout.ts', 'flow', ['flow']],
    ['helpers.ts', 'code', []],
  ]);
  assert.deepEqual(kids('lib'), [['pay.ts', 'flow', ['flow']]]);
  const f = projectFile.run({ path: 'data/users.yaml' }, ctxOf(dir)) as { data: unknown };
  assert.deepEqual(f.data, { ada: { name: 'Ada' } });
  assert.throws(() => projectFile.run({ path: '../etc/passwd' }, ctxOf(dir)));
});

test('value types: listed, tried, made up, and a project’s own written to its file', async (t) => {
  t.after(resetValueTypes);
  const dir = tempDir(t, 'pb-vt-');
  const list = (await valueTypesList.run({} as never, ctxOf(dir))) as {
    name: string;
    from: string;
    generates: boolean;
  }[];
  assert.ok(list.some((v) => v.name === 'address' && v.from === 'PlayBlocks' && v.generates));
  const tried = (await valueTypesTry.run(
    { name: 'address', text: 'To 200 W Washington St, Phoenix, AZ 85003 or 1 Main St, Albany, AZ 12207.' },
    ctxOf(dir),
  )) as { found: { value: string; members: Record<string, string> }[]; dropped: string[] };
  assert.deepEqual(
    tried.found.map((x) => x.value),
    ['200 W Washington St, Phoenix, AZ 85003'],
  );
  assert.equal(tried.found[0].members.state, 'AZ');
  assert.equal(tried.dropped.length, 1);
  const made = (await valueTypesGenerate.run({ name: 'address', count: 2 }, ctxOf(dir))) as {
    value: string;
  }[];
  assert.equal(made.length, 2);
  await valueTypesSave.run(
    {
      name: 'order-id',
      writings: [String.raw`ORD-[1-9]\d{3}`],
      reads: { 'ORD-1234': 'ORD-1234' },
      refuses: { 'ORD-0001': 'order-id' },
    },
    ctxOf(dir),
  );
  assert.match(readFileSync(join(dir, 'valuetypes.selectors.yaml'), 'utf8'), /order-id:/);
  const t2 = (await valueTypesTry.run({ name: 'order-id', text: 'ORD-0001, ORD-2345' }, ctxOf(dir))) as {
    found: { value: string }[];
  };
  assert.deepEqual(
    t2.found.map((x) => x.value),
    ['ORD-2345'],
  );
  await assert.rejects(
    async () => valueTypesSave.run({ name: 'address', writings: ['x'] }, ctxOf(dir)),
    /PlayBlocks' own/,
  );
  await assert.rejects(
    async () =>
      valueTypesSave.run({ name: 'bad-one', writings: ['\\d+'], reads: { abc: 'abc' } }, ctxOf(dir)),
    /does not do what its examples say: "abc" cannot be read as bad-one/,
  );
  await valueTypesRemove.run({ name: 'order-id' }, ctxOf(dir));
  assert.doesNotMatch(readFileSync(join(dir, 'valuetypes.selectors.yaml'), 'utf8'), /order-id:/);
});

test('data.edit: the data editor changes a file by key paths and keeps its comments; a branch goes back as saved', () => {
  const saved =
    '# the people\nusers:\n  ada:\n    name: Ada # first\n    roles: [admin]\n  bob:\n    name: Bob\n';
  const edit = (text: string, edits: unknown[], path = 'data/p.yaml') =>
    dataEdit.run({ path, text, edits } as never, {} as never) as { text: string; data: unknown };
  let r = edit(saved, [{ at: ['users', 'ada', 'name'], set: 'Ada L.' }]);
  assert.match(r.text, /# the people/);
  assert.match(r.text, /name: Ada L\. # first/);
  r = edit(r.text, [
    { at: ['users', 'bob'], rename: 'rob' },
    { at: ['users', 'ada', 'roles', 1], set: 'buyer' },
  ]);
  assert.deepEqual(r.data, {
    users: { ada: { name: 'Ada L.', roles: ['admin', 'buyer'] }, rob: { name: 'Bob' } },
  });
  r = edit(r.text, [{ at: ['users', 'rob'], remove: true }]);
  assert.deepEqual(Object.keys((r.data as { users: object }).users), ['ada']);
  // Restore puts one branch back as last saved, and leaves the rest as edited.
  r = edit(r.text, [
    { at: ['users', 'ada', 'name'], restore: saved },
    { at: ['users', 'bob'], restore: saved },
  ]);
  assert.deepEqual(r.data, {
    users: { ada: { name: 'Ada', roles: ['admin', 'buyer'] }, bob: { name: 'Bob' } },
  });
  assert.match(r.text, /name: Ada # first/);
  assert.equal(edit(r.text, [{ at: [], restore: saved }]).text, saved);
  // JSON is edited the same way; a key keeps its place when renamed.
  const j = edit(
    '{\n  "a": 1,\n  "b": { "c": true }\n}\n',
    [
      { at: ['a'], rename: 'z' },
      { at: ['b', 'c'], set: false },
    ],
    'data/x.json',
  );
  assert.equal(j.text, '{\n  "z": 1,\n  "b": {\n    "c": false\n  }\n}\n');
  assert.throws(() => edit(saved, [{ at: ['__proto__'], set: 1 }]), /each edit needs/);
});

test('data.edit on XML: attributes, text and elements by key path, the declaration and comments kept', () => {
  const saved =
    '<?xml version="1.0" encoding="UTF-8"?>\n<!-- people -->\n<users>\n  <user id="1" role="admin">\n    <name>Ada</name> <!-- first -->\n  </user>\n  <user id="2"><name>Bo</name></user>\n</users>\n';
  const edit = (text: string, edits: unknown[]) =>
    dataEdit.run({ path: 'data/u.xml', text, edits } as never, {} as never) as {
      text: string;
      data: unknown;
    };
  const none = edit(saved, []);
  assert.deepEqual(none.data, {
    users: {
      'user[1]': { '@id': '1', '@role': 'admin', name: 'Ada' },
      'user[2]': { '@id': '2', name: 'Bo' },
    },
  });
  let r = edit(saved, [
    { at: ['users', 'user[1]', '@role'], set: 'buyer' },
    { at: ['users', 'user[2]', 'name'], set: 'Bob' },
  ]);
  assert.match(r.text, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<!-- people -->\n<users>/);
  assert.match(r.text, /<user id="1" role="buyer">\n {4}<name>Ada<\/name> <!-- first -->/);
  assert.match(r.text, /<name>Bob<\/name>/);
  // Edits apply in order: once user[2] goes, the one left is "user".
  r = edit(r.text, [
    { at: ['users', 'user[1]', '@role'], restore: saved },
    { at: ['users', 'user[2]'], remove: true },
  ]);
  assert.deepEqual(r.data, { users: { user: { '@id': '1', '@role': 'admin', name: 'Ada' } } });
});

test('data.edit adds a key holding an empty map or list, in YAML and JSON', () => {
  const edit = (path: string, text: string, edits: unknown[]) =>
    (dataEdit.run({ path, text, edits } as never, {} as never) as { data: unknown }).data;
  assert.deepEqual(
    edit('d/a.yaml', 'a: 1\n', [
      { at: ['m'], set: {} },
      { at: ['l'], set: [] },
    ]),
    { a: 1, m: {}, l: [] },
  );
  assert.deepEqual(edit('d/a.json', '{"a":[1]}', [{ at: ['a', 1], set: {} }]), { a: [1, {}] });
});
