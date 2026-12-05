// Runs a test command and fails if it left new pb-* folders in the temp folder (round 9, R9-11:
// unit tests left pb-make-*, pb-settings-*, pb-desktop-* and pb-px-* behind). Tests make temp
// folders with tempDir(t, prefix) from scripts/testkit.ts, which removes them when the test ends.
// Usage: node scripts/check-temp.ts -- <command> [args...]
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ours = () => new Set(readdirSync(tmpdir()).filter((n) => n.startsWith('pb-')));
// Lock pools (R12-5): a pool goes when its last holder leaves, or, with a gap to keep, after ten
// idle minutes; new ones left behind are reported (not failed: a gap pool may wait its ten minutes).
const pools = () => {
  try {
    return new Set(readdirSync(join(tmpdir(), 'playblocks-locks')));
  } catch {
    return new Set<string>();
  }
};
const poolsBefore = pools();
const at = process.argv.indexOf('--');
const [cmd, ...args] = process.argv.slice(at + 1);
if (at < 0 || !cmd) {
  console.error('usage: node scripts/check-temp.ts -- <command> [args...]');
  process.exit(2);
}
const before = ours();
const r = spawnSync(cmd === 'node' ? process.execPath : cmd, args, { stdio: 'inherit' });
const left = [...ours()].filter((n) => !before.has(n)).sort();
const leftPools = [...pools()].filter((n) => !poolsBefore.has(n));
if (leftPools.length)
  console.error(
    `note: ${leftPools.length} lock pool(s) left in ${join(tmpdir(), 'playblocks-locks')} (removed after ten idle minutes): ${leftPools.join(', ')}`,
  );
if (left.length) {
  console.error(`${left.length} temp folder(s) left by the tests in ${tmpdir()}:`);
  for (const n of left) console.error(`  ${n}`);
  console.error('Make temp folders with tempDir(t, prefix) from scripts/testkit.ts so they are removed.');
  console.error(
    '(Another test run at the same time can also leave folders here; run again alone to be sure.)',
  );
  process.exit(r.status || 1);
}
process.exit(r.status ?? 1);
