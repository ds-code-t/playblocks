// Whenever lines: each is one trigger, its condition then its one step. Whenever lines stack and fuse
// into one block; the steps nested beneath it are where they are watched, and nowhere else. Options
// (once, spaced by, delayed by) follow the step; watchdogs run alongside a step and stop it cleanly;
// the loop limit is one of PlayBlocks' default whenever rows. Tracked values go to the run's tracked map.
import { expect } from '@playwright/test';
import { data, pb, profile, repeat, test, trackedValues } from 'playblocks';

test('whenever the page loads, its step runs where the page loaded; once means once; only inside the block', async () => {
  const before = trackedValues('load').length;
  // Each load counts, the first included: 1, 2, 3.
  const seen: number[] = [];
  await pb('whenever the page loads, track "{{$uuid()}}" under "load"');
  await pb('whenever the page loads, track "{{$uuid()}}" under "first load" once', async () => {
    for (let i = 0; i < 3; i++) {
      await pb('navigate to the "Kitchen" Page');
      seen.push(trackedValues('load').length - before);
      if (i === 0) expect(trackedValues('first load').length).toBe(1);
    }
  });
  expect(seen).toEqual([1, 2, 3]);
  expect(trackedValues('first load').length).toBe(1);
  // After the block, its triggers are not watched.
  await pb('navigate to the "Kitchen" Page');
  expect(trackedValues('load').length - before).toBe(3);
});

test('a watchdog ends just the step that took too long, runs its step as the cleanup, and the test goes on', async () => {
  const t0 = Date.now();
  await pb('whenever a step takes over 400 milliseconds, save "cleaned up" to the test as "cleanup"', async () => {
    await pb('wait for 1 second, then wait for 3 seconds');
  });
  expect(Date.now() - t0).toBeLessThan(2500);
  expect(data.get('cleanup')).toBe('cleaned up');
});

test('a watchdog whose step fails the test says why', async () => {
  await expect(
    pb('whenever a step takes over 300 milliseconds, fail the test with "too slow"', async () => {
      await pb('wait for 1 second, then wait for 1 second');
    }),
  ).rejects.toThrow(/too slow/);
});

test('the loop limit is a default whenever row: a loop row of a block stops a loop sooner, and the default is switched off by name', async () => {
  let passes = 0;
  await pb('whenever a loop runs over 3 passes, save "stopped" to the test as "loop"', async () => {
    passes = await repeat(10, async () => {});
  });
  expect(passes).toBe(3);
  expect(data.get('loop')).toBe('stopped');
  // A loop in a line is a loop too.
  await pb('whenever a loop runs over 3 passes, save "cut" to the test as "line"', async () => {
    passes = 0;
    await pb('6 times:', async () => void passes++);
  });
  expect(passes).toBe(3);
  expect(data.get('line')).toBe('cut');
  profile({ whenever: { 'loop limit': 'off' } });
  expect(await repeat(5, async () => {})).toBe(5);
});

test('track says the role outright; the tracked map is read across the run', async () => {
  await pb('track "ORD-77" under "order" that was created');
  expect(trackedValues('order').at(-1)).toMatchObject({ kind: 'order', value: 'ORD-77', role: 'created' });
});
