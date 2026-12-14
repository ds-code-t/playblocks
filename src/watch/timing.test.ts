import assert from 'node:assert/strict';
import { test } from 'node:test';
import { netTimings } from './timing.ts';

test('request timings are millisecond spans, and a missing span is left out', () => {
  const got = netTimings({
    domainLookupStart: 1,
    domainLookupEnd: 4,
    connectStart: 4,
    connectEnd: 14,
    secureConnectionStart: 8,
    requestStart: 14,
    responseStart: 30,
    responseEnd: 45,
  });
  assert.deepEqual(got, { dns: 3, conn: 10, tls: 6, ttfb: 16, dl: 15 });
  assert.equal(JSON.stringify(got).length < 150, true);
  const bare = netTimings({
    domainLookupStart: -1,
    domainLookupEnd: -1,
    connectStart: -1,
    connectEnd: -1,
    secureConnectionStart: -1,
    requestStart: 0,
    responseStart: 2,
    responseEnd: 5,
  });
  assert.deepEqual(bare, { ttfb: 2, dl: 3 });
});
