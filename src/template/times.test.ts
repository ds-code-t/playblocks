import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from './index.ts';

const r = (t: string) => resolve(t, { values: {} });

/** An amount of time an expression gives, in milliseconds. */
const ms = (expr: string) => r(`{{(${expr}).plain}}`);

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
  assert.equal(ms('$duration("2 hours 30 minutes")'), 9_000_000);
  assert.equal(ms('$duration("1.5 hours")'), 5_400_000);
  assert.equal(ms('$duration("300 ms")'), 300);
  assert.equal(ms('$duration("1h30m")'), 5_400_000);
  assert.equal(ms('$duration("2 mins 5 secs")'), 125_000);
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
  assert.equal(ms('$duration("2 weeks")'), 1_209_600_000);
  // A date that could be either of two days is refused, as a step refuses it; so is no date at all.
  assert.throws(
    () => r('{{$formatTime("12/10/2026", "yyyy-MM-dd")}}'),
    /it could be 2026-12-10 or 2026-10-12/,
  );
  assert.equal(r('{{$formatTime("25/12/2026", "yyyy-MM-dd")}}'), '2026-12-25');
  assert.equal(r('{{$addTime("2026-01-31", "1 year and 2 days")}}'), '2027-02-02T00:00:00.000Z');
  assert.throws(() => r('{{$duration("3 fortnights")}}'), /"3 fortnights" cannot be read as duration/);
});

test('a name that finds nothing is refused in every place, never read as today or left out', () => {
  for (const [t, place] of [
    ['$formatTime(gone, "yyyy-MM-dd")', 'first'],
    ['$formatTime("2026-07-04", gone)', 'second'],
    ['$formatTime("2026-07-04", "iso", gone)', 'third'],
    ['$addTime(gone, "1 day")', 'first'],
    ['$addTime("2026-07-04", gone)', 'second'],
    ['$timeBetween("2026-07-04", gone)', 'second'],
    ['$isBusinessDay(gone)', 'first'],
    ['$addBusinessDays("2026-12-21", gone)', 'second'],
    ['$addBusinessDays("2026-12-21", 3, gone)', 'third'],
    ['$businessDayOnOrAfter("2026-12-21", gone)', 'second'],
    ['$withinTime("2026-07-04", "2026-07-04")', 'third'],
    ['$time()', 'first'],
  ])
    assert.throws(
      () => r(`{{${t}}}`),
      (e: { message?: string }) => !!e.message?.includes(`was given nothing in its ${place} place`),
      t,
    );
  for (const t of [
    '$formatTime("", "yyyy")',
    '$time(" ")',
    '$isBusinessDay("2026-12-21", ["2026-12-25", ""])',
  ])
    assert.throws(() => r(`{{${t}}}`), /is blank: there is no value to read as date/, t);
  assert.match(String(r('{{$formatTime("today", "yyyy-MM-dd")}}')), /^\d{4}-\d\d-\d\d$/);
});

test('a number of business days is a whole number, and any number of them is quick', () => {
  assert.throws(() => r('{{$addBusinessDays("2026-12-21", "three")}}'), /"three" cannot be read as integer/);
  assert.throws(() => r('{{$addBusinessDays("2026-12-21", 2.5)}}'), /it is not whole/);
  const day = (from: string, n: number, off = '[]') =>
    String(r(`{{$addBusinessDays("${from}", ${n}, ${off})}}`)).slice(0, 10);
  // Counted in whole weeks, it is what a day at a time gives, forward and back, from a weekend too.
  const off = ['2026-12-25', '2027-01-01', '2026-12-26', '2026-11-26', '2026-12-21'];
  const slow = (from: string, n: number) => {
    const d = new Date(`${from}T00:00:00Z`);
    for (let left = Math.abs(n); left > 0; ) {
      d.setUTCDate(d.getUTCDate() + Math.sign(n));
      if (d.getUTCDay() % 6 && !off.includes(d.toISOString().slice(0, 10))) left--;
    }
    return d.toISOString().slice(0, 10);
  };
  for (const from of ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-24'])
    for (const n of [0, 1, 4, 5, 6, 9, 10, 11, 23, -1, -5, -6, -20])
      assert.equal(day(from, n, JSON.stringify(off)), slow(from, n), `${n} from ${from}`);
  const start = Date.now();
  assert.equal(day('2026-12-21', 1_000_000), '5860-01-16');
  assert.throws(() => day('2026-12-21', 9_000_000_000), /no calendar goes that far/);
  assert.ok(Date.now() - start < 500, `${Date.now() - start} ms`);
});

test('a sign in an amount of time counts for all that follows it', () => {
  const add = (what: string) => String(r(`{{$addTime("2026-03-31T12:00:00Z", "${what}")}}`));
  assert.equal(add('-2 days 3 hours'), '2026-03-29T09:00:00.000Z');
  assert.equal(add('-1 month 2 days'), '2026-02-26T12:00:00.000Z');
  assert.equal(add('-1 month -2 days'), '2026-02-26T12:00:00.000Z');
  assert.equal(add('1 month and -2 days'), '2026-04-28T12:00:00.000Z');
  assert.equal(add('-1 year 1 month + 3 hours'), '2025-02-28T15:00:00.000Z');
  assert.throws(() => add('-soon'), /cannot be read as duration/);
});
