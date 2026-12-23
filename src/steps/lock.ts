// Locks and throttling. One lock block is the only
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
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { asHere, currentTestInfo } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { defineBuiltIn, hasReference, resolveAsync } from '../template/index.ts';
import { PbError } from '../registry/index.ts';

export interface LockOptions {
  /** What it locks on: everyone with the same key shares one pool. A template is worked out first ({{$PAGE.host}}). */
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

/**
 * The pool's last entry: 0 when there is none, or when the file holds anything
 * but a time (a crash mid-write, a partial copy): the next entry replaces it.
 * Only an error reading the file (a transient lock on Windows) answers undefined: wait a moment
 * and try again; acquire gives up on that after a few seconds and names the file.
 */
function lastEntry(dir: string): number | undefined {
  let text: string;
  try {
    text = readFileSync(join(dir, 'last'), 'utf8');
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ENOENT' ? 0 : undefined;
  }
  const n = Number(text.trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Write a file whole or not at all (a temp file renamed over it). */
function writeAtomic(file: string, text: string): void {
  const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
  writeFileSync(tmp, text);
  try {
    renameSync(tmp, file);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  }
}

// Pools nobody has used for a while are removed: checked at most once a minute.
const POOL_IDLE_MS = 10 * 60_000;
let swept = 0;
function sweepPools(): void {
  if (Date.now() - swept < 60_000) return;
  swept = Date.now();
  let names: string[];
  try {
    names = readdirSync(lockDir());
  } catch {
    return;
  }
  for (const n of names) {
    const d = join(lockDir(), n);
    try {
      const files = readdirSync(d);
      if (files.some((f) => f.endsWith('.hold') || f === '.mutex')) continue;
      const newest = Math.max(statSync(d).mtimeMs, ...files.map((f) => statSync(join(d, f)).mtimeMs));
      if (Date.now() - newest > POOL_IDLE_MS) rmSync(d, { recursive: true, force: true });
    } catch {}
  }
}

interface Held {
  /** When this holder entered the pool (the moment the gap is kept from). */
  readonly enteredAt: number;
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
  sweepPools();
  const me = join(dir, `${randomUUID()}.hold`);
  const start = Date.now();
  const maxWait = o.maxWait ?? 600_000;
  let waited = false;
  let enteredAt = 0;
  // Since when the pool's last-entry file could not be read: a few seconds of that is an
  // error naming the file, not ten minutes of waiting.
  let unreadableSince = 0;
  for (;;) {
    // The pool may have been removed while we waited (its last holder left): make it again.
    mkdirSync(dir, { recursive: true });
    // How long to wait before looking again: until the gap ends, when that is what holds us back.
    let wake = 0;
    const got = mutex(dir, () => {
      const list = holders(dir);
      const used = list.reduce((n, x) => n + x.h.weight, 0);
      if (used + weight > slots) return false;
      let gap = o.gap ?? 0;
      if (o.slowDown && used > o.slowDown.inUse) gap = Math.max(gap, o.slowDown.gap);
      if (gap) {
        // The last entry: from the pool's file (every process), and this process's own memory.
        const fromFile = lastEntry(dir);
        if (fromFile === undefined) {
          unreadableSince ||= Date.now();
          return false;
        }
        unreadableSince = 0;
        const last = Math.max(lastHere.get(dir) ?? 0, fromFile);
        const left = last + gap - Date.now();
        if (left > 0) {
          wake = left;
          return false;
        }
      }
      const h: Holder = { weight, key: o.key, host: hostname(), pid: process.pid, at: Date.now() };
      writeFileSync(me, JSON.stringify(h));
      // The entry is stamped once, here: the gap is kept between entries, and the holder is
      // told when it entered. A failure after the hold was written takes the hold back.
      try {
        const now = Date.now();
        writeAtomic(join(dir, 'last'), String(now));
        lastHere.set(dir, now);
        enteredAt = now;
      } catch (e) {
        rmSync(me, { force: true });
        throw e;
      }
      return true;
    });
    if (got) break;
    if (!waited) {
      waited = true;
      recordEvent({ type: 'lock', key: o.key, status: 'waiting' });
    }
    // An unreadable last entry is the reason when the wait runs out with it still unreadable
    // (on a slow machine the plain time-out came first and named no file).
    if (
      unreadableSince &&
      (Date.now() - unreadableSince > Math.min(5000, maxWait) || Date.now() - start > maxWait)
    )
      throw new PbError(
        'E_STATE',
        `the lock "${o.key}" cannot read its pool's last entry: ${join(dir, 'last')}`,
        {
          possibleCause:
            'this may be because the file cannot be read (permissions, or another program holds it); deleting it is safe',
        },
      );
    if (Date.now() - start > maxWait)
      throw new PbError(
        'E_TIMEOUT',
        `waited too long for the lock "${o.key}" (${slots} slot${slots === 1 ? '' : 's'})`,
        {
          possibleCause:
            'this may be because more workers wait for the lock than it has slots, or a holder keeps it long',
        },
      );
    // Woken when the gap ends (a few ms spread, so waiters in other processes do not collide);
    // otherwise looked at again soon, for a slot to free.
    await new Promise((r) => setTimeout(r, wake ? wake + Math.random() * 5 : 20 + Math.random() * 30));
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
    enteredAt,
    release() {
      if (done) return;
      done = true;
      clearInterval(beat);
      rmSync(me, { force: true });
      // The last one out removes the pool, unless a gap still has to be kept from its
      // last entry (then it goes with the next sweep).
      if (!o.gap && !o.slowDown)
        mutex(dir, () => {
          if (!holders(dir).length) rmSync(dir, { recursive: true, force: true });
        });
      recordEvent({ type: 'lock', key: o.key, status: 'released' });
    },
  };
}

/** The lock block: hold the lock while fn runs; fn is told when it entered. */
export function lock<T>(o: LockOptions, fn: (entry: { enteredAt: number }) => T | Promise<T>): Promise<T> {
  return asHere('the lock block', async (still) => {
    const key = hasReference(o.key) ? String(await resolveAsync(o.key)) : o.key;
    const held = await acquire({ ...o, key });
    try {
      // Its turn may come once its test is over.
      still();
      return await fn({ enteredAt: held.enteredAt });
    } finally {
      held.release();
    }
  });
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
 * $MACHINE: the machine where the action takes place now, read-only, in the same shape as
 * $INITIATOR (name, os, ip, screens, scaling, session). The focused app's machine, else the machine
 * the test's browsers run on, else this computer. `here` is true when that is the initiator.
 */
let machineNow: () => Record<string, unknown> | undefined = () => undefined;
export function useMachineNow(fn: () => Record<string, unknown> | undefined): void {
  machineNow = fn;
}
defineBuiltIn(
  'MACHINE',
  'live',
  () => {
    const m = machineNow();
    if (m) return { ...m, here: false };
    const use = currentTestInfo()?.project.use as { connectOptions?: { wsEndpoint?: string } } | undefined;
    const ws = use?.connectOptions?.wsEndpoint;
    if (ws && !/^wss?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(ws))
      return { name: machineName(ws), here: false };
    let own: Record<string, unknown> = {};
    try {
      own = JSON.parse(process.env.PLAYBLOCKS_INITIATOR_FACTS ?? '{}');
    } catch {}
    return { ...own, name: (own.name as string) ?? hostname(), here: true };
  },
  {
    example: 'name',
    about:
      'The machine where the action takes place now, in the same shape as $INITIATOR (name, os, ip, screens, scaling, session); here is true when that is the initiator.',
  },
);
