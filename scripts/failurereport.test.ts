// The demo's failure report (R13-4, R14-3): a timeout marks the longest step; app opens are listed.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { appOpenTimes, failureReport, tempDir } from './testkit.ts';

const rec = (status: string, errors: unknown[]) => ({
  test: { title: 'Notepad', file: 'tests/45.spec.ts', line: 39 },
  status,
  ms: 30_000,
  errors,
  steps: [
    { path: 'open the "Notepad" App', ms: 29_702, ok: true, start: 1 },
    { path: 'ensure the title is "x"', ms: 120, ok: true, start: 2 },
  ],
  events: [{ type: 'appOpened', app: 'notepad.exe', found: 'a new window of notepad', ms: 29_500 }],
  trace: 'trace.zip',
});

test('a timed-out test marks its longest step; a failed step is marked as failed; app opens are listed', (t) => {
  const timedOut = failureReport(rec('timedOut', [{ msg: 'Test timeout of 30000ms exceeded' }]), '/r/x');
  assert.match(timedOut, /FAILED tests\/45\.spec\.ts:39 "Notepad" \(timedOut, 30000 ms\)/);
  assert.match(timedOut, /29702 {2}open the "Notepad" App {2}<- the longest step/);
  assert.doesNotMatch(timedOut, /ensure the title is "x" {2}<- the longest/);
  assert.match(timedOut, /trace: .*trace\.zip/);
  const failed = rec('failed', [{ msg: 'boom' }]);
  failed.steps[1] = { ...failed.steps[1]!, ok: false, err: 'not visible\nmore' } as never;
  const f = failureReport(failed, '/r/x');
  assert.match(f, /x {4}120 {2}ensure the title is "x" {2}<- not visible$/m);
  assert.doesNotMatch(f, /longest/);
  const dir = tempDir(t, 'pb-fr-');
  mkdirSync(join(dir, 'L1', 'r1'), { recursive: true });
  writeFileSync(join(dir, 'L1', 'r1', 'record.json'), JSON.stringify(rec('passed', [])));
  assert.deepEqual(appOpenTimes(dir), [
    'app opened: notepad.exe (a new window of notepad) in 29500 ms (slow), in "Notepad"',
  ]);
});
