// Keeping runs: the root profile's cleanUp setting (profiles/default/profile.ts), run by its
// triggers, pinned runs kept.
import assert from 'node:assert/strict';
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { pinLaunch } from './prune.ts';
import { cleanUp, readCleanUp, ROOT_PROFILE_FILE } from './cleanup.ts';

test("clean-up by the root profile's cleanUp setting: rules, triggers, pinned runs kept", (t) => {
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
  assert.equal(readCleanUp(root).from, 'defaults');
  mkdirSync(join(root, 'profiles', 'default'), { recursive: true });
  writeFileSync(
    join(root, ROOT_PROFILE_FILE),
    "export default profile({ cleanUp: { days: 5, on: ['workbench'] } });\n",
  );
  assert.deepEqual(readCleanUp(root).cleanUp, { days: 5, size: '2GB', on: ['workbench'] });
  // Not one of its triggers: nothing happens.
  assert.equal(cleanUp(root, results, 'dashboard'), undefined);
  // The Workbench opening: `L2` is old and goes; `L1` is pinned and `L3` is new.
  assert.deepEqual(cleanUp(root, results, 'workbench')?.removed, ['L2']);
  // The command runs whatever the triggers say.
  assert.deepEqual(cleanUp(root, results, 'command')?.removed, []);
  writeFileSync(
    join(root, ROOT_PROFILE_FILE),
    "import { profile } from 'playblocks';\nexport default profile({ cleanUp: { on: ['nightly'] } });\n",
  );
  assert.throws(() => readCleanUp(root), /cleanUp.on lists triggers/);
});
