// Failures: soft checks, run-condition groups, try, and the record every step keeps.
import { writeFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import {
  always,
  attempt,
  onFailure,
  onHardFailure,
  onPass,
  onSoftFailure,
  pb,
  resolve,
  softly,
  test,
  walk,
} from 'playblocks';

test('every step keeps a record: status, error, return value', async () => {
  await pb('navigate to the "Home" Page');
  await pb('ensure the "Save" Button is visible', { name: 'saveShown' });
  expect(resolve('{{saveShown.$status}}')).toBe('passed');
  // attempt (the try block): its $RETURN is true or false, and an ignored error is kept on its record.
  expect(await attempt(() => pb('ensure the "Delete" Button is visible', { timeout: 300 }), { name: 'tryDelete' })).toBe(false);
  expect(resolve('{{tryDelete}}')).toBe(false);
  expect(resolve('{{tryDelete.$status}}')).toBe('failed');
  expect(String(resolve('{{tryDelete.$error.message}}'))).toMatch(/Delete/);
});

test('walk: after a hard failure the rest is skipped, and only the matching groups run', async () => {
  await pb('navigate to the "Home" Page');
  const ran: string[] = [];
  // walk carries on after a failure so every step is listed; outside walk a failure stops the test,
  // as in Playwright. This test expects the failure, so it catches it at the end.
  await walk(async () => {
    await pb('ensure the "Delete" Button is visible', { timeout: 300 });
    await pb('click the "Save" Button'); // skipped, and listed as skipped
    await onHardFailure(async () => {
      ran.push('hard failure');
    });
    await onSoftFailure(async () => {
      ran.push('soft failure'); // not run: this failure was hard
    });
    await onFailure(async () => {
      ran.push('failure');
    });
    await onPass(async () => {
      ran.push('pass');
    });
    await always(async () => {
      ran.push('always');
    });
  }).catch(() => {});
  expect(ran).toEqual(['hard failure', 'failure', 'always']);
});

test('soft checks record a failure and carry on; on soft failure runs, on hard failure does not', async () => {
  test.fail(); // a test with soft failures ends failed (soft); here that is expected
  await pb('navigate to the "Home" Page');
  const ran: string[] = [];
  await walk(async () => {
    await softly(async () => {
      await pb('ensure the "Delete" Button is visible', { timeout: 300 });
      await pb('ensure the "Save" Button is visible'); // still runs
      ran.push('carried on');
    });
    await onSoftFailure(async () => {
      ran.push('soft failure');
    });
    await onHardFailure(async () => {
      ran.push('hard failure');
    });
    await onFailure(async () => {
      ran.push('failure');
    });
  }).catch(() => {});
  // This test is expected to fail, so a wrong order here would be hidden by test.fail(): it is
  // written down, and PlayBlocks' own e2e test checks it (src/config/consumer.e2e.ts).
  writeFileSync('soft-order.json', JSON.stringify(ran));
});
