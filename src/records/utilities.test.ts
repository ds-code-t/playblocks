// The utilities block's clean-up rules (batch 7, D5 10, G122): read from the block pb_settings/utilities.ts (G155),
// run by its triggers, pinned runs kept, the master block's old settings only as a fallback.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { pinLaunch } from './prune.ts';
import { cleanUp, migrateUtilities, OLD_UTILITIES_FILE, readUtilities, UTILITIES_FILE } from './utilities.ts';

test('clean-up on the utilities block: rules, triggers, pinned runs kept, the old settings as fallback', (t) => {
  const root = tempDir(t, 'pb-utils-');
  const results = join(root, 'playblocks-results');
  const old = Date.now() / 1000 - 10 * 86400;
  for (const id of ['L1', 'L2', 'L3']) {
    mkdirSync(join(results, id), { recursive: true });
    writeFileSync(join(results, id, 'launch.json'), '{}');
    // Launch ids sort by time; the newest is always kept.
    if (id !== 'L3') utimesSync(join(results, id, 'launch.json'), old, old);
    else writeFileSync(join(results, id, 'x'), '');
  }
  pinLaunch(results, 'L1');
  assert.equal(readUtilities(root).from, 'defaults');
  assert.equal(readUtilities(root, { days: 9 }).from, 'master (deprecated)');
  mkdirSync(join(root, 'pb_settings'), { recursive: true });
  // The old YAML file is still read, and migrated into the block file (G155).
  writeFileSync(join(root, OLD_UTILITIES_FILE), 'cleanUp:\n  days: 5\n  on: [workbench]\n');
  assert.deepEqual(readUtilities(root).cleanUp, { days: 5, size: '2GB', on: ['workbench'] });
  assert.equal(migrateUtilities(root), `${OLD_UTILITIES_FILE} -> ${UTILITIES_FILE}`);
  assert.ok(!existsSync(join(root, OLD_UTILITIES_FILE)));
  assert.match(readFileSync(join(root, UTILITIES_FILE), 'utf8'), /export default utilities\(\{/);
  assert.deepEqual(readUtilities(root).cleanUp, { days: 5, size: '2GB', on: ['workbench'] });
  // Not one of its triggers: nothing happens.
  assert.equal(cleanUp(root, results, 'dashboard'), undefined);
  // The Workbench opening: L2 is old and goes; L1 is pinned and L3 is new.
  assert.deepEqual(cleanUp(root, results, 'workbench')?.removed, ['L2']);
  // The command runs whatever the triggers say.
  assert.deepEqual(cleanUp(root, results, 'command')?.removed, []);
  writeFileSync(
    join(root, UTILITIES_FILE),
    "import { utilities } from 'playblocks';\nexport default utilities({ cleanUp: { on: ['nightly'] } });\n",
  );
  assert.throws(() => readUtilities(root), /cleanUp.on lists triggers/);
});
