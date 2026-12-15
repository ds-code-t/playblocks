// After the e2e suite: no session host (`host serve`) started by a test may still be running
// (AGENTS.md: tests clean up what they start). Lists them, stops them, and fails the run so the
// leaking test gets fixed. Linux reads each host's folder: a host in the temp folder is a test's.
// Windows cannot read another process's folder, so it reads the program each host runs: the copy
// of the package in a test project under the temp folder, or this repository's own CLI, which the
// tests call in-process.
import { execFileSync } from 'node:child_process';
import { readlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const tmp = tmpdir();
const leaks: { pid: number; cwd: string; args: string }[] = [];
if (process.platform === 'win32') {
  const json = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      'Get-CimInstance Win32_Process -Filter "Name=\'node.exe\'" | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress',
    ],
    { encoding: 'utf8', windowsHide: true },
  ).trim();
  const rows = (json ? [JSON.parse(json)].flat() : []) as { ProcessId: number; CommandLine: string | null }[];
  const low = (p: string) => p.toLowerCase().replaceAll('/', '\\');
  const ours = [low(tmp) + '\\', low(join(resolve(import.meta.dirname, '..'), 'src', 'cli', 'bin.ts'))];
  for (const r of rows) {
    const args = r.CommandLine ?? '';
    if (!/\bhost serve\b/.test(args) || r.ProcessId === process.pid) continue;
    if (ours.some((o) => low(args).includes(o)))
      leaks.push({ pid: r.ProcessId, cwd: '(not readable on Windows)', args });
  }
} else {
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
    // On Windows the host's browsers go with it (/T), as they do when its process group ends elsewhere.
    if (process.platform === 'win32')
      execFileSync('taskkill', ['/PID', String(l.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else process.kill(l.pid);
  } catch {}
}
if (leaks.length) {
  console.error(`${leaks.length} session host(s) left running by the tests (now stopped):`);
  for (const l of leaks) console.error(`  pid ${l.pid} in ${l.cwd}: ${l.args}`);
  console.error('Each test that starts a session through the CLI must run `host stop` when it ends.');
  process.exit(1);
}
console.log('no leaked hosts');
