// The optional trace reader (batch 4, G98): the waiting log of each call, matched by start time; an
// unknown trace version is skipped with a note.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { zip } from './index.ts';
import { traceWaitLogs } from './tracelog.ts';

const lines = (version: number) =>
  [
    { type: 'context-options', version, wallTime: 1_000_000, monotonicTime: 500 },
    { type: 'before', callId: 'c1', startTime: 600 },
    { type: 'log', callId: 'c1', message: 'waiting for locator("#b")' },
    { type: 'log', callId: 'c1', message: '  element is not visible' },
    { type: 'before', callId: 'c2', startTime: 900 },
  ]
    .map((x) => JSON.stringify(x))
    .join('\n');

test('each call gets its waiting log by start time; an unknown version is skipped', (t) => {
  const dir = tempDir(t, 'pb-trace-');
  const f = join(dir, 'trace.zip');
  writeFileSync(f, zip([{ name: 'trace.trace', data: Buffer.from(lines(10)) }]));
  const r = traceWaitLogs(f, [{ at: 1_000_100 }, { at: 1_000_400 }])!;
  assert.deepEqual(r.calls, [['waiting for locator("#b")', '  element is not visible'], []]);
  writeFileSync(f, zip([{ name: 'trace.trace', data: Buffer.from(lines(99)) }]));
  assert.match(traceWaitLogs(f, [{ at: 1_000_100 }])!.note ?? '', /version 99 is not known/);
});
