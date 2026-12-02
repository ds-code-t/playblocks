import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkBoundaries } from './check-boundaries.ts';
import { checkLicenses, licenseAllowed } from './check-licenses.ts';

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
