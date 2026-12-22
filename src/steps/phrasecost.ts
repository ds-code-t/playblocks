// What a phrase's entry says of PlayBlocks' own cost: its account, with the budget the step has and the
// page it ran on. And the profile of PlayBlocks' own process, from the first phrase a block asks for
// it to the test's end.
import { writeFileSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { type Account, profileEnds, profileStarts } from '../own/index.ts';
import { currentSettings, timelineOf } from '../settings/index.ts';
import { recipeOf } from '../snapshot/index.ts';
import { maskText, withoutTyped } from '../template/index.ts';

/** A page's address with no query: one page of the app, whatever it was asked for. An empty tab has none. */
function addressOf(page: Page | undefined): string | undefined {
  const u = page && !page.isClosed() ? URL.parse(page.url()) : null;
  if (!u || !/^(https?|file):$/.test(u.protocol)) return undefined;
  return withoutTyped(`${u.protocol}//${u.host}${u.pathname}`);
}

/**
 * A phrase starts: gives what PlayBlocks' own work in it came to whenever its entry is written, with
 * the page it started on, or the one it opened.
 */
export function phraseCost(
  account: Account,
  page: () => Page | undefined,
): () => ReturnType<Account['told']> {
  const on = addressOf(page());
  return () =>
    account.told({
      budget: recipeOf(currentSettings().composite).budgetMs,
      page: on ?? addressOf(page()),
    });
}

/** Profile PlayBlocks' own process from here on, where the block in force asks for it. */
export async function profileIfAsked(): Promise<void> {
  if (timelineOf(currentSettings()).ownProfile) await profileStarts();
}

/** The test ends: a profile that ran is kept with its run. */
export async function keepProfile(ti: TestInfo): Promise<void> {
  const profile = await profileEnds(process.cwd(), maskText);
  for (const [name, text] of Object.entries(profile ?? {})) {
    const path = ti.outputPath(name);
    writeFileSync(path, text);
    await ti.attach(name, { path, contentType: 'application/octet-stream' });
  }
}
