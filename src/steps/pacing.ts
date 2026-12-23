// From pickleball's Java API: throttle(key, time) keeps calls with one key at least that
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
import type { TestInfo } from '@playwright/test';
import {
  currentScope,
  currentTestInfo,
  refuseLeftOver,
  runInScope,
  type Scope,
  step,
} from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { durationMs } from '../lexicon/index.ts';
import { afterEnd, softFail } from './outcome.ts';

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
  const ms = durationMs(gap);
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

const cleanups = new WeakMap<TestInfo, { title: string; fn: () => unknown; from: Scope }[]>();

/**
 * Run fn when the test ends (passed or not), last registered first, each on its own. It reads and saves as
 * it would where it was left: in the group or flow around it, by the settings there.
 */
export function afterTest(title: string, fn: () => unknown): void {
  refuseLeftOver(`the cleanup "${title}"`);
  const ti = currentTestInfo();
  if (!ti) throw new PbError('E_STATE', 'afterTest() is for steps inside a test');
  const list = cleanups.get(ti) ?? [];
  list.push({ title, fn, from: currentScope() });
  cleanups.set(ti, list);
}

const skipped = new WeakSet<TestInfo>();
/** "end the test ... without cleanup": the cleanup steps of this test are skipped. */
export function skipCleanups(): void {
  const ti = currentTestInfo();
  if (ti) skipped.add(ti);
}

/**
 * The fixtures call this at the end of a test: what it left is run, the last left first, also what one of
 * them leaves in its turn. A failing one fails the test and the rest still run; `failed` is told first.
 * Gives back whether there was any.
 */
export async function runAfterTest(ti: TestInfo, failed: () => Promise<void>): Promise<boolean> {
  const any = !!cleanups.get(ti)?.length;
  for (let c = cleanups.get(ti)?.pop(); c; c = cleanups.get(ti)?.pop()) {
    const { title, fn, from } = c;
    if (skipped.has(ti)) {
      await step(`after the test: ${title} (skipped: ended without cleanup)`, () => undefined);
      continue;
    }
    try {
      await afterEnd(() => runInScope(from, () => step(`after the test: ${title}`, fn)));
    } catch (e) {
      softFail(new PbError('E_ASSERT', `cleanup failed: ${title}: ${(e as Error).message}`));
      await failed();
    }
  }
  return any;
}
