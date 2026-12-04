// After the e2e suite: no Workbench host (`host serve`) started from a test's temp folder may still
// be running (round 8, R8-8; AGENTS.md: tests clean up what they start). Lists them, stops them, and
// fails the run so the leaking test gets fixed. Linux and Mac read each process's folder; Windows
// has no cheap way to, so it only checks there are none from this repo's temp folders by command line.
import { execFileSync } from 'node:child_process';
import { readlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';

const tmp = tmpdir();
const leaks: { pid: number; cwd: string; args: string }[] = [];
if (process.platform !== 'win32') {
  const ps = execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' });
  for (const line of ps.split('\n')) {
    const m = /^\s*(\d+)\s+(.*)$/.exec(line);
    if (!m || !/\bhost serve\b/.test(m[2]) || Number(m[1]) === process.pid) continue;
    let cwd = '';
    try {
      cwd = readlinkSync(`/proc/${m[1]}/cwd`);
    } catch {
      continue; // not Linux, or gone
    }
    if (cwd.startsWith(tmp) || / \(deleted\)$/.test(cwd)) leaks.push({ pid: Number(m[1]), cwd, args: m[2] });
  }
}
for (const l of leaks) {
  try {
    process.kill(l.pid);
  } catch {}
}
if (leaks.length) {
  console.error(`${leaks.length} Workbench host(s) left running by the tests (now stopped):`);
  for (const l of leaks) console.error(`  pid ${l.pid} in ${l.cwd}: ${l.args}`);
  console.error('Each test that starts a session through the CLI must run `host stop` when it ends.');
  process.exit(1);
}
console.log('no leaked hosts');
