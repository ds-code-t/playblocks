// The service health test (Dan, 2026-12-03, locked; Phase 59): PlayBlocks' standard shape. It
// checks every service in data/services.yaml (its address answers, its read-only calls answer), one
// step and one "service" entity each, and fails once naming every service that is down. The
// dashboard's Services page reads its results. `playblocks services init` writes this file.
import { expect } from '@playwright/test';
import { checkServices, test } from 'playblocks';

test('service health @health', async () => {
  const results = await checkServices();
  expect(results.map((r) => [r.name, r.ok])).toEqual([
    ['demo-site', true],
    ['prices', true],
  ]);
});

test('a service that is down fails the health test once, naming it, after every check ran', async () => {
  await expect(
    checkServices(
      {
        search: () => {
          throw new Error('no answer');
        },
        stock: () => undefined,
      },
      { only: ['demo-site'] },
    ),
  ).rejects.toThrow(/services down: search \(no answer\)/);
});
