// The page a test's failure was on. A line may lead into another browser or tab and be back where it
// was once it has failed, and what runs after a failure (`afterEach`) may change the page, so the page is
// noted and read as the failure happens, with its error; at the test's end the error the test failed with
// says which of them it was, by its words and its place in the test's code: a clean-up may fail in the same
// words on a page of its own. A failure that was tried and passed over is none of the test's errors, so its
// page is not asked for.
import type { Page, TestInfo } from '@playwright/test';
import { own } from '../own/index.ts';
import { recordEvent, saidBy, type When, whenNow } from '../records/index.ts';
import type { FailureRead } from './failurecopy.ts';
import { onNoPage } from './focus.ts';
import { answered, outcome } from './outcome.ts';
import { tabLeft } from './session.ts';
import { later } from '../registry/index.ts';

interface Failed {
  /** What was thrown, asked for its message at the end: causes are added and secrets masked on its way out. */
  error: { message: string; stack?: string };
  /** None where the step was on no page: the one it was given had closed, nothing said which it was on, or it was in an app. */
  page?: Page;
  /** Why it was on none, as the error said it then, or the app it was in. */
  nowhere?: string;
  /** When, and in which step. */
  when: When;
  /** The page as it was read then. */
  read?: FailureRead;
}
const failures = new WeakMap<TestInfo, Failed[]>();
/** A loop that tries again and again fails as often: only the latest are asked for. */
const KEPT = 50;

const firstLine = (s: string): string => s.replace(/\u001b\[[0-9;]*m/g, '').split('\n')[0];

/**
 * Something failed on this page, or in an app over it; the first to say so for an error is the nearest to it.
 * A page that is closed by then is none, and the record says of each step that failed on none that it did,
 * and why.
 */
export function noteFailedPage(
  ti: TestInfo | undefined,
  error: unknown,
  on: Page | undefined,
  app?: string,
): void {
  const says = (error as Failed['error'] | undefined)?.message;
  if (!ti || typeof says !== 'string') return;
  const gone = onNoPage(error) || !!on?.isClosed?.();
  const nowhere = app ? `it was in the "${app}" App` : gone ? firstLine(says) : undefined;
  if (!nowhere && !on) return;
  const was = failures.get(ti) ?? [];
  if (was.some((f) => f.error === error)) return;
  failures.set(
    ti,
    [
      ...was,
      {
        error: error as Failed['error'],
        ...(nowhere ? { nowhere } : { page: on }),
        when: whenNow(),
      },
    ].slice(-KEPT),
  );
  if (nowhere) recordEvent({ type: 'nowhere', why: nowhere });
}

/** The page something failed on; none where it was on none. */
export const pageFailedOn = (ti: TestInfo | undefined, error: unknown): Page | undefined =>
  ti && failures.get(ti)?.find((f) => f.error === error)?.page;

/** Pages held as they were read, of the latest failures: a page of 5,000 elements is some 15 MB. */
const HELD = 2;
/** Failures of a test whose page is read whatever it costs, and the share of its time the others may take. */
const ALWAYS = 3;
const SHARE = 0.1;
const spent = new WeakMap<TestInfo, { since: number; reads: number; ms: number }>();

/**
 * Read the page of a failure as it stands, once for each error, and hold it for the test's end. Not
 * where a word around it answers for the failure (`try`, `or`), nor for a test that goes on failing:
 * after a few, only as long as their reads stay a small share of its time.
 */
export async function holdFailedPage(ti: TestInfo | undefined, error: unknown): Promise<void> {
  const at = ti && failures.get(ti)?.find((f) => f.error === error);
  if (!ti || !at?.page || at.read || answered()) return;
  const cost = spent.get(ti) ?? { since: Date.now(), reads: 0, ms: 0 };
  spent.set(ti, cost);
  if (cost.reads >= ALWAYS && cost.ms > SHARE * (Date.now() - cost.since)) return;
  const t0 = Date.now();
  const { readFailure } = await later(() => import('./failurecopy.ts'));
  const read = await own('keep', () => readFailure(ti, at.page, 'hardFailure')).catch(() => undefined);
  cost.reads++;
  cost.ms += Date.now() - t0;
  holdRead(ti, error, read);
}

/** What was read of the page of a failure, held for the test's end. */
export function holdRead(ti: TestInfo, error: unknown, read: FailureRead | undefined): void {
  const all = failures.get(ti) ?? [];
  const at = read && all.find((f) => f.error === error);
  if (!at) return;
  at.read = read;
  // The first soft failure is what the test failed by where no harder one comes.
  const soft = all.find((f) => f.read?.soft);
  for (const f of all.filter((x) => x.read && x !== soft).slice(0, -HELD)) f.read = undefined;
}

/** What a failed test's files are about. */
interface FailedPages {
  /** The page its first error was on; for an error outside every step the page in focus, else the test's own. */
  page?: Page;
  /** Why the step that failed was not on it, and when: it was on no page, and this is one the test had open. */
  aside?: { why: string; when: When };
  /** What was read of it then. */
  read?: FailureRead;
  /** When the last of its errors was; not told where one was outside every step. */
  at?: string;
  /** Where a check failed softly first: the page the test was stopped on. */
  stopped?: FailureRead;
}

/** The pages a failed test's files are about, by the errors the test failed with. */
export function failedPages(ti: TestInfo, own: Page | undefined): FailedPages {
  const softs = outcome(ti).softs.map((s) => firstLine(s.message));
  const says = (e: TestInfo['errors'][number]) => firstLine(e.message ?? e.value ?? '');
  const of = saidBy(
    ti.errors,
    failures.get(ti) ?? [],
    (e, left) => left.filter((f) => says(e).includes(firstLine(f.error.message))),
    (f) => f.error.stack,
  );
  failures.delete(ti);
  const failed = (e?: TestInfo['errors'][number]) => (e ? of.get(e) : undefined);
  const each = ti.errors.map(failed);
  const [first] = each;
  const hard = failed(ti.errors.find((e) => !softs.some((s) => says(e).includes(s))));
  return {
    page: first?.read?.page ?? [first?.page, tabLeft(ti), own].find((p) => p && !p.isClosed()),
    ...(first?.nowhere ? { aside: { why: first.nowhere, when: first.when } } : {}),
    ...(first?.read ? { read: first.read } : {}),
    at: each.every((f) => f !== undefined)
      ? each
          .map((f) => new Date(f.when.at).toISOString())
          .sort()
          .at(-1)
      : undefined,
    ...(hard?.read && hard !== first ? { stopped: hard.read } : {}),
  };
}
