// Tense on checks, as one option beside negation:
//   present  is visible, is "x"                     (now, as before)
//   past     was visible, was "x"                   (at some moment since the last block; it may
//                                                    still be so now)
//   new      has appeared, has become "x"           (not so when the last block started, so at some
//                                                    moment after: a second "Saved" toast, not the
//                                                    old one still fading)
// Negation combines with every tense: was not visible (at no moment since the last block), has not
// appeared. The time window is a third option: "since the last block" by default; "in the last 5
// seconds" reaches as far back as the change log keeps.
//
// The change log: what appeared, changed or went away on a page, kept by the change feed's one
// observer (src/watch/index.ts), so a check can ask about the past, even about a toast that showed
// for a moment between two steps.
import type { Page } from '@playwright/test';
import type { Description } from '../element-types/index.ts';
import { type ChangeEntry, feedOf } from '../watch/index.ts';
import { reaches } from '../registry/index.ts';
import { sourceLevel } from '../snapshot/index.ts';
import { reachOf } from '../settings/index.ts';

export type Tense = 'past' | 'new';

/** Keep the change log on a page (on the document it shows now, and on each one after it). */
export async function recordChanges(page: Page | undefined): Promise<void> {
  if (!page || typeof page.context !== 'function') return;
  // The change feed's observer is an isolated script: kept only where the steps' level reaches it
  // (below it a check about the past is refused by the one rule).
  if (!reaches(reachOf('steps').level, sourceLevel('feed-observer'))) return;
  try {
    await feedOf(page).keep('log');
  } catch {
    // A page that is gone, or no browser's page at all: there is no past to ask about.
  }
}

/** The page's change log since a moment. */
export async function changesSince(page: Page, since: number): Promise<ChangeEntry[]> {
  return feedOf(page).changes(since);
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Whether a log entry is the element a description names (its text or name, and its kind). */
export function entryMatches(e: ChangeEntry, d: Description, roles?: string[]): boolean {
  if (roles?.length && !roles.includes(e.role) && !(roles.includes('textbox') && e.value !== undefined))
    return false;
  if (d.text === undefined) return true;
  const want = norm(d.text);
  const has = [e.name, e.text].map((x) => norm(x));
  if (d.match === 'starts with') return has.some((x) => x.startsWith(want));
  if (d.match === 'ends with') return has.some((x) => x.endsWith(want));
  return d.exact ? has.some((x) => x === want) : has.some((x) => x.includes(want));
}

/**
 * Block starts per test: the time window "since the last block" begins when the step before the
 * current one started (or the current one, when it is the first).
 */
const starts = new WeakMap<object, number[]>();

export function noteBlockStart(test: object | undefined): void {
  if (!test) return;
  const l = starts.get(test) ?? [];
  l.push(Date.now());
  if (l.length > 50) l.splice(0, l.length - 50);
  starts.set(test, l);
}

export function lastBlockStart(test: object | undefined): number {
  const l = (test && starts.get(test)) || [];
  return l.at(-2) ?? l.at(-1) ?? Date.now();
}
