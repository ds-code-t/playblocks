import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkBoundaries } from './check-boundaries.ts';
import { checkLicenses, licenseAllowed } from './check-licenses.ts';
import { testOnlyFile, testOnlyImports } from './check-pack.ts';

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
