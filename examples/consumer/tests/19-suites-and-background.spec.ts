// Running in the background with live step status, and the tests of the ordered suite
// (data/suites/ordered.yaml), which read the suite map (Dan, 2026-12-03, locked).
import { expect } from '@playwright/test';
import { data, flow, inBackground, pb, repeat, resolve, test, waitFor } from 'playblocks';

const slow = flow('Slow job', async ({ ms }) => {
  await new Promise((r) => setTimeout(r, Number(ms)));
  data.set('result', 'done');
  return 42;
}, { defaults: { ms: 400 } });

test('a run in the background: the test moves on; its record is live', async () => {
  void slow;
  await pb('run "Slow job" in the background');
  expect(resolve('{{Slow job.$status}}')).toBe('running');
  let polls = 0;
  await repeat({ while: '{{$string(`Slow job`.$status) = "running"}}', max: 200 }, async () => {
    polls++;
    await new Promise((r) => setTimeout(r, 20));
  });
  expect(polls).toBeGreaterThan(1);
  await pb('wait for the "Slow job" Step that is finished');
  expect(resolve('{{Slow job.$status}}')).toBe('passed');
  expect(resolve('{{Slow job.$RETURN}}')).toBe(42);
  expect(resolve('{{Slow job.$runs}}')).toBe(1);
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
