// Failures: "if it fails" on every step (stop, softly, try to), the log container, run-condition
// groups, and the record every step keeps.
import { writeFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import {
  always,
  log,
  onFailure,
  onHardFailure,
  onPass,
  onSoftFailure,
  pb,
  resolve,
  softly,
  test,
  walk,
  works,
} from 'playblocks';

test('every step keeps a record: status, error, return value', async () => {
  await pb('navigate to the "Home" Page');
  await pb('ensure the "Save" Button is visible', { name: 'saveShown' });
  expect(resolve('{{saveShown.$status}}')).toBe('passed');
  // "try to ...": the step gives back true or false, and an ignored error is kept on its record.
  expect(await pb('try the "Delete" Button is visible', { timeout: 300, name: 'tryDelete' })).toBe(false);
  expect(resolve('{{tryDelete}}')).toBe(false);
  expect(resolve('{{tryDelete.$status}}')).toBe('failed');
  expect(String(resolve('{{tryDelete.$error.message}}'))).toMatch(/Delete/);
  // The same as an option: { ifItFails: 'ignore' }; a passing try gives true.
  expect(await pb('ensure the "Save" Button is visible', { ifItFails: 'ignore' })).toBe(true);
  // Every phrase gives back a value: a check true, a click the element.
  expect(await pb('ensure the "Save" Button is visible')).toBe(true);
  expect(await pb('click the "Save" Button')).toMatchObject({ element: 'the "Save" Button' });
  // As a value, `it` is the thing the phrase before was on, kept as it is now; `try` says whether it worked.
  await pb('click the "Save" Button, then save it as "clicked"');
  expect(resolve('{{clicked}} {{clicked.type}}')).toBe('Save Button');
  await pb('try click the "Save" Button, then save it as "worked"');
  expect(resolve('{{worked}}')).toBe(true);
  // The log container: steps inside, a message when it starts, finishes or fails; true or false.
  expect(
    await log('Look for Delete', () => pb('ensure the "Delete" Button is visible', { timeout: 300 }), {
      failed: 'Delete is not there',
      ifItFails: 'ignore',
      name: 'lookForDelete',
    }),
  ).toBe(false);
  expect(resolve('{{lookForDelete.$error.message}}')).toMatch(/Delete/);
  expect(await log('Save is there', () => pb('ensure the "Save" Button is visible'), { done: 'found it' })).toBe(true);
  // Steps to run when it is done, and when it fails (the error readable as {{$error}}).
  const then: string[] = [];
  expect(
    await log('Save, then note it', () => pb('ensure the "Save" Button is visible'), {
      done: async () => {
        then.push('done');
      },
    }),
  ).toBe(true);
  expect(
    await log('Delete, or say why', () => pb('ensure the "Delete" Button is visible', { timeout: 300 }), {
      failed: async () => {
        then.push(String(resolve('{{$error.message}}')));
      },
      ifItFails: 'ignore',
    }),
  ).toBe(false);
  expect(then[0]).toBe('done');
  expect(then[1]).toMatch(/Delete/);
  // "True when it works": no error means true.
  expect(await works(() => pb('ensure the "Delete" Button is visible', { timeout: 300 }))).toBe(false);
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
