// Per-phrase counters in a saved test's record: the change in Chrome's nodes,
// listeners, documents and heap across each phrase, on the phrase event. Read only when the log is
// deep or trace (the Workbench's default): a plain run at the normal depth opens no
// DevTools session for this. Chromium only; another browser records none.
import type { CDPSession, Page } from '@playwright/test';
import { openSession, own } from '../own/index.ts';
import { counterDelta, readSample, type StepCounters } from '../watch/index.ts';
import { currentSettings, timelineOf } from '../settings/index.ts';

const sessions = new WeakMap<Page, { client: CDPSession; ready: { on: boolean } }>();

async function clientOf(page: Page): Promise<{ client: CDPSession; ready: { on: boolean } } | undefined> {
  const have = sessions.get(page);
  if (have) return have;
  const client = await openSession(page).catch(() => undefined);
  if (!client) return undefined;
  const made = { client, ready: { on: false } };
  sessions.set(page, made);
  return made;
}

/**
 * Start before a phrase; `finish`, called where it ends, gives the change, or undefined when nothing
 * was read. Neither holds the phrase up: the first sample is asked for ahead of all the phrase asks.
 */
export async function startPhraseCounters(
  page: Page | undefined,
): Promise<{ finish: () => Promise<StepCounters | undefined> } | undefined> {
  if (!page || page.isClosed() || timelineOf(currentSettings()).logDepth === 'normal') return undefined;
  const c = await clientOf(page);
  if (!c) return undefined;
  const first = own('watch', () => readSample(c.client, c.ready)).catch(() => undefined);
  return {
    async finish() {
      if (page.isClosed()) return undefined;
      const last = own('watch', () => readSample(c.client, c.ready)).catch(() => undefined);
      const [before, after] = await Promise.all([first, last]);
      if (!before || !after) return undefined;
      const d = counterDelta(before, after);
      return Object.keys(d).length ? d : undefined;
    },
  };
}
