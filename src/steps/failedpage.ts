// The page a test's failure was on. A line may lead into another browser or tab and be back where it
// was once it has failed, so the page is noted as the failure happens, with its error; at the test's end
// the error the test failed with says which of them it was. A failure that was tried and passed over is
// none of the test's errors, so its page is not asked for.
import type { Page, TestInfo } from '@playwright/test';
import { outcome } from './outcome.ts';
import { focusedBrowser } from './session.ts';

interface Failed {
  /** What was thrown, asked for its message at the end: causes are added and secrets masked on its way out. */
  error: { message: string };
  page: Page;
}
const failures = new WeakMap<TestInfo, Failed[]>();
/** A loop that tries again and again fails as often: only the latest are asked for. */
const KEPT = 50;

/** Something failed on this page; the first to say so for an error is the nearest to it. */
export function noteFailedPage(ti: TestInfo | undefined, error: unknown, page: Page | undefined): void {
  if (!ti || !page || typeof (error as Failed['error'] | undefined)?.message !== 'string') return;
  const was = failures.get(ti) ?? [];
  if (was.some((f) => f.error === error)) return;
  failures.set(ti, [...was, { error: error as Failed['error'], page }].slice(-KEPT));
}

const firstLine = (s: string): string => s.replace(/\u001b\[[0-9;]*m/g, '').split('\n')[0];

/**
 * The page a failed test's files are about: the one its error was on, the first hard one before a soft
 * one; for an error outside every step the page in focus, else the test's own.
 */
export function failedPage(ti: TestInfo, own: Page | undefined): Page | undefined {
  const softs = outcome(ti).softs.map((s) => firstLine(s.message));
  const errors = ti.errors.map((e) => firstLine(e.message ?? e.value ?? ''));
  const about = errors.find((e) => !softs.some((s) => e.includes(s))) ?? errors[0];
  const noted = (failures.get(ti) ?? []).findLast((f) => about?.includes(firstLine(f.error.message)));
  failures.delete(ti);
  return [noted?.page, focusedBrowser(ti)?.current, own].find((p) => p && !p.isClosed());
}
