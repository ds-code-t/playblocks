import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { applyChanges, patchText, readTree, resetCatalog, resetTree } from '../data/index.ts';
import {
  deltaAdapt,
  deltaMake,
  deltaOriginal,
  deltaStatusOp,
  payloadPatch,
  payloadTree,
} from './deltaops.ts';
import { resolve, resolveDeep } from './index.ts';

const run = <T>(op: { run: (i: never, c: never) => unknown }, i: unknown, cwd: string) =>
  op.run(i as never, { cwd } as never) as T;

test('changes are laid on a copy; what no longer fits is stale; required fields are checked', () => {
  const orig = { a: 1, b: { c: 'x' }, list: [1, 2] };
  const r = applyChanges(orig, [
    { op: 'set', path: 'b.d', value: 2 },
    { op: 'delete', path: 'a' },
    { op: 'delete', path: 'gone' },
    { op: 'blank', path: 'b.c' },
    { op: 'link', path: 'who', to: 'users.ada.name' },
    { op: 'required', path: 'b.c' },
  ]);
  assert.deepEqual(r.value, { b: { c: '', d: 2 }, list: [1, 2], who: '{{users.ada.name}}' });
  assert.deepEqual(
    r.stale.map((c) => c.path),
    ['gone'],
  );
  assert.deepEqual(r.missing, ['b.c']);
  assert.deepEqual(orig, { a: 1, b: { c: 'x' }, list: [1, 2] });
});

test('a delta stays a reference: worked out when used, pinned to the commit and hash, adapted, gone back to', (t) => {
  const dir = tempDir(t, 'pb-delta-');
  mkdirSync(join(dir, 'data', 'users'), { recursive: true });
  mkdirSync(join(dir, 'data', 'deltas'), { recursive: true });
  const file = join(dir, 'data', 'users', 'ada.yaml');
  writeFileSync(file, 'name: Ada\nrole: admin\nnote: hi\n');
  writeFileSync(
    join(dir, 'data', 'deltas', 'guest.yaml'),
    'changes:\n  - {op: set, path: role, value: guest}\n',
  );
  const git = (...a: string[]) => execFileSync('git', a, { cwd: dir, stdio: 'ignore' });
  git('init', '-q');
  git('-c', 'user.email=a@b', '-c', 'user.name=a', 'add', '.');
  git('-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-qm', 'one');
  resetTree();
  resetCatalog();
  const cwd = process.cwd();
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    resetTree();
    resetCatalog();
  });
  const made = run<{ delta: { base: { file: string; commit: string; hash: string } }; value: unknown }>(
    deltaMake,
    { ref: 'users.ada', use: ['guest'], changes: [{ op: 'delete', path: 'note' }] },
    dir,
  );
  assert.equal(made.delta.base.file, 'data/users/ada.yaml');
  assert.match(made.delta.base.commit, /^[0-9a-f]{40}$/);
  assert.deepEqual(made.value, { name: 'Ada', role: 'guest' });
  assert.deepEqual(resolveDeep({ body: made.delta }, { cwd: dir }), { body: { name: 'Ada', role: 'guest' } });
  // Written as a value in a step ({{( … )}}, a space inside each brace so no }} ends it early), it is
  // worked out the same way.
  const spaced = (v: unknown): string =>
    Array.isArray(v)
      ? `[ ${v.map(spaced).join(', ')} ]`
      : v && typeof v === 'object'
        ? `{ ${Object.entries(v)
            .map(([k, x]) => `${JSON.stringify(k)}: ${spaced(x)}`)
            .join(', ')} }`
        : JSON.stringify(v);
  assert.deepEqual(resolve(`{{(${spaced(made.delta)})}}`, { cwd: dir }), { name: 'Ada', role: 'guest' });
  // The original changes: the change shows through; the stale delete is reported, then dropped.
  writeFileSync(file, 'name: Ada Lovelace\nrole: admin\n');
  resetTree();
  resetCatalog();
  assert.deepEqual(resolveDeep(made.delta, { cwd: dir }), { name: 'Ada Lovelace', role: 'guest' });
  const st = run<{ changed: boolean; stale: { path: string }[]; now: { uncommitted?: boolean } }>(
    deltaStatusOp,
    { delta: made.delta },
    dir,
  );
  assert.equal(st.changed, true);
  assert.equal(st.now.uncommitted, true);
  assert.deepEqual(
    st.stale.map((c) => c.path),
    ['note'],
  );
  const adapted = run<{ changes: unknown[]; base: { hash: string } }>(deltaAdapt, { delta: made.delta }, dir);
  assert.equal(adapted.changes.length, 0);
  assert.notEqual(adapted.base.hash, made.delta.base.hash);
  const old = run<{ text: string }>(deltaOriginal, { delta: made.delta }, dir);
  assert.equal(old.text, 'name: Ada\nrole: admin\nnote: hi');
});

