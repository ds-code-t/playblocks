// The state digest at a test's start and end (principle 15: every test starts clean). Names and
// hashes of the context's cookies and local storage, never values, on the run record: at the start
// what was already there (anything is a carry-over), at the end what the test added, removed or
// changed. Read through Playwright's storageState, from outside the page.
import type { BrowserContext } from '@playwright/test';
import { recordEvent } from '../records/index.ts';
import { diffDigest, digestNames, digestStorageState, type StateDigest } from '../watch/index.ts';

const starts = new WeakMap<BrowserContext, StateDigest>();

async function digestOf(context: BrowserContext): Promise<StateDigest | undefined> {
  const state = await context.storageState().catch(() => undefined);
  return state ? digestStorageState(state) : undefined;
}

/** At the test's start: the digest is kept, and recorded with whether it was clean. */
export async function stateAtStart(context: BrowserContext): Promise<void> {
  const d = await digestOf(context);
  if (!d) return;
  starts.set(context, d);
  const names = digestNames(d);
  recordEvent({
    type: 'state',
    phase: 'start',
    clean: names.length === 0,
    ...(names.length ? { items: names } : {}),
  });
}

/** At the test's end: what changed against the start, by name. */
export async function stateAtEnd(context: BrowserContext): Promise<void> {
  const start = starts.get(context);
  const end = await digestOf(context);
  if (!start || !end) return;
  const d = diffDigest(start, end);
  recordEvent({ type: 'state', phase: 'end', ...d });
}
