// Running in the background with live step status, and the tests of the ordered suite
// (data/suites/ordered.yaml), which read the suite map.
import { expect } from '@playwright/test';
import { data, flow, inBackground, pb, repeat, resolve, test, waitFor } from 'playblocks';

const slow = flow('Slow job', { inputs: { ms: { kind: 'number', default: 400 } } }, async ({ ms }) => {
  await new Promise((r) => setTimeout(r, Number(ms)));
  data.set('result', 'done');
  return 42;
});

test('a run in the background: the test moves on; its record is live', async () => {
  void slow;
  await pb('run "Slow job" in the background as "job"');
  expect(resolve('{{job.$status}}')).toBe('running');
  let polls = 0;
  await repeat({ while: '{{$string(job.$status) = "running"}}', max: 200 }, async () => {
    polls++;
    await new Promise((r) => setTimeout(r, 20));
  });
  expect(polls).toBeGreaterThan(1);
  await pb('wait for the "job" Step that is finished');
  expect(resolve('{{job.$status}}')).toBe('passed');
  expect(resolve('{{job.$RETURN}}')).toBe(42);
  expect(resolve('{{job.$runs}}')).toBe(1);
  expect(resolve('{{job.result}}')).toBe('done');
});

test('a run in the background with no key is asked about by the name of what runs', async () => {
  await pb('run "Slow job" passing "ms" set to "50" number in the background');
  await pb('ensure the "Slow job" Step is running');
  await pb('wait for the "Slow job" Step that is finished');
  await pb('ensure the "Slow job" Step is passed');
  expect(resolve('{{result}}')).toBe('done');
});

test('a value is waited for until something saves it', async () => {
  const issue = flow('Issue a token', async () => {
    await new Promise((r) => setTimeout(r, 500));
    await pb('save "T-7" to the run as "issued token"');
    return 'issued';
  });
  void issue;
  await pb('run "Issue a token" in the background as "issue"');
  await pb('wait for "{{run: issued token}}", then save it as "mine"');
  expect(resolve('{{mine}}')).toBe('T-7');
  await pb('wait for "{{issue.$RETURN}}", then ensure it is "issued"');
  // With a time beside it, it goes on either way: false says that nothing came.
  expect(await pb('wait for "{{run: no such token}}" or 1 second')).toBe(false);
  await pb('save "300 milliseconds" as "pause", then wait for {{pause}} duration');
});

test('a background failure shows when something waits on it', async () => {
  inBackground('Broken', async () => {
    throw new Error('the upload broke');
  });
  await expect(waitFor('Broken')).rejects.toThrow(/the upload broke/);
  expect(resolve('{{Broken.$status}}')).toBe('failed');
  // Soft: recorded, never thrown.
  inBackground('Wobbly', async () => {
    throw new Error('wobble');
  }, { ifItFails: 'ignore' });
  await pb('wait for the "Wobbly" Step that is failed');
});

// The ordered suite's tests: they only run as part of it (the suite map exists then).
const inSuite = !!process.env.PLAYBLOCKS_SUITE_MAP;

test('suite step one', async () => {
  test.skip(!inSuite, 'runs in the ordered suite');
  // A starting value from the suite.
  expect(resolve('{{coupon}}')).toBe('SAVE10');
  data.set('token', 'T-123');
});

test('suite step that fails', async () => {
  test.skip(!inSuite, 'runs in the ordered suite');
  expect(1).toBe(2);
});

test('suite step two', async () => {
  test.skip(!inSuite, 'runs in the ordered suite');
  expect(resolve('{{suite: tests.`suite step one`.status}}')).toBe('passed');
  expect(resolve('{{suite: tests.`suite step one`.saved.token}}')).toBe('T-123');
  expect(resolve('{{suite: tests.`suite step that fails`.status}}')).toBe('failed');
  expect(resolve('{{suite: ran}}')).toBe(2);
  expect(resolve('{{suite: failed}}')).toBe(1);
});

test('suite step never', async () => {
  test.skip(!inSuite, 'runs in the ordered suite');
  throw new Error('the if should have skipped this');
});
