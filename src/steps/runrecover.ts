// Crash-safe publishing (Dan, voice, 2026-12-06 13:06, locked; batch 2): the dashboard's records
// and the ledger's entries are written to local files as they happen. A run that died before its
// end (killed, a power cut, a crashed machine) is found by the next run on that machine, marked
// interrupted, its ledger file closed, and published where the master block says to publish.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { closeLedgerFile, LEDGER_DIR } from './ledger.ts';
import { runSettings } from './settings.ts';

/** Whether a process is still running (on this machine). */
export function alive(pid: number | undefined): boolean {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Launches on this machine that never ended and whose process is gone. */
export function interruptedLaunches(results: string, current?: string): string[] {
  if (!existsSync(results)) return [];
  const me = process.env.PLAYBLOCKS_INITIATOR ?? hostname();
  const out: string[] = [];
  for (const d of readdirSync(results, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name === current || d.name.startsWith('.')) continue;
    const f = join(results, d.name, 'launch.json');
    if (!existsSync(f)) continue;
    try {
      const l = JSON.parse(readFileSync(f, 'utf8'));
      if (l.endedAt || l.interrupted) continue;
      if (l.initiator?.host && l.initiator.host !== me) continue;
      if (alive(l.pid)) continue;
      out.push(d.name);
    } catch {}
  }
  return out;
}

/** Close and publish what earlier runs on this machine left open. Never throws. */
export async function recoverInterrupted(results: string, root: string, current: string): Promise<string[]> {
  const ids = interruptedLaunches(results, current);
  for (const id of ids) {
    const f = join(results, id, 'launch.json');
    try {
      const l = JSON.parse(readFileSync(f, 'utf8'));
      l.interrupted = true;
      l.status = 'interrupted';
      // When it last wrote anything: the closest to when it died.
      let last = statSync(f).mtimeMs;
      for (const e of readdirSync(join(results, id), { withFileTypes: true }))
        if (e.isDirectory()) last = Math.max(last, statSync(join(results, id, e.name)).mtimeMs);
      l.endedAt = new Date(last).toISOString();
      writeFileSync(f, JSON.stringify(l, null, 1));
    } catch {}
    closeLedgerFile(root, id, true);
  }
  // Ledger files of runs that died before their records folder existed.
  const open = join(root, LEDGER_DIR, 'open');
  if (existsSync(open))
    for (const f of readdirSync(open).filter((x) => x.endsWith('.jsonl'))) {
      const id = f.slice(0, -6);
      if (id !== current && !existsSync(join(results, id, 'launch.json'))) {
        const age = Date.now() - statSync(join(open, f)).mtimeMs;
        if (age > 6 * 3.6e6) closeLedgerFile(root, id, true);
      }
    }
  if (!ids.length) return ids;
  const pub = runSettings(root, 'launch').publish;
  const to = typeof pub === 'string' ? pub : pub?.to;
  if (to && to !== 'off') {
    const args = ['dashboard', 'publish', '--to', to, '--launch', ids.join(',')];
    const token = typeof pub === 'object' ? pub.token : undefined;
    if (token) args.push('--token', token);
    await runCliQuiet(args, root, results);
  }
  return ids;
}

const CLI_BIN = join(dirname(import.meta.filename), '..', 'cli', `bin${import.meta.filename.slice(-3)}`);

function runCliQuiet(args: string[], cwd: string, results: string): Promise<void> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [CLI_BIN, ...args], {
      cwd,
      env: { ...process.env, PLAYBLOCKS_RESULTS_DIR: results },
      stdio: 'ignore',
    });
    child.on('error', () => done());
    child.on('close', () => done());
  });
}
