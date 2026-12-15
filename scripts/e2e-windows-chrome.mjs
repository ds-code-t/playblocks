#!/usr/bin/env node
// Windows + Chrome end-to-end tests at the stable worker count for this machine.
//
// Most files run together at concurrency 8. Two files run afterwards, one at a time:
// the consumer demo (its faint-button check fails when the other browser files are also
// running) and the real Notepad file (one Notepad window, shared with the demo).
// Firefox tests are skipped by name. WebKit is not started. At the end, as `npm run test:e2e`
// does, scripts/check-leaks.ts fails the run on a session host a test left running (it runs
// after a failed phase too, so a leak is never hidden by an earlier failure).
//
//   node scripts/e2e-windows-chrome.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();

const SERIAL = [
  join(ROOT, 'src', 'config', 'consumer.e2e.ts'),
  join(ROOT, 'src', 'driver-windows', 'notepad.e2e.ts'),
];

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.e2e.ts')) out.push(p);
  }
}

const all = [];
walk(join(ROOT, 'src'), all);
const serial = SERIAL.filter((p) => all.includes(p));
const missing = SERIAL.filter((p) => !all.includes(p));
if (missing.length) {
  console.error(`e2e-windows-chrome: missing ${missing.join(', ')}`);
  process.exit(1);
}
const parallel = all.filter((p) => !serial.includes(p));

function run(files, concurrency) {
  return (
    spawnSync(
      process.execPath,
      [
        '--test',
        `--test-concurrency=${concurrency}`,
        '--test-force-exit',
        '--test-timeout=300000',
        '--test-skip-pattern',
        'firefox',
        ...files,
      ],
      { cwd: ROOT, stdio: 'inherit' },
    ).status ?? 1
  );
}

function leaks() {
  return (
    spawnSync(process.execPath, [join(ROOT, 'scripts', 'check-leaks.ts')], { cwd: ROOT, stdio: 'inherit' })
      .status ?? 1
  );
}

console.log(
  `e2e-windows-chrome: ${parallel.length} files at concurrency 8, then ${serial.length} files one at a time`,
);
// Paths relative to the repo root: the absolute form overflows the Windows command line.
const rel = (p) => relative(ROOT, p);
let status = run(parallel.map(rel), 8);
if (status === 0) status = run(serial.map(rel), 1);
const leaked = leaks();
process.exit(status || leaked);
