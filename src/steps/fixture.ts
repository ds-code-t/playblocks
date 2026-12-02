import { expect, test as dataTest } from '../data/index.ts';
import { type StepMode, usePage } from './run.ts';
import { closeTestSessions, registerBrowser, registerTestSession } from './session.ts';

export interface StepFixtures {
  /** Internal: remembers the browser so actors can open their own sessions. */
  _pbActors: undefined;
  /** "human" (default) or "full"; set per project in playwright.config.ts: use: { playblocksMode: 'full' }. */
  playblocksMode: StepMode;
}

/** Playwright's test with scoped data and the page registered for pb(). */
export const test = dataTest.extend<StepFixtures>({
  playblocksMode: ['human', { option: true }],
  _pbActors: [
    async ({ browser }, use, info) => {
      registerBrowser(info, browser);
      await use(undefined);
      await closeTestSessions(info);
    },
    { auto: true },
  ],
  page: async ({ page, browser }, use, info) => {
    usePage(page, info);
    registerTestSession(info, page, browser);
    await use(page);
  },
});

export { expect };
