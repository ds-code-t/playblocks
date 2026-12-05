// Locks and throttling (Dan, voice, 2026-12-04 17:10 to 17:22, locked). One lock block is the only
// special part; what it locks on is ordinary logic. Its key is any value worked out the usual way
// (the host of the current page, the login, a URL matched by a pattern, the machine): everyone who
// works out the same value shares one pool, and a different value gets its own, without anyone
// listing values up front. Pools are shared by every run on the machine by default (parallel
// workers, other runs), and by every machine that shares PLAYBLOCKS_LOCK_DIR (a network folder,
// for tests spread over VDIs).
//
// Its rules: how many at once (slots; 1 is fully exclusive), the gap between entries, a weight (a
// heavy block takes two of the five slots), and, advanced, a longer gap once more than a given
// number of slots are in use. Ready-made uses are ordinary combinations: the shared desktop is a
// lock on the machine, exclusive, held for the whole test; "at most 5 browsers on this VDI" is a
// lock on the machine with 5 slots; a weak QA portal is a lock on its host.
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base } from '@playwright/test';
import { recordEvent } from '../records/index.ts';
import { defineBuiltIn } from '../template/index.ts';
import { PbError } from '../registry/index.ts';

export interface LockOptions {
  /** What it locks on: everyone with the same key shares one pool. */
  key: string;
  /** How many at once (default 1: fully exclusive). */
  slots?: number;
  /** At least this many ms between two entries into the pool. */
  gap?: number;
  /** How many slots this holder takes (default 1). */
  weight?: number;
  /** Advanced: once more than `inUse` slots are taken, entries are this many ms apart instead. */
  slowDown?: { inUse: number; gap: number };
  /** Give up after this many ms of waiting (default 10 minutes). */
  maxWait?: number;
}

/** Where the pools live: PLAYBLOCKS_LOCK_DIR (shared between machines), else this machine's temp. */
export function lockDir(): string {
  return process.env.PLAYBLOCKS_LOCK_DIR ?? join(tmpdir(), 'playblocks-locks');
}

export const poolDir = (key: string): string =>
  join(lockDir(), createHash('sha256').update(key).digest('hex').slice(0, 16));

/** A holder that stopped beating its heart (a crashed worker) no longer counts after this. */
const STALE_MS = 30_000;
const BEAT_MS = 5_000;

interface Holder {
  weight: number;
  key: string;
  host: string;
  pid: number;
  at: number;
}

function mutex<T>(dir: string, fn: () => T): T | undefined {
  const m = join(dir, '.mutex');
  try {
    mkdirSync(m);
  } catch {
    try {
      if (Date.now() - statSync(m).mtimeMs > 10_000) rmSync(m, { recursive: true, force: true });
    } catch {}
    return undefined;
  }
  try {
    return fn();
  } finally {
    rmSync(m, { recursive: true, force: true });
  }
}

function holders(dir: string): { file: string; h: Holder }[] {
  const out: { file: string; h: Holder }[] = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.hold')) continue;
    const file = join(dir, f);
    try {
      if (Date.now() - statSync(file).mtimeMs > STALE_MS) {
        rmSync(file, { force: true });
        continue;
      }
      out.push({ file, h: JSON.parse(readFileSync(file, 'utf8')) as Holder });
    } catch {}
  }
  return out;
}

const lastHere = new Map<string, number>();

export interface Held {
  release(): void;
}

