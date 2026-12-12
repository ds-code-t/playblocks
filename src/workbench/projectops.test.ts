// The project view's operations: the project tree and the value types (held 2026-12-12 03:24).
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { resetValueTypes } from '../lexicon/index.ts';
import {
  projectFile,
  projectFiles,
  valueTypesGenerate,
  valueTypesList,
  valueTypesRemove,
  valueTypesSave,
  valueTypesTry,
} from './projectops.ts';

const ctxOf = (cwd: string) => ({ cwd }) as never;

test('the project tree: folders first, kinds by place and name, tools output left out', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-proj-'));
  for (const d of ['tests', 'flows', 'data', 'node_modules/x', 'profiles/Shop'])
    mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, 'tests/a.spec.ts'), '');
  writeFileSync(join(dir, 'flows/checkout.ts'), '');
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
      ['profiles', 'folder'],
      ['tests', 'folder'],
      ['shop.selectors.yaml', 'types'],
    ],
  );
  assert.equal(tree.find((n) => n.name === 'tests')!.children![0].kind, 'test');
  assert.equal(tree.find((n) => n.name === 'flows')!.children![0].kind, 'flow');
  const f = projectFile.run({ path: 'data/users.yaml' }, ctxOf(dir)) as { data: unknown };
  assert.deepEqual(f.data, { ada: { name: 'Ada' } });
  assert.throws(() => projectFile.run({ path: '../etc/passwd' }, ctxOf(dir)));
});

test('value types: listed, tried, made up, and a project’s own written to its file', async (t) => {
  t.after(resetValueTypes);
  const dir = mkdtempSync(join(tmpdir(), 'pb-vt-'));
  const list = (await valueTypesList.run({} as never, ctxOf(dir))) as {
    name: string;
    from: string;
    generates: boolean;
  }[];
  assert.ok(list.some((v) => v.name === 'address' && v.from === 'PlayBlocks' && v.generates));
  const tried = (await valueTypesTry.run(
    { name: 'address', text: 'To 200 W Washington St, Phoenix, AZ 85003 or 1 Main St, Albany, AZ 12207.' },
    ctxOf(dir),
  )) as { found: { value: string; parts: Record<string, string> }[]; dropped: string[] };
  assert.deepEqual(
    tried.found.map((x) => x.value),
    ['200 W Washington St, Phoenix, AZ 85003'],
  );
  assert.equal(tried.found[0].parts.state, 'AZ');
  assert.equal(tried.dropped.length, 1);
  const made = (await valueTypesGenerate.run({ name: 'address', count: 2 }, ctxOf(dir))) as {
    value: string;
  }[];
  assert.equal(made.length, 2);
  await valueTypesSave.run(
    {
      name: 'order-id',
      pattern: String.raw`ORD-\d{4}`,
      mustMatch: String.raw`ORD-[1-9]\d{3}`,
      examples: ['ORD-1234'],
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
    async () => valueTypesSave.run({ name: 'address', pattern: 'x' }, ctxOf(dir)),
    /PlayBlocks' own/,
  );
  await assert.rejects(
    async () => valueTypesSave.run({ name: 'bad-one', pattern: '\\d+', examples: ['abc'] }, ctxOf(dir)),
    /does not recognise/,
  );
  await valueTypesRemove.run({ name: 'order-id' }, ctxOf(dir));
  assert.doesNotMatch(readFileSync(join(dir, 'valuetypes.selectors.yaml'), 'utf8'), /order-id:/);
});
