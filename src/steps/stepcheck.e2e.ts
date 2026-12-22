// A check on a named step or a flow's run asks the run's record of it, never the page: what it says of
// each state, one still running in the background, and one nothing has run.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { data, flow, inBackground, pb, test } from 'playblocks';

const greet = flow('Greet', {}, async () => { await pb('log "hello"'); });

test('with no page open', async () => {
  await pb('log "kept"', { name: 'saver' });
  for (const claim of [
    'is passed', 'is finished', 'is not failed', 'is not running', 'exists',
    'is passed or failed', 'is not (running or failed)',
  ])
    await pb('ensure the "saver" Step ' + claim);
  await greet({});
  await pb('ensure the "Greet" Step is passed');
  await pb('ensure the "saver" Step and the "Greet" Step are passed');
  await pb('ensure no Step is failed');
  await pb('if the "saver" Step is passed, save "yes" as "a", else save "no" as "a"');
  await pb('if the "saver" Step is failed, save "yes" as "b", else save "no" as "b"');
  expect([data.get('a'), data.get('b')]).toEqual(['yes', 'no']);
  // How a check of joined states fails is said once, on the whole: a try of it gives false.
  expect(await pb('ensure the "saver" Step is failed or running', { timeout: 200, ifItFails: 'ignore' })).toBe(false);
  await expect(pb('ensure the "saver" Step is failed', { timeout: 200 })).rejects.toThrow(
    /the "saver" Step is passed; expected ensure the "saver" Step is failed/);
});

test('one that failed', async () => {
  await pb('try fail the step with "no"', { name: 'broken' });
  await pb('ensure the "broken" Step is failed');
  await pb('ensure the "broken" Step is finished');
  await expect(pb('ensure no Step is failed', { timeout: 200 })).rejects.toThrow(/it holds for 1 of 1 steps/);
});

test('one in the background is waited for', async () => {
  let end = () => {};
  inBackground('Upload', () => new Promise((r) => { end = () => r(1); }));
  await pb('ensure the "Upload" Step is running');
  await expect(pb('ensure the "Upload" Step is finished', { timeout: 200 })).rejects.toThrow(/is running/);
  setTimeout(end, 400);
  await pb('ensure the "Upload" Step is passed');
});

test('a name nothing has is not run in the background either', async () => {
  for (const line of ['run "Nobody" in the background', 'run flow "Nobody" in the background', 'run "Nobody"'])
    await expect(pb(line)).rejects.toThrow(/(nothing to run|no flow) called "Nobody"/);
  // It left no record behind that a later step would take for a run.
  await pb('ensure the "Nobody" Step does not exist');
  await pb('run "Greet" in the background');
  await pb('wait for the "Greet" Step');
  await pb('ensure the "Greet" Step is passed');
});

test('one nothing has run is no answer, except to whether it exists', async () => {
  await pb('ensure the "Uplaod" Step does not exist');
  for (const claim of ['is passed', 'is not failed'])
    await expect(pb('ensure the "Uplaod" Step ' + claim, { timeout: 200 })).rejects.toThrow(
      /nothing named "Uplaod" has run/);
  // It is asked how it stands now: a line that looks back is refused as it is read.
  await expect(pb('ensure the "saver" Step was passed')).rejects.toThrow(/asked how it stands now/);
});

test('a page is not asked', async ({ page }) => {
  await page.setContent('<h1>saver Step</h1><button>Save</button>');
  await pb('click the "Save" Button', { name: 'saver' });
  await pb('ensure the "saver" Step is passed');
});
`;

test("a check on a named step asks the run's record of it", async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  const s = await runTests(dir, {});
  assert.deepEqual([s.passed, s.failed], [6, 0]);
});
