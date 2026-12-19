import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, sep } from 'node:path';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { checkBoundaries, sharedUtilitiesPage } from './check-boundaries.ts';
import { unusedExports } from './check-exports.ts';
import { checkLicenses, licenseAllowed } from './check-licenses.ts';
import { testOnlyFile, testOnlyImports, unitTestsNeedingTheBuild } from './check-pack.ts';

const fx = join(import.meta.dirname, 'fixtures');

test('boundary check passes a clean tree', () => {
  assert.deepEqual(checkBoundaries(join(fx, 'boundary-ok')), []);
});

test('boundary check reports internals, undeclared and library->workbench imports', () => {
  const p = checkBoundaries(join(fx, 'boundary-bad'));
  assert.ok(p.some((x) => x.includes('imports internals of "a"')));
  assert.ok(p.some((x) => x.includes('does not declare a dependency on "w"')));
  assert.ok(p.some((x) => x.includes('library module imports workbench module "w"')));
});

test('boundary CLI exits non-zero on a violation', () => {
  const r = spawnSync(process.execPath, [
    join(import.meta.dirname, 'check-boundaries.ts'),
    join(fx, 'boundary-bad'),
  ]);
  assert.equal(r.status, 1);
});

test('export check: an export no other file imports is reported; an index, a lazy import and a type count', () => {
  const found = unusedExports(join(fx, 'exports')).map(
    (u) => `${u.file}: ${u.name}${u.usedInFile ? ' (used in its file)' : ''}`,
  );
  assert.deepEqual(found, [
    'src/a/a.ts: handedToNobody',
    'src/a/a.ts: usedHere (used in its file)',
    'src/a/a.ts: dead',
    'src/a/index.ts: handedToNobody',
  ]);
});

test('license expressions', () => {
  assert.ok(licenseAllowed('MIT'));
  assert.ok(licenseAllowed('(MIT OR Apache-2.0)'));
  assert.ok(licenseAllowed('MIT AND ISC'));
  assert.ok(!licenseAllowed('GPL-3.0'));
  assert.ok(!licenseAllowed('MIT AND LGPL-2.1'));
  assert.ok(!licenseAllowed(undefined));
});

test('license check ignores dev-only packages and fails on copyleft', () => {
  assert.deepEqual(checkLicenses(join(fx, 'license-ok')), []);
  assert.deepEqual(checkLicenses(join(fx, 'license-bad')), ['bad@2.0.0: GPL-3.0-only']);
  const r = spawnSync(process.execPath, [
    join(import.meta.dirname, 'check-licenses.ts'),
    join(fx, 'license-bad'),
  ]);
  assert.equal(r.status, 1);
});

test('package check: test apps, tests, fixtures, examples and scripts are never shipped', () => {
  for (const p of [
    'dist/x/TestApp.exe',
    'examples/consumer/winapp/TestApp.cs',
    'dist/steps/run.test.js',
    'dist/steps/appdialog.e2e.d.ts',
    'dist/driver-windows/fixtures/notepad.uia.json',
    'examples/consumer/README.md',
    'scripts/testkit.ts',
  ])
    assert.ok(testOnlyFile(p), p);
  for (const p of [
    'dist/steps/run.js',
    'dist/steps/run.d.ts',
    'guide/README.md',
    'README.md',
    'package.json',
  ])
    assert.equal(testOnlyFile(p), undefined, p);
});

test('package check: a shipped file importing the test kit, a test or the demo is reported', () => {
  const repo = join('r');
  const file = join(repo, 'src', 'steps', 'apps.ts');
  const text = [
    "import { freshProject } from '../../scripts/testkit.ts';",
    "import { x } from './run.test.ts';",
    "const y = await import('./appdialog.e2e.ts');",
    "import '../../examples/consumer/setup.ts';",
    "import { run } from './run.ts';",
    "import { PbError } from '../registry/index.ts';",
    "import { test } from '@playwright/test';",
    '// a comment naming examples/consumer and scripts/testkit.ts is not an import',
  ].join('\n');
  assert.deepEqual(testOnlyImports(file, text, repo), [
    '../../scripts/testkit.ts',
    './run.test.ts',
    './appdialog.e2e.ts',
    '../../examples/consumer/setup.ts',
  ]);
});

test('package check: a unit test that stands a project up with the built package is reported', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-pack-'));
  try {
    // Written in two halves, so this file does not itself read as a unit test that calls it.
    const call = `const dir = ${'fresh'}${'Project'}(t, { 'package.json': '{}' });\n`;
    writeFileSync(join(dir, 'a.test.ts'), call);
    writeFileSync(join(dir, 'b.e2e.ts'), call);
    writeFileSync(join(dir, 'c.test.ts'), "const line = 'the test kit has freshProject';\n");
    assert.deepEqual(unitTestsNeedingTheBuild(dir), [join(dir, 'a.test.ts')]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a shared utility is the one place its job is done, and its page is current', (t) => {
  const src = mkdtempSync(join(tmpdir(), 'pb-shared-'));
  t.after(() => rmSync(src, { recursive: true, force: true }));
  const mod = (name: string, body: string) => {
    mkdirSync(join(src, name), { recursive: true });
    writeFileSync(join(src, name, 'index.ts'), body);
  };
  writeFileSync(
    join(src, 'modules.json'),
    JSON.stringify({
      paths: { side: 'library', deps: [], shared: { about: 'Paths.', copies: ["replaceAll('\\\\', '/')"] } },
      a: { side: 'library', deps: [] },
    }),
  );
  mod('paths', "export function toPosix(p: string) { return p.replaceAll('\\\\', '/'); }\n");
  mod('a', "export const f = (p: string) => p.replaceAll('\\\\', '/');\n");
  assert.deepEqual(checkBoundaries(src), [
    `a${sep}index.ts: does by hand what the shared utility "paths" does (replaceAll('\\\\', '/')); use paths/index.ts`,
  ]);
  assert.match(sharedUtilitiesPage(src), /## `paths`[\s\S]*Public names: `toPosix`/);
  const repo = join(import.meta.dirname, '..');
  assert.equal(
    readFileSync(join(repo, 'docs', 'reference', 'shared-utilities.md'), 'utf8'),
    sharedUtilitiesPage(join(repo, 'src')),
    'docs/reference/shared-utilities.md: run npm run backbone',
  );
});
