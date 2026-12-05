// Human mode as a setting (Dan, 2026-12-04, locked): strict (the default) fails a step that cannot
// see its element; fallback runs that step in full mode with a warning; full uses full mode
// throughout. It cascades like any setting.
import { expect } from '@playwright/test';
import { pb, settings, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

test('strict: a person cannot click a hidden button, so the step fails', async () => {
  await expect(pb('click the "Ghost" Button', { timeout: 1500 })).rejects.toThrow();
});

test('fallback: the step runs in full mode instead, with a warning in the log', async ({}, testInfo) => {
  settings({ humanMode: 'fallback' });
  await pb('click the "Ghost" Button', { timeout: 1500 });
  await pb('ensure the "Ghost clicked" Text is visible');
  void testInfo;
});

test('full, on one step only: that step uses full mode, the rest stays human', async () => {
  await pb('click the "Ghost" Button', { timeout: 1500, settings: { humanMode: 'full' } });
  await pb('ensure the "Ghost clicked" Text is visible');
  await expect(pb('click the "Ghost" Button', { timeout: 1500 })).rejects.toThrow();
});
