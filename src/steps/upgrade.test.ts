// The upgrade check: its own command, never part of a plain run.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { upgradeCheckOp } from './ops.ts';
import { currentPrints, definitionChanges, readBaseline, upgradeCheck, writeBaseline } from './upgrade.ts';

test('the first check records the baseline; a later one lists what changed and the tests that use it', async (t) => {
  assert.equal(upgradeCheckOp.name, 'upgrade.check');
  assert.ok(upgradeCheckOp.tags.on.includes('mcp') && upgradeCheckOp.tags.on.includes('cli'));
  const cwd = tempDir(t, 'pb-upgrade-');
  const put = (f: string, text: string) => {
    mkdirSync(join(cwd, f, '..'), { recursive: true });
    writeFileSync(join(cwd, f), text);
  };
  put('tests/pay.spec.ts', 'await pb(\'click the "Pay" Button\');\n');
  put('tests/pick.spec.ts', 'await pb(\'select "Spain" in the "Country" Dropdown\');\n');
  put('tests/other.spec.ts', 'await pb(\'navigate to "/"\');\n');
  const first = await upgradeCheck(cwd, { run: false });
  assert.equal(first.first, true);
  assert.ok(readBaseline(cwd)?.definitions['type:button']);
  // Nothing changed: nothing to rerun.
  const same = await upgradeCheck(cwd, { run: false });
  assert.deepEqual([same.first, same.changes.length, same.tests.length], [false, 0, 0]);
  // As if the installed version changed Button and Dropdown, and dropped a type.
  const prints = currentPrints();
  writeBaseline(cwd, {
    version: '0.0.0-old',
    checkedAt: '2026-01-01T00:00:00Z',
    definitions: { ...prints, 'type:button': 'old', 'type:dropdown': 'old', 'type:gone': 'x' },
  });
  const ran: string[][] = [];
  const r = await upgradeCheck(cwd, {
    runTests: async (files) => {
      ran.push(files);
      return { passed: files.length, failed: 0, skipped: 0, failures: [] };
    },
  });
  assert.equal(r.from, '0.0.0-old');
  assert.deepEqual(
    r.changes.map((c) => `${c.type} ${c.change}`),
    ['button changed', 'dropdown changed', 'gone removed'],
  );
  assert.deepEqual(r.tests.map((x) => x.file).sort(), ['tests/pay.spec.ts', 'tests/pick.spec.ts']);
  assert.deepEqual(ran, [r.tests.map((x) => x.file)]);
  assert.equal(readBaseline(cwd)?.version, r.to);
});

test('a change says what the log of changes says of its type', () => {
  const log = [{ version: '1.2.0', type: 'dropdown', change: 'its searchable variant' }];
  const [button, dropdown] = definitionChanges(
    { 'type:button': 'a', 'type:dropdown': 'a' },
    { 'type:button': 'b', 'type:dropdown': 'b' },
    log,
  );
  assert.deepEqual([button.notes, dropdown.notes], [[], ['1.2.0: its searchable variant']]);
});

test('a failed rerun keeps the baseline, so the next check lists the same changes', async (t) => {
  const cwd = tempDir(t, 'pb-upgrade2-');
  mkdirSync(join(cwd, 'tests'), { recursive: true });
  writeFileSync(join(cwd, 'tests/a.spec.ts'), 'pb(\'click the "Go" Button\')');
  writeBaseline(cwd, {
    version: 'old',
    checkedAt: 'x',
    definitions: { ...currentPrints(), 'type:button': 'old' },
  });
  const r = await upgradeCheck(cwd, {
    runTests: async () => ({ passed: 0, failed: 1, skipped: 0, failures: ['a'] }),
  });
  assert.equal(r.baseline, undefined);
  assert.match(r.warnings.join('\n'), /1 of the rerun tests failed: the change may be the cause/);
  assert.equal(readBaseline(cwd)?.version, 'old');
  assert.deepEqual(definitionChanges({ a: '1' }, { a: '1' }), []);
});
