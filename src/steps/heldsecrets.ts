// What a page's secret fields hold, for what is written about a failure: a password, a card number or
// a one-time code is never recorded, whether or not anything marked it as a secret.
import type { Page } from '@playwright/test';
import { reachOf } from '../settings/index.ts';
import { later } from '../registry/index.ts';

/** A secret field of a page: its ref, and what it holds. */
export interface HeldSecret {
  ref: string;
  value: string;
}

/**
 * What the page's secret fields hold (a password, a card number, a one-time code), the longest first,
 * read from outside: the read masks them in its markup and holds them in memory, where they are asked
 * for here only to take them out of what is written. Undefined when the page could not be read so.
 */
export async function heldSecrets(page: Page): Promise<HeldSecret[] | undefined> {
  try {
    const { BrowserDriver } = await later(() => import('../driver-browser/index.ts'));
    const { Snapshot } = await later(() => import('../snapshot/index.ts'));
    const read = await new BrowserDriver(page).read(undefined, { reach: reachOf('hardFailure') });
    const snap = new Snapshot(read.file());
    return snap.nodes
      .map((n) => ({ ref: n.ref, value: snap.heldSecret(n) ?? '' }))
      .filter((s) => s.value)
      .sort((a, b) => b.value.length - a.value.length);
  } catch {
    return undefined;
  }
}

/** Those of them a text is looked through for: one of a letter or two is in many a word. */
export const told = (secrets: HeldSecret[]): string[] =>
  secrets.map((s) => s.value).filter((v) => v.length >= 3);

/** The words each page cut a masked value into as its test failed (`maskAxPieces`), for what else tells of it. */
export const cutShown = new WeakMap<Page, string[]>();
