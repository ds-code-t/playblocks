// Whenever lines before and after each phrase and each step. PlayBlocks' default rows (a
// screenshot after each page interaction, a frozen page before each element action) are named and
// switched on or off for a block; a block's own rows are whenever lines watched while its steps run.
// Each row says where it can run (everywhere or Workbench only) and whether it affects the test.
import { expect } from '@playwright/test';
import { log, pb, profile, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

const names = (t: { attachments: { name: string }[] }, prefix: string) =>
  t.attachments.filter((a) => a.name.startsWith(prefix)).map((a) => a.name);

test('a block switches a default row off for the steps inside it only', async ({}, testInfo) => {
  const before = names(testInfo, 'after: ').length;
  await log(
    'Quiet',
    async () => {
      await pb('click the "More details" Button');
    },
    { type: 'container', profile: { whenever: { screenshot: 'off' } } },
  );
  expect(names(testInfo, 'after: ')).toHaveLength(before);
  await pb('click the "More details" Button');
  expect(names(testInfo, 'after: ')).toHaveLength(before + 1);
});

test('a whenever line runs its step after each step inside its block; $HOOK tells it where it is', async () => {
  await pb('whenever a step ends, save "{{$HOOK.sentence}}" to the test as "lastStep"', async () => {
    await pb('click the "More details" Button');
  });
  await pb(`ensure "{{lastStep}}" loosely equals "click the \\"More details\\" Button"`);
});

test('a Workbench-only default switched on is skipped quietly on a plain run, and a passive failure never fails the test', async ({}, testInfo) => {
  profile({ whenever: { 'audit snapshot': 'on', 'accessibility snapshot': 'on' } });
  await pb('click the "More details" Button');
  // No audit on a plain run (no Lighthouse, no error); the accessibility snapshot runs everywhere.
  expect(names(testInfo, 'audit: ')).toHaveLength(0);
  expect(names(testInfo, 'accessibility: ')).toEqual(['accessibility: click the "More details" Button']);
});

test('an active row fails like any step, and its own mode word softens it', async () => {
  // The row's check fails, but it is tried: the step passes.
  await pb('whenever a step ends, try "Nowhere" is "Somewhere"', async () => {
    await pb('click the "More details" Button');
  });
  await expect(
    pb('whenever a step ends, ensure "Nowhere" is "Somewhere"', async () => {
      await pb('click the "More details" Button');
    }),
  ).rejects.toThrow(/Nowhere/);
});
