// Failures and run conditions (Dan, 2026-12-02).
//
// - A soft check records a failure and the test carries on (Playwright's soft assertions
//   underneath); softly(fn) makes every check inside it soft, and a sentence can start with
//   "softly". A test with only soft failures ends failed, and the report shows each one.
// - Run-condition groups: always(fn) runs whatever happened (cleanup such as logging out);
//   onFailure, onSoftFailure, onHardFailure and onPass run only on that outcome so far.
// - walk(fn): after a hard failure inside it, the following steps are skipped (but still walked
//   and listed as skipped), and only the matching groups run; the failure is reported at the end.
//   Outside walk(), a hard failure stops the test where it happens, as in plain Playwright.
// - attempt(fn) is the try block: it runs what is inside without failing the test, gives back
//   true or false, and keeps the error on its record for later steps to read.
import { AsyncLocalStorage } from 'node:async_hooks';
import { expect, test as base, type TestInfo } from '@playwright/test';
import { data, finishStep, step } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';

interface Outcome {
  soft: number;
  hard?: Error;
  walking: boolean;
}

const outcomes = new WeakMap<object, Outcome>();
const NO_TEST = {};
const softZone = new AsyncLocalStorage<boolean>();
const groupZone = new AsyncLocalStorage<boolean>();

function info(): TestInfo | undefined {
  try {
    return base.info();
  } catch {
    return undefined;
  }
}

export function outcome(): Outcome {
  const k = info() ?? NO_TEST;
  let o = outcomes.get(k);
  if (!o) {
    o = { soft: 0, walking: false };
    outcomes.set(k, o);
  }
  return o;
}

/** True when checks here are soft (inside softly(), or a sentence that starts with "softly"). */
export function isSoft(): boolean {
  return softZone.getStore() === true;
}

/** Record a failed check without stopping the test. */
export function softFail(err: Error): void {
  outcome().soft++;
  recordEvent({ type: 'soft-failure', message: err.message });
  // Playwright marks the test failed and lists the message, and the test carries on.
  expect.soft(false, err.message).toBeTruthy();
}

/** Run checks softly: a failed check is recorded and the steps after it still run. */
export function softly<T>(fn: () => Promise<T>): Promise<T> {
  return softZone.run(true, () => step('softly', fn));
}

/** Whether a step should be skipped now (a hard failure earlier inside walk(), outside a group). */
export function skipping(): boolean {
  const o = outcome();
  return !!o.hard && o.walking && !groupZone.getStore();
}

/** Called by pb() when a step fails hard: inside walk() it is kept, and the next steps skip. */
export function hardFail(err: Error): boolean {
  const o = outcome();
  if (!o.walking || groupZone.getStore()) return false;
  o.hard ??= err;
  return true;
}

/** Run steps so that a hard failure skips (and lists) the rest instead of ending the test at once. */
export async function walk<T>(fn: () => Promise<T>): Promise<T | undefined> {
  const o = outcome();
  const was = o.walking;
  o.walking = true;
  let r: T | undefined;
  try {
    r = await fn();
  } finally {
    o.walking = was;
  }
  if (o.hard && !was) throw o.hard;
  return r;
}

function group<T>(title: string, when: () => boolean, fn: () => Promise<T>): Promise<T | undefined> {
  if (!when()) {
    recordEvent({ type: 'skipped', step: title });
    return Promise.resolve(undefined);
  }
  return groupZone.run(true, () => step(title, fn));
}

/** Runs whatever happened before it (cleanup such as logging out). */
export const always = <T>(fn: () => Promise<T>) => group('always', () => true, fn);
/** Runs when anything failed so far (soft or hard). */
export const onFailure = <T>(fn: () => Promise<T>) =>
  group('on failure', () => outcome().soft > 0 || !!outcome().hard, fn);
/** Runs when only soft failures happened so far. */
export const onSoftFailure = <T>(fn: () => Promise<T>) =>
  group('on soft failure', () => outcome().soft > 0 && !outcome().hard, fn);
/** Runs after a hard failure (inside walk()). */
export const onHardFailure = <T>(fn: () => Promise<T>) =>
  group('on hard failure', () => !!outcome().hard, fn);
/** Runs when nothing has failed so far. */
export const onPass = <T>(fn: () => Promise<T>) =>
  group('on pass', () => outcome().soft === 0 && !outcome().hard, fn);

/**
 * The try block: run what is inside without failing the test. Gives back true or false; with a
 * name, its record ({{name}} is the true or false, {{name.$status}}, {{name.$error.message}}) is
 * kept for later steps. An ignored error does not set a failed status.
 */
export async function attempt(fn: () => Promise<unknown>, opts: { name?: string } = {}): Promise<boolean> {
  let ok = true;
  let error: { message: string; code?: string } | undefined;
  await step(opts.name ? `try ${opts.name}` : 'try', async () => {
    try {
      await groupZone.run(true, fn);
    } catch (e) {
      ok = false;
      error = { message: (e as Error).message, ...(e instanceof PbError ? { code: e.code } : {}) };
      recordEvent({ type: 'attempt-failed', message: error.message });
    }
  });
  if (opts.name)
    finishStep(opts.name, {
      $RETURN: ok,
      $status: ok ? 'passed' : 'failed',
      ...(error ? { $error: error } : {}),
    });
  data.set('$attempt', { ok, ...(error ? { error } : {}) });
  return ok;
}
