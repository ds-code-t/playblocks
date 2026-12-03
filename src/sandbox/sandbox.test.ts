import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  cleanSandboxes,
  createSandbox,
  deleteSandboxFile,
  diffSandbox,
  dropSandbox,
  listSandboxes,
  materialise,
  promoteSandbox,
  readSandboxFile,
  writeSandboxFile,
} from './index.ts';

test('a sandbox changes nothing in the project until promoted, and refuses conflicts', (t) => {
  const dir = tempDir(t, 'pb-sandbox-');
  writeFileSync(join(dir, 'a.spec.ts'), 'old a\n');
  writeFileSync(join(dir, 'b.spec.ts'), 'old b\n');
  createSandbox(dir, 'try-fix', { owner: 'agent' });
  writeSandboxFile(dir, 'try-fix', 'a.spec.ts', 'new a\n');
  writeSandboxFile(dir, 'try-fix', 'data/new.yaml', 'x: 1\n');
  deleteSandboxFile(dir, 'try-fix', 'b.spec.ts');
  assert.equal(readFileSync(join(dir, 'a.spec.ts'), 'utf8'), 'old a\n');
  assert.equal(readSandboxFile(dir, 'try-fix', 'a.spec.ts'), 'new a\n');
  assert.equal(readSandboxFile(dir, 'try-fix', 'b.spec.ts'), undefined);
  assert.deepEqual(
    diffSandbox(dir, 'try-fix').map((c) => `${c.change} ${c.path}${c.projectMoved ? ' !' : ''}`),
    ['update a.spec.ts', 'delete b.spec.ts', 'add data/new.yaml'],
  );
  const tree = materialise(dir, 'try-fix');
  assert.equal(readFileSync(join(tree, 'a.spec.ts'), 'utf8'), 'new a\n');
  assert.ok(!existsSync(join(tree, 'b.spec.ts')));
  // The project moved under the sandbox: promote refuses, then forced it overwrites.
  writeFileSync(join(dir, 'a.spec.ts'), 'someone else\n');
  assert.throws(() => promoteSandbox(dir, 'try-fix'), /changed a\.spec\.ts since/);
  promoteSandbox(dir, 'try-fix', { force: true });
  assert.equal(readFileSync(join(dir, 'a.spec.ts'), 'utf8'), 'new a\n');
  assert.ok(!existsSync(join(dir, 'b.spec.ts')));
  assert.equal(readFileSync(join(dir, 'data/new.yaml'), 'utf8'), 'x: 1\n');
  assert.throws(() => writeSandboxFile(dir, 'try-fix', '../outside.txt', 'x'), /not a project file/);
  assert.throws(() => writeSandboxFile(dir, 'try-fix', '.playblocks/x', 'x'), /not a project file/);
  // Expiry.
  createSandbox(dir, 'old', { ttlHours: 0 });
  assert.deepEqual(cleanSandboxes(dir), ['old']);
  assert.deepEqual(
    listSandboxes(dir).map((s) => s.name),
    ['try-fix'],
  );
  dropSandbox(dir, 'try-fix');
  assert.deepEqual(listSandboxes(dir), []);
});
