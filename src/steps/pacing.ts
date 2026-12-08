// From pickleball's Java API (Phase 52): throttle(key, time) keeps calls with one key at least that
// far apart across every worker (for rate-limited services), and afterTest(fn) registers cleanup
// from inside a step or flow that runs when the test ends, whatever happened.
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { test as base, type TestInfo } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { durationMs } from '../template/index.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Wait until at least `gap` has passed since the last throttle with this key, in any worker of
 * the run; gives back how long it waited (ms).
 */
export async function throttle(key: string, gap: number | string, cwd = process.cwd()): Promise<number> {
  if (!/^[\w.-]+$/.test(key))
    throw new PbError('E_INPUT', `bad throttle key "${key}"`, {
      possibleCause: 'the throttle key may hold other characters (only letters, digits, . _ and - are kept)',
    });
  const ms = typeof gap === 'number' ? gap : durationMs(gap);
  const dir = join(cwd, '.playblocks', 'throttle');
  mkdirSync(dir, { recursive: true });
  const lock = join(dir, `${key}.lock`);
  const stamp = join(dir, `${key}.last`);
  const t0 = Date.now();
  // One holder at a time: an exclusive lock file (a stale one, over a minute old, is taken over).
  for (;;) {
    try {
      closeSync(openSync(lock, 'wx'));
      break;
    } catch {
      if (existsSync(lock) && Date.now() - statSync(lock).mtimeMs > 60_000) rmSync(lock, { force: true });
      await sleep(20);
    }
  }
  try {
    const last = existsSync(stamp) ? Number(readFileSync(stamp, 'utf8')) : 0;
    const wait = last + ms - Date.now();
    if (wait > 0) await sleep(wait);
    writeFileSync(stamp, String(Date.now()));
  } finally {
    rmSync(lock, { force: true });
  }
  return Date.now() - t0;
}

const cleanups = new WeakMap<TestInfo, { title: string; fn: () => unknown }[]>();

function info(): TestInfo | undefined {
  try {
    return base.info();
  } catch {
    return undefined;
  }
}

/** Run fn when the test ends (passed or not), last registered first, each on its own. */
export function afterTest(title: string, fn: () => unknown): void {
  const ti = info();
  if (!ti) throw new PbError('E_STATE', 'afterTest() is for steps inside a test');
  const list = cleanups.get(ti) ?? [];
  list.push({ title, fn });
  cleanups.set(ti, list);
}

const skipped = new WeakSet<TestInfo>();
/** "end the test ... without cleanup": the cleanup steps of this test are skipped. */
export function skipCleanups(): void {
  const ti = info();
  if (ti) skipped.add(ti);
}

/** The fixture calls this at the end of a test; a failing cleanup is reported, the rest still run. */
export async function runAfterTest(ti: TestInfo): Promise<void> {
  const list = cleanups.get(ti) ?? [];
  cleanups.delete(ti);
  if (skipped.has(ti)) {
    for (const c of list)
      await base.step(`after the test: ${c.title} (skipped: ended without cleanup)`, async () => {});
    return;
  }
  const errors: string[] = [];
  for (const c of list.reverse()) {
    try {
      await base.step(`after the test: ${c.title}`, async () => {
        await c.fn();
      });
    } catch (e) {
      errors.push(`${c.title}: ${(e as Error).message}`);
    }
  }
  if (errors.length) throw new PbError('E_ASSERT', `cleanup failed: ${errors.join('; ')}`);
}
