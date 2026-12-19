import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labelledNames, labelsInComments, labelsInTestNames } from './leftover-labels.ts';

test('a file name with a number is a build label; e2e is the kind of test', () => {
  assert.deepEqual(
    labelledNames([
      'src/steps/stage7.ts',
      'src/steps/sprint3.e2e.ts',
      'src/steps/held-2030-01-02.test.ts',
      'src/steps/tags.ts',
      'src/workbench/e2ereveal.ts',
      'src/agent/snapdiff.e2e.ts',
      'src/snapshot/corpus/site-2.json',
      'examples/consumer/tests/19-unfilled-templates.spec.ts',
    ]),
    [
      "src/steps/stage7.ts: a number in the file's name",
      "src/steps/sprint3.e2e.ts: a number in the file's name",
      "src/steps/held-2030-01-02.test.ts: a number in the file's name",
    ],
  );
});

test('a comment with a date, a build number or a decision id is reported; code and strings are not', () => {
  const text = [
    '// A cache per run (decided 2030-01-02).',
    "const when = '2030-01-02'; // the day the sample starts",
    '/** Kept whole (batch 4, Z123; see Y7-2). */',
    'const phase = 2; // the second phase of the handshake',
    "const note = 'round 3 of Z123';",
    '// The check W13 runs on a scaled screen; F5 reloads; HTTP 404 is a result.',
  ].join('\n');
  assert.deepEqual(labelsInComments('a.ts', text), [
    '1: a date: // A cache per run (decided 2030-01-02).',
    "3: a build's number: /** Kept whole (batch 4, Z123; see Y7-2). */",
  ]);
});

test("a test's name with a build label is reported", () => {
  const text = [
    "test('a save keeps its value (batch 4)', () => {});",
    "test.skip('Z123: a list is split', () => {});",
    "test('a list of 3 items is split', () => {});",
  ].join('\n');
  assert.deepEqual(labelsInTestNames('a.test.ts', text), [
    "1: a build's number: a save keeps its value (batch 4)",
    '2: a decision id: Z123: a list is split',
  ]);
});
