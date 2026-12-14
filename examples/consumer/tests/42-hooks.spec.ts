// Hooks before and after each phrase and each step (Dan, 2026-12-03, locked; Phase 56). A hook is a
// cascading setting by name: the project, a test, a block or a step adds items, merges into an
// inherited one, or switches one off. Each item says where it can run (everywhere or Workbench only)
// and whether it affects the test (passive or active).
import { expect } from '@playwright/test';
import { log, pb, settings, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

const names = (t: { attachments: { name: string }[] }, prefix: string) =>
  t.attachments.filter((a) => a.name.startsWith(prefix)).map((a) => a.name);

test('the default screenshot hook can be limited to the last phrase of a sentence', async ({}, testInfo) => {
  settings({ hooks: { afterPhrase: { screenshot: { when: { position: 'last' } } } } });
  const before = names(testInfo, 'after: ').length;
  await pb('click the "More details" Button, then click the "More details" Button, then hover over the "More details" Button');
  // Three page interactions, one screenshot: after the last.
  expect(names(testInfo, 'after: ')).toHaveLength(before + 1);
  expect(names(testInfo, 'after: ').at(-1)).toBe('after: hover over the "More details" Button');
});

test('a block switches an inherited hook off for the steps inside it only', async ({}, testInfo) => {
  const before = names(testInfo, 'after: ').length;
  await log(
    'Quiet',
    async () => {
      await pb('click the "More details" Button');
    },
    { type: 'container', settings: { hooks: { afterPhrase: { screenshot: 'off' } } } },
  );
  expect(names(testInfo, 'after: ')).toHaveLength(before);
  await pb('click the "More details" Button');
  expect(names(testInfo, 'after: ')).toHaveLength(before + 1);
});

test('$HOOK tells a hook where it is; an active hook runs a sentence after each step', async ({}, testInfo) => {
  settings({
    hooks: {
      afterPhrase: { inherit: false },
      afterStep: {
        mark: { step: 'save "{{$HOOK.sentence}}" to the test as "lastStep"' },
        caption: { do: 'screenshot', caption: 'after step {{$HOOK.sentence}}', if: '{{$HOOK.passed}}' },
      },
    },
  });
  await pb('click the "More details" Button');
  expect(names(testInfo, 'screenshot: ')).toEqual(['screenshot: after step click the "More details" Button']);
  await pb(`ensure "{{lastStep}}" loosely equals "click the \\"More details\\" Button"`);
});

test('a Workbench-only item is skipped quietly on a plain run, and a passive failure never fails the test', async ({}, testInfo) => {
  settings({
    hooks: {
      afterPhrase: {
        inherit: false,
        audit: { do: 'audit snapshot' },
        tiny: { do: 'accessibility snapshot' },
      },
    },
  });
  await pb('click the "More details" Button');
  // No audit on a plain run (no Lighthouse, no error); the accessibility snapshot runs everywhere.
  expect(names(testInfo, 'audit: ')).toHaveLength(0);
  expect(names(testInfo, 'accessibility: ')).toEqual(['accessibility: click the "More details" Button']);
});

test('an active hook fails like any step, and "if it fails" softens it', async () => {
  settings({
    hooks: {
      afterPhrase: { inherit: false },
      afterStep: { check: { step: 'ensure "Nowhere" is "Somewhere"', ifItFails: 'ignore' } },
    },
  });
  // The hook's check fails, but it was set to ignore: the step passes.
  await pb('click the "More details" Button');
  settings({ hooks: { afterStep: { check: { ifItFails: 'stop' } } } });
  await expect(pb('click the "More details" Button')).rejects.toThrow(/Nowhere/);
});
