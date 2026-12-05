// Settings that cascade (Dan, 2026-12-03, locked): PlayBlocks' defaults, the project, a test or
// flow, any block with steps inside, and a single step; the nearest one wins. Also the screenshot
// phrase and the log block's type.
import { expect } from '@playwright/test';
import { log, pb, settings, settingsWithSources, test } from 'playblocks';

test.beforeEach(async () => {
  await pb('navigate to the "Kitchen" Page');
});

const names = (t: { attachments: { name: string }[] }, prefix: string) =>
  t.attachments.filter((a) => a.name.startsWith(prefix)).map((a) => a.name);

test('a screenshot after each page interaction by default, and captioned ones on request', async ({}, testInfo) => {
  await pb('click the "More details" Button');
  expect(names(testInfo, 'after: ')).toContain('after: click the "More details" Button');
  await pb('take a screenshot as "Details open"');
  expect(names(testInfo, 'screenshot: ')).toEqual(['screenshot: Details open']);
  await log('Cart', { screenshot: true });
  expect(names(testInfo, 'screenshot: ')).toEqual(['screenshot: Details open', 'screenshot: Cart']);
});

test('a container block passes its settings to the steps inside, and only to them', async ({}, testInfo) => {
  const before = names(testInfo, 'after: ').length;
  await log(
    'Quiet part',
    async () => {
      await pb('click the "More details" Button');
    },
    { type: 'container', settings: { hooks: { afterPhrase: { screenshot: 'off' } } } },
  );
  expect(names(testInfo, 'after: ').length).toBe(before);
  await pb('click the "More details" Button');
  expect(names(testInfo, 'after: ').length).toBe(before + 1);
});

test('a test sets its own settings; a step sets them back for itself', async ({}, testInfo) => {
  settings({ hooks: { afterPhrase: { screenshot: 'off' } }, phrasePause: 4000 });
  const shots = names(testInfo, 'after: ').length; // the navigation in beforeEach
  const t0 = Date.now();
  await pb('click the "More details" Button, then click the "More details" Button');
  const normal = Date.now() - t0;
  expect(normal).toBeGreaterThanOrEqual(4000);
  expect(names(testInfo, 'after: ')).toHaveLength(shots);
  await pb('click the "More details" Button', {
    settings: { hooks: { afterPhrase: { screenshot: { do: 'screenshot', when: { kinds: ['page'] } } } } },
  });
  expect(names(testInfo, 'after: ')).toHaveLength(shots + 1);
  // The chained joiner skips the pause (compared with the same two clicks above, so a slow machine
  // does not matter).
  const t1 = Date.now();
  await pb('click the "More details" Button; click the "More details" Button');
  // A long pause and a wide margin keep a loaded CI machine from flaking it (Windows CI took 1.6 s
  // for the two chained clicks, 2026-12-05).
  expect(Date.now() - t1).toBeLessThan(normal - 2000);
});

test('focus: the normal joiner drops it after a text field, the chained joiner keeps it', async () => {
  await pb('enter "Ada" into the "Full name" Textbox, then ensure the "Full name" Textbox is not focused');
  await pb('enter "Ada" into the "Full name" Textbox; ensure the "Full name" Textbox is focused');
  await pb('enter "Bo" into the "Full name" Textbox, then ensure the "Full name" Textbox is focused', {
    settings: { focus: { normal: 'never' } },
  });
});

test('wait time: a step can wait less', async () => {
  const t0 = Date.now();
  await expect(pb('click the "Never shown" Button', { settings: { waitTime: 400 } })).rejects.toThrow();
  expect(Date.now() - t0).toBeLessThan(5000);
});

test('the master block (pb_settings/master.ts): its header and body reach every test', async () => {
  const { settings: s, sources } = settingsWithSources();
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  // The body's condition: 5 s on Windows only; elsewhere the header's 3 s.
  expect(s.dialogWait).toBe(os === 'windows' ? 5000 : 3000);
  expect(sources.dialogWait).toBe('master');
  // A value the body saved is read like one from a parent block.
  await pb(`ensure "{{masterSystem}}" is "${os}"`);
});