test('the payload editor patches only what was touched, in JSON, YAML and XML', (t) => {
  const json = '{\n  "a": 1,\n  "b": {"c": "x"},\n  "d": [1, 2]\n}\n';
  assert.equal(patchText(json, [{ op: 'set', path: 'b.c', value: 'y' }]), json.replace('"x"', '"y"'));
  assert.equal(patchText(json, [{ op: 'delete', path: 'a' }]), '{\n  "b": {"c": "x"},\n  "d": [1, 2]\n}\n');
  assert.equal(patchText(json, [{ op: 'delete', path: 'd' }]), '{\n  "a": 1,\n  "b": {"c": "x"}\n}\n');
  assert.equal(patchText(json, [{ op: 'set', path: 'b.z', value: 2 }]), json.replace('"x"}', '"x", "z": 2}'));
  const yamlText = '# top\nname: "Ada" # who\nage: 3\n';
  assert.equal(
    patchText(yamlText, [
      { op: 'set', path: 'name', value: 'Bo' },
      { op: 'set', path: 'age', value: 4 },
    ]),
    '# top\nname: "Bo" # who\nage: 4\n',
  );
  const xml =
    '<?xml version="1.0"?>\n<!-- top -->\n<Order id="7">\n  <qty>2</qty>\n  <note><![CDATA[a<b]]></note>\n  <empty/>\n</Order>\n';
  assert.deepEqual(readTree(xml), {
    _declaration: 'xml version="1.0"',
    _comment: ' top ',
    Order: { '@id': '7', qty: '2', note: { _cdata: 'a<b' }, empty: '' },
  });
  assert.equal(
    patchText(xml, [
      { op: 'set', path: 'Order.qty', value: 5 },
      { op: 'set', path: 'Order.@id', value: '8' },
      { op: 'set', path: 'Order.price', value: 'a&b' },
      { op: 'delete', path: 'Order.note' },
    ]),
    '<?xml version="1.0"?>\n<!-- top -->\n<Order id="8">\n  <qty>5</qty>\n  <empty/>\n  <price>a&amp;b</price>\n</Order>\n',
  );
  // Through the ops: a file is written back, the tree read from it.
  const dir = tempDir(t, 'pb-payload-');
  const f = join(dir, 'body.xml');
  writeFileSync(f, xml);
  run(
    payloadPatch,
    { file: 'body.xml', changes: [{ op: 'set', path: '_comment', value: ' changed ' }] },
    dir,
  );
  assert.equal(readFileSync(f, 'utf8'), xml.replace(' top ', ' changed '));
  assert.equal(run<{ _comment: string }>(payloadTree, { file: 'body.xml' }, dir)._comment, ' changed ');
  assert.equal(deltaMake.name, 'delta.make');
  assert.equal(deltaStatusOp.name, 'delta.status');
  assert.equal(deltaAdapt.name, 'delta.adapt');
  assert.equal(deltaOriginal.name, 'delta.original');
  assert.equal(payloadTree.name, 'payload.tree');
  assert.equal(payloadPatch.name, 'payload.patch');
});
