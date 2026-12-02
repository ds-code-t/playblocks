import { test as base, expect } from '@playwright/test';
import { getTestScope } from './context.ts';
import { type DataHandle, data } from './handle.ts';

export interface DataFixtures {
  data: DataHandle;
}

/** Playwright's test with the scoped data fixture. */
export const test = base.extend<DataFixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright fixture signature
  data: async ({}, use, info) => {
    getTestScope(info);
    await use(data);
  },
});

export { expect };
