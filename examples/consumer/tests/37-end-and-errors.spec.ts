// The end step, error kinds, and ensure / verify around steps (Dan, 2026-12-03, locked).
import { expect } from '@playwright/test';
import { attempt, ensure, flow, log, pb, resolve, test, verify } from 'playblocks';

const pick = flow('Pick a plan', async ({ plan }) => {
  await pb('if "{{plan}}" is "free" then leave this flow returning "nothing to pay"');
  await pb('save "card" as "method"');
  return 'pay by card';
});

test('end this flow returns a value; end a named block by name', async () => {
  expect(await pick({ plan: 'free' })).toBe('nothing to pay');
  expect(await pick({ plan: 'gold' })).toBe('pay by card');
  await log(
    'Check accounts',
    async () => {
      await pb('save "1" to the test as "seen"');
      await pb('leave the "Check accounts" Step returning "done early"');
      await pb('save "2" to the test as "seen"');
    },
    { type: 'container', name: 'Check accounts' },
  );
  expect(resolve('{{seen}}')).toBe('1');
  await expect(pb('leave the "Nowhere" Step')).rejects.toThrow(/not inside a block named "Nowhere"/);
  await expect(
    log('Must fail', () => pb('fail the "Must fail" Step because "no stock"'), { type: 'container' }),
  ).rejects.toThrow(/no stock/);
});

test('a failed step records why, as a kind code', async ({ page }) => {
  await page.setContent('<button disabled>Pay</button>');
  await pb('click the "Missing" Button', { name: 'Click missing', settings: { waitTime: 500 }, ifItFails: 'ignore' } as never).catch(() => {});
  await pb('try click the "Missing" Button', { name: 'Try missing', settings: { waitTime: 500 } });
  expect(resolve('{{Try missing.$error.kind}}')).toBe('not-found');
  await pb('try click the "Pay" Button', { name: 'Try disabled', settings: { waitTime: 500 } });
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

test('the one condition block: try asks with steps, a no goes on quietly (Dan, 2026-12-05)', async ({ page }) => {
  await page.setContent('<button>OK</button>');
  let ran = '';
  if (await attempt('close the popup', () => pb('click the "Nope" Button', { settings: { waitTime: 300 } }))) {
    ran = 'yes';
  } else if (await attempt('press OK', () => pb('click the "OK" Button'))) {
    ran = 'else try';
  }
  expect(ran).toBe('else try');
});

test('a group of steps folded into a pill gives what its return phrase returns', async () => {
  await pb('save "{{step: save \\"5\\" as \\"n\\", then return \\"{{n}}\\"}}" as "total"');
  expect(resolve('{{total}}')).toBe('5');
  await pb('save {{step: save "7" as "m"}} as "last"');
  expect(resolve('{{last}}')).toBe('7');
});
