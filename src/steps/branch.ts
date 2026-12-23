// Which branch of the built-in profile tree is in force: a desktop app reads global, desktop and this system's
// profile, a page global, browser and its browser's. The branch goes with the steps that read, as their place
// does (`focus.ts`), so a block in an app and one on a page beside it each have their own.
import type { Page, TestInfo } from '@playwright/test';
import { branchFor, setActiveBranch } from '../element-types/index.ts';
import type { Scope } from '../data/index.ts';
import { appOfFocus, type Focus, focusHere } from './focus.ts';
import { placeNow } from './session.ts';

const ofApps = (): string[] => branchFor({ kind: 'desktop', os: process.platform });

/** A page's; none for a page without a browser object (a stand-in), which leaves the branch as it is. */
function branchOf(page: Page | undefined): string[] | undefined {
  try {
    const browser = page?.context?.().browser?.()?.browserType?.().name?.();
    return page && branchFor({ kind: 'browser', ...(browser ? { browser } : {}) });
  } catch {
    return undefined;
  }
}

/** Where the phrase of a scope runs, which a context in front may have led elsewhere than the steps around it are. */
const phrases = new WeakMap<Scope, { from: Focus; branch: string[] }>();

/** A phrase begins: what it reads, it reads in this app or on this page. */
export function phraseAt(scope: Scope, info: TestInfo | undefined, at: { app: boolean; page?: Page }): void {
  const branch = at.app ? ofApps() : branchOf(at.page);
  if (!branch) return;
  phrases.set(scope, { from: focusHere(info), branch });
  // Whoever asked last asks anew where this is another one.
  setActiveBranch(branch);
}

/** The branch for whoever reads in a scope: that of the phrase around it, else of where its steps are. */
export function branchHere(scope: Scope, info: TestInfo | undefined): string[] | undefined {
  const focus = focusHere(info);
  for (let s: Scope | undefined = scope; s; s = s.parent) {
    const phrase = phrases.get(s);
    // Steps under it that have gone elsewhere are not where it ran.
    if (phrase) return phrase.from === focus ? phrase.branch : placed(focus, info);
  }
  return placed(focus, info);
}

const placed = (focus: Focus, info: TestInfo | undefined): string[] | undefined =>
  appOfFocus(focus) ? ofApps() : branchOf(placeNow(info).tab);
