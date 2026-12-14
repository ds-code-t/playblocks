// Dates and times as $ functions, ending or failing a test on purpose, forgetting saved values, and
// a file made on the spot (Phase 52, from pickleball's list).
import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { pb, resolve, test } from 'playblocks';

test('dates: arithmetic, formats in a zone, durations, business days', async () => {
  await pb('save "{{$addTime(\'2026-07-03T18:00:00Z\', \'2 days\')}}" as "due"');
  expect(resolve('{{$formatTime(due, "EEE d MMM, h:mm a", "America/Phoenix")}}')).toBe('Sun 5 Jul, 11:00 AM');
  expect(resolve('{{$addBusinessDays("2026-07-03T09:00:00Z", 1)}}')).toBe('2026-07-06T09:00:00.000Z');
  expect(resolve('{{$humanDuration($duration("90 minutes"))}}')).toBe('1 hour 30 minutes');
  await pb('ensure "{{$withinTime($time(), $now(), \'5 seconds\')}}" is "true"');
});

test('forget saved values', async () => {
  await pb('save "abc" as "token", then save "7" as "orderId"');
  await pb('forget "token" and "orderId"');
  expect(resolve('{{$default(token, "gone")}}')).toBe('gone');
});

test('end the test here: the later steps are skipped and the test passes', async () => {
  await pb('save "1" as "before"');
  await pb('pass the test with "nothing more to check"');
  await pb('fail the test with "this never runs"');
  expect(resolve('{{before}}')).toBe('1');
});

test('fail the test with a message', async () => {
  await expect(pb('fail the test with "the order was not created"')).rejects.toThrow('the order was not created');
});

test('attach a new file made on the spot', async ({ page }) => {
  await page.setContent('<label>Upload <input type="file" id="f"></label>');
  await pb('save "line one" as "notes"');
  await pb('attach a new "notes.txt" File containing "{{notes}}" to the "Upload" Input, then save it as "made"');
  expect(readFileSync(resolve('{{made.file}}') as string, 'utf8')).toBe('line one');
  expect(await page.evaluate(() => (document.querySelector('#f') as HTMLInputElement).files?.[0]?.name)).toBe('notes.txt');
});
