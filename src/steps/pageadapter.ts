// The surface given by a Playwright page: its locators find, its real mouse and keyboard give the
// input (`giveGesture`, the one way a browser takes a gesture), and its frame is the page's one
// capture of the moment. A test's `pb()` uses it.
import type { Locator, Page } from '@playwright/test';
import { giveGesture } from '../driver-browser/index.ts';
import { Snapshot } from '../snapshot/index.ts';
import { pageCapture } from './capture.ts';
import type { StepAction, Target } from './grammar.ts';
import type { Surface } from './surface.ts';

/** The page's surface; `each` is the runner's finding by locator. */
export function pageSurface(
  page: Page,
  each: (a: StepAction, thing: Target, visit: (l: Locator) => Promise<unknown>) => Promise<void>,
  timeout?: number,
): Surface<Locator> {
  return {
    // Playwright's own checks before input run in the page's world.
    level: 'page',
    tags: ['browser'],
    frame: async () => new Snapshot((await pageCapture(page)).file),
    each,
    input: (at, g) => giveGesture(page, at, g, timeout),
    page: {
      goto: (u) => page.goto(u),
      back: () => page.goBack(),
      forward: () => page.goForward(),
      reload: () => page.reload(),
    },
  };
}
