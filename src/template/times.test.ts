import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from './index.ts';

const r = (t: string) => resolve(t, { values: {} });

test('dates and times: arithmetic, formats with zones, durations, business days, margins', () => {
  assert.equal(r('{{$addTime("2026-01-31T09:00:00Z", "1 month")}}'), '2026-02-28T09:00:00.000Z');
  assert.equal(r('{{$addTime("2026-01-01T00:00:00Z", "2 days 3 hours")}}'), '2026-01-03T03:00:00.000Z');
  assert.equal(r('{{$addTime("2026-01-01T00:00:00Z", "-90 minutes")}}'), '2025-12-31T22:30:00.000Z');
  assert.equal(
    r('{{$formatTime("2026-07-04T18:05:00Z", "EEE MMM d, yyyy h:mm a", "America/Phoenix")}}'),
    'Sat Jul 4, 2026 11:05 AM',
  );
  assert.equal(
    r('{{$formatTime("2026-07-04T18:05:00Z", "iso", "Asia/Tokyo")}}'),
    '2026-07-05T03:05:00+09:00',
  );
  assert.equal(r('{{$formatTime("2026-07-04T18:05:00Z", "yyyy-MM-dd\'T\'HH")}}'), '2026-07-04T18');
  assert.equal(r('{{$duration("2 hours 30 minutes")}}'), 9_000_000);
  assert.equal(r('{{$duration("1.5 hours")}}'), 5_400_000);
  assert.equal(r('{{$duration("300 ms")}}'), 300);
  assert.equal(r('{{$duration("1h30m")}}'), 5_400_000);
  assert.equal(r('{{$duration("2 mins 5 secs")}}'), 125_000);
  assert.equal(r('{{$humanDuration(9000000)}}'), '2 hours 30 minutes');
  // Friday 3 July 2026 + 1 business day, with Monday a holiday: Tuesday.
  assert.equal(
    r('{{$addBusinessDays("2026-07-03T12:00:00Z", 1, ["2026-07-06"])}}'),
    '2026-07-07T12:00:00.000Z',
  );
  assert.equal(r('{{$isBusinessDay("2026-07-04")}}'), false);
  assert.equal(r('{{$businessDayOnOrAfter("2026-07-04T00:00:00Z")}}'), '2026-07-06T00:00:00.000Z');
  assert.equal(r('{{$withinTime("2026-01-01T00:00:00Z", "2026-01-01T00:04:00Z", "5 minutes")}}'), true);
  assert.equal(r('{{$timeBetween("2026-01-01T00:00:00Z", "2026-01-01T00:00:02Z")}}'), 2000);
  assert.match(String(r('{{$time("tomorrow")}}')), /T00:00:00\.000Z$/);
  assert.equal(r('{{$duration("2 weeks")}}'), 1_209_600_000);
  // A date that could be either of two days is refused, as a step refuses it; so is no date at all.
  assert.throws(
    () => r('{{$formatTime("12/10/2026", "yyyy-MM-dd")}}'),
    /it could be 2026-12-10 or 2026-10-12/,
  );
  assert.equal(r('{{$formatTime("25/12/2026", "yyyy-MM-dd")}}'), '2026-12-25');
  assert.equal(r('{{$addTime("2026-01-31", "1 year and 2 days")}}'), '2027-02-02T00:00:00.000Z');
  assert.throws(() => r('{{$duration("3 fortnights")}}'), /"3 fortnights" cannot be read as duration/);
});