/** Wait for room in the pool, then hold it until release(). */
export async function acquire(o: LockOptions): Promise<Held> {
  if (!o.key) throw new PbError('E_INPUT', 'a lock needs a key: the value it locks on');
  const slots = o.slots ?? 1;
  const weight = o.weight ?? 1;
  if (weight > slots)
    throw new PbError('E_INPUT', `a lock with ${slots} slot(s) cannot take a weight of ${weight}`);
  const dir = poolDir(o.key);
  mkdirSync(dir, { recursive: true });
  const me = join(dir, `${randomUUID()}.hold`);
  const start = Date.now();
  const maxWait = o.maxWait ?? 600_000;
  let waited = false;
  for (;;) {
    const got = mutex(dir, () => {
      const list = holders(dir);
      const used = list.reduce((n, x) => n + x.h.weight, 0);
      if (used + weight > slots) return false;
      let gap = o.gap ?? 0;
      if (o.slowDown && used > o.slowDown.inUse) gap = Math.max(gap, o.slowDown.gap);
      if (gap) {
        // The last entry: from the pool's file (every process), and this process's own memory, in
        // case the file could not be read at that instant (seen on Windows).
        let last = lastHere.get(dir) ?? 0;
        try {
          last = Math.max(last, Number(readFileSync(join(dir, 'last'), 'utf8')) || 0);
        } catch {}
        if (Date.now() - last < gap) return false;
      }
      const h: Holder = { weight, key: o.key, host: hostname(), pid: process.pid, at: Date.now() };
      writeFileSync(me, JSON.stringify(h));
      const now = Date.now();
      lastHere.set(dir, now);
      writeFileSync(join(dir, 'last'), String(now));
      return true;
    });
    if (got) break;
    if (!waited) {
      waited = true;
      recordEvent({ type: 'lock', key: o.key, status: 'waiting' });
    }
    if (Date.now() - start > maxWait)
      throw new PbError(
        'E_TIMEOUT',
        `waited too long for the lock "${o.key}" (${slots} slot${slots === 1 ? '' : 's'})`,
        {
          fix: 'fewer workers, more slots, or a shorter hold',
        },
      );
    await new Promise((r) => setTimeout(r, 50 + Math.random() * 50));
  }
  recordEvent({ type: 'lock', key: o.key, status: 'held', waitedMs: Date.now() - start });
  // Keep the holder alive while it holds (a crashed worker's slot frees itself).
  const beat = setInterval(() => {
    try {
      writeFileSync(me, readFileSync(me, 'utf8'));
    } catch {}
  }, BEAT_MS);
  beat.unref?.();
  let done = false;
  return {
    release() {
      if (done) return;
      done = true;
      clearInterval(beat);
      rmSync(me, { force: true });
      recordEvent({ type: 'lock', key: o.key, status: 'released' });
    },
  };
}

/** The lock block: hold the lock while fn runs. */
export async function lock<T>(o: LockOptions, fn: () => T | Promise<T>): Promise<T> {
  const held = await acquire(o);
  try {
    return await fn();
  } finally {
    held.release();
  }
}

const forTest = new WeakMap<object, Map<string, Held>>();

/** Hold a lock until the test ends (the shared desktop: once a test uses it, it keeps it). */
export async function holdForTest(test: object, o: LockOptions): Promise<void> {
  const m = forTest.get(test) ?? new Map<string, Held>();
  forTest.set(test, m);
  if (m.has(o.key)) return;
  m.set(o.key, await acquire(o));
}

/** The test ended: its locks go. */
export function releaseTestLocks(test: object): void {
  for (const h of forTest.get(test)?.values() ?? []) h.release();
  forTest.delete(test);
}

/** The machine where the action takes place (a remote browser's host, else this machine). */
export function machineName(wsEndpoint?: string): string {
  if (wsEndpoint)
    try {
      return new URL(wsEndpoint).hostname;
    } catch {}
  return hostname();
}

/**
 * $MACHINE (2026-12-04, locked): the machine where the action takes place, read-only. Where the
 * test's browser runs (a remote browser's host, from connectOptions) or, without one, this machine;
 * separate from $SYSTEM, which is where the run started.
 */
defineBuiltIn('MACHINE', 'live', () => {
  let ws: string | undefined;
  try {
    ws = (base.info().project.use as { connectOptions?: { wsEndpoint?: string } }).connectOptions?.wsEndpoint;
  } catch {}
  return { name: machineName(ws), here: hostname() };
});
