// What a page's secret fields hold, for what is written about a failure: a password, a card number or
// a one-time code is never recorded, whether or not anything marked it as a secret.
import type { Page } from '@playwright/test';
import { reachOf } from '../settings/index.ts';

/**
 * What the page's secret fields hold (a password, a card number, a one-time code), read from outside:
 * the read masks them in its markup and holds them in memory, where they are asked for here only to
 * take them out of what is written. Undefined when the page could not be read so.
 */
export async function heldSecrets(page: Page): Promise<string[] | undefined> {
  try {
    const { BrowserDriver } = await import('../driver-browser/index.ts');
    const { Snapshot } = await import('../snapshot/index.ts');
    const read = await new BrowserDriver(page).read(undefined, { reach: reachOf('hardFailure') });
    const snap = new Snapshot(read.file());
    return snap.nodes
      .filter((n) => n.value !== undefined && /^\*+$/.test(n.value))
      .map((n) => snap.heldValue(n) ?? '')
      .filter((v) => v.length >= 3 && !/^\*+$/.test(v))
      .sort((a, b) => b.length - a.length);
  } catch {
    return undefined;
  }
}

/** The words each page cut a masked value into as its test failed (`maskAxPieces`), for what else tells of it. */
export const cutShown = new WeakMap<Page, string[]>();
