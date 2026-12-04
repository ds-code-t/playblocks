// The end step, error kinds, and ensure / verify around steps (Dan, 2026-12-03, locked).
import { expect } from '@playwright/test';
import { ensure, flow, log, pb, resolve, test, verify } from 'playblocks';

const pick = flow('Pick a plan', async ({ plan }) => {
  await pb('if "{{plan}}" is "free", end this flow returning "nothing to pay"');
  await pb('save "card" as "method"');
  return 'pay by card';
});

test('end this flow returns a value; end a named block by name', async () => {
  expect(await pick({ plan: 'free' })).toBe('nothing to pay');
  expect(await pick({ plan: 'gold' })).toBe('pay by card');
  await log(
    'Check accounts',
    async () => {
      await pb('save "1" as "seen" to the test');
      await pb('end "Check accounts" returning "done early"');
      await pb('save "2" as "seen" to the test');
    },
    { type: 'container', name: 'Check accounts' },
  );
  expect(resolve('{{seen}}')).toBe('1');
  await expect(pb('end "Nowhere"')).rejects.toThrow(/not inside a block named "Nowhere"/);
  await expect(
    log('Must fail', () => pb('end "Must fail" as failed because "no stock"'), { type: 'container' }),
  ).rejects.toThrow(/no stock/);
});

test('a failed step records why, as a kind code', async ({ page }) => {
  await page.setContent('<button disabled>Pay</button>');
  await pb('click the "Missing" Button', { name: 'Click missing', settings: { waitTime: 500 }, ifItFails: 'ignore' } as never).catch(() => {});
  await pb('try to click the "Missing" Button', { name: 'Try missing', settings: { waitTime: 500 } });
  expect(resolve('{{Try missing.$error.kind}}')).toBe('not-found');
  await pb('try to click the "Pay" Button', { name: 'Try disabled', settings: { waitTime: 500 } });
  expect(resolve('{{Try disabled.$passed}}')).toBe(false);
  expect(['not-enabled', 'timed-out']).toContain(resolve('{{Try disabled.$error.kind}}'));
});

test('ensure and verify wrap steps', async ({ page }) => {
  await page.setContent('<button>OK</button>');
  await ensure('The page is ready', async () => {
    await pb('ensure the "OK" Button is visible');
  });
  await expect(
    ensure('This must hold', () => pb('ensure the "Nope" Button is visible', { settings: { waitTime: 300 } })),
  ).rejects.toThrow();
});

test.fail('verify around steps records a soft failure and goes on', async ({ page }) => {
  await page.setContent('<button>OK</button>');
  await verify('Nice to have', () => pb('ensure the "Nope" Button is visible', { settings: { waitTime: 300 } }));
  await pb('ensure the "OK" Button is visible');
});

test('a group of steps folded into a pill gives what its return phrase returns', async () => {
  await pb('save "{{step: save "5" as "n", then return "{{n}}"}}" as "total"');
  expect(resolve('{{total}}')).toBe('5');
  await pb('save "{{step: save "7" as "m"}}" as "last"');
  expect(resolve('{{last}}')).toBe('7');
});
