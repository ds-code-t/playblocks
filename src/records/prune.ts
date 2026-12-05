// Retention of local run records (Dan, 2026-12-05 02:10, locked): oldest launches first, once
// either limit is passed, 3 days or 2 GB by default (master-block settings keepRunsDays and
// keepRunsSize). The newest launch, the running one and pinned ones (a `pinned` file in the
// launch folder) are never removed. The published dashboard is not touched.
import {
  closeSync,
  existsSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

export interface PruneOptions {
  days?: number;
  /** Bytes, or text such as "2GB", "500 MB". */
  size?: number | string;
  /** The launch running now: never removed. */
  keep?: string;
  now?: number;
  /**
   * How a launch's age is read: from its folder (default, local records), or from the start time
   * written in its launch.json (a published copy, whose files are as new as the last clone).
   */
  age?: 'file' | 'started';
}

export const KEEP_RUNS_DAYS = 3;
export const KEEP_RUNS_SIZE = '2GB';

/** "2GB", "500 MB", "1.5gb" or a number of bytes, as bytes. */
export function parseSize(v: number | string): number {
  if (typeof v === 'number') return v;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(b|kb|mb|gb|tb)?\s*$/i.exec(v);
  if (!m) throw new Error(`"${v}" is not a size (for example 2GB or 500MB)`);
  const unit = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 }[
    (m[2] ?? 'b').toLowerCase() as 'b'
  ];
  return Math.round(Number(m[1]) * unit);
}

function folderSize(dir: string): number {
  let total = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    try {
      total += e.isDirectory() ? folderSize(p) : statSync(p).size;
    } catch {}
  }
  return total;
}

/** Remove old launches from a results folder; returns the ids removed. */
export function pruneRecords(resultsDir: string, opts: PruneOptions = {}): string[] {
  if (!existsSync(resultsDir)) return [];
  const days = opts.days ?? KEEP_RUNS_DAYS;
  const limit = parseSize(opts.size ?? KEEP_RUNS_SIZE);
  const now = opts.now ?? Date.now();
  const launches = readdirSync(resultsDir, { withFileTypes: true })
    .filter(
      (e) =>
        e.isDirectory() && !e.name.startsWith('.') && existsSync(join(resultsDir, e.name, 'launch.json')),
    )
    .map((e) => {
      const dir = join(resultsDir, e.name);
      let at = statSync(join(dir, 'launch.json')).mtimeMs;
      if (opts.age === 'started')
        try {
          const l = JSON.parse(readFileSync(join(dir, 'launch.json'), 'utf8')) as { startedAt?: string };
          const t = l.startedAt ? Date.parse(l.startedAt) : Number.NaN;
          if (!Number.isNaN(t)) at = t;
        } catch {}
      return { id: e.name, dir, at, size: folderSize(dir) };
    })
    .sort((a, b) => a.at - b.at);
  if (launches.length <= 1) return [];
  const newest = launches[launches.length - 1].id;
  const keep = (l: (typeof launches)[number]) =>
    l.id === newest || l.id === opts.keep || existsSync(join(l.dir, 'pinned'));
  let total = launches.reduce((a, l) => a + l.size, 0);
  const removed: string[] = [];
  for (const l of launches) {
    if (keep(l)) continue;
    const old = now - l.at > days * 86_400_000;
    if (!old && total <= limit) continue;
    rmSync(l.dir, { recursive: true, force: true });
    total -= l.size;
    removed.push(l.id);
  }
  return removed;
}

/** Prune once per launch, whichever process gets there first (workers race for a marker file). */
export function pruneOnce(resultsDir: string, launchId: string, opts: PruneOptions = {}): string[] {
  const marker = join(resultsDir, launchId, '.pruned');
  try {
    closeSync(openSync(marker, 'wx'));
  } catch {
    return [];
  }
  return pruneRecords(resultsDir, { ...opts, keep: launchId });
}

/** Pin or unpin a launch so pruning never removes it. */
export function pinLaunch(resultsDir: string, launchId: string, pinned = true): void {
  const f = join(resultsDir, launchId, 'pinned');
  if (pinned) writeFileSync(f, `${new Date().toISOString()}\n`);
  else rmSync(f, { force: true });
}
