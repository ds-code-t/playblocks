// Triggers (Dan, 2026-12-04, locked): flows that run when something happens. One cheap condition
// first; limits (once, a gap, a delay); watchdogs that run alongside a step and stop it cleanly; the
// loop limit is a built-in trigger on the master block. Tracked values go to the run's tracked map.
import { expect } from '@playwright/test';
import { data, pb, repeat, settings, test, trackedValues } from 'playblocks';

test('a page-load trigger fires where the page loaded; once means once', async () => {
  settings({
    triggers: {
      'note loads': { on: 'page load', step: 'track "{{$uuid()}}" under "load"' },
      'first only': { on: 'page load', once: true, step: 'track "{{$uuid()}}" under "first load"' },
    },
  });
  const before = trackedValues('load').length;
  // Each load counts, the first included (R12-2): 1, 2, 3.
  const seen: number[] = [];
  for (let i = 0; i < 3; i++) {
    await pb('navigate to the "Kitchen" Page');
    seen.push(trackedValues('load').length - before);
    if (i === 0) expect(trackedValues('first load').length).toBe(1);
  }
  expect(seen).toEqual([1, 2, 3]);
  expect(trackedValues('first load').length).toBe(1);
});

test('a watchdog ends just the step that took too long, runs its cleanup, and the test goes on', async () => {
  settings({
    triggers: {
      'slow step': { on: 'step time', over: 400, onLimit: 'end step', cleanup: 'save "cleaned up" to the test as "cleanup"' },
    },
  });
  const t0 = Date.now();
  await pb('wait for 1 second, then wait for 3 seconds');
  expect(Date.now() - t0).toBeLessThan(2500);
  expect(data.get('cleanup')).toBe('cleaned up');
});

test('a watchdog that fails the test says it took too long', async () => {
  settings({ triggers: { 'too slow': { on: 'step time', over: 300, onLimit: 'fail' } } });
  await expect(pb('wait for 1 second, then wait for 1 second')).rejects.toThrow(/took too long: the "too slow" trigger/);
});

test('the loop limit is a built-in trigger: overridden here, and switched off', async () => {
  settings({ triggers: { 'loop limit': { on: 'loop', passes: 3 } } });
  await expect(repeat(10, async () => {})).rejects.toThrow(/ran out: 3 passes/);
  settings({ triggers: { 'loop limit': 'off' } });
  expect(await repeat(5, async () => {})).toBe(5);
});

test('track says the role outright; the tracked map is read across the run', async () => {
  await pb('track "ORD-77" under "order" that was created');
  expect(trackedValues('order').at(-1)).toMatchObject({ kind: 'order', value: 'ORD-77', role: 'created' });
});
