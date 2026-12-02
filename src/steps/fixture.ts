import { expect, test as dataTest } from '../data/index.ts';
import { type StepMode, usePage } from './run.ts';

export interface StepFixtures {
  /** "human" (default) or "full"; set per project in playwright.config.ts: use: { playblocksMode: 'full' }. */
  playblocksMode: StepMode;
}

/** Playwright's test with scoped data and the page registered for pb(). */
export const test = dataTest.extend<StepFixtures>({
  playblocksMode: ['human', { option: true }],
  page: async ({ page }, use, info) => {
    usePage(page, info);
    await use(page);
  },
});

export { expect };
