// Every feature has a test (Phase 62): every sentence form, every operation and every setting is
// exercised by at least one test file, or excused with a reason in
// docs/regression/coverage-exceptions.md. The map itself: `playblocks coverage --write`.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  coverageMap,
  coverageMarkdown,
  placeOf,
  sentencesIn,
  signature,
  strictGaps,
  uncovered,
} from './coverage.ts';
import { parseSentence } from '../steps/index.ts';

const ROOT = join(import.meta.dirname, '..', '..');

test('every phrase form, operation and setting has a test (or a written reason)', async () => {
  const rows = await coverageMap(ROOT);
  const missing = uncovered(rows).map((r) => `${r.kind} ${r.name}`);
  assert.deepEqual(
    missing,
    [],
    'add a test for each, or excuse it in docs/regression/coverage-exceptions.md',
  );
  assert.match(coverageMarkdown(rows), /^# Coverage map/);
});

test('the map reads sentences from tests and tells forms apart', () => {
  assert.deepEqual(
    sentencesIn(
      `await pb('click the "A" Button'); cli('step', "ensure the title is \\"x\\"");\n  - 'go back'`,
    ),
    ['click the "A" Button', 'ensure the title is "x"', 'go back'],
  );
  const sig = (s: string) => parseSentence(s).actions.map(signature).join(' + ');
  assert.equal(sig('open the "Calculator" App'), 'open:app');
  assert.equal(sig('click the "7" Button in the "Calculator" App'), 'click:app');
  assert.equal(sig('switch to the 2nd Browser'), 'switch:browser');
  assert.equal(placeOf('examples/consumer/tests/1.spec.ts'), 'consumer');
  assert.equal(placeOf('src/workbench/x.e2e.ts'), 'workbench');
  assert.equal(placeOf('src/steps/x.test.ts'), 'other');
});

test('the strict check asks for a demo and a Workbench test, and never for an op in the demo', () => {
  const row = (kind: 'phrase' | 'op' | 'setting', consumer: number, workbench: number, excused?: string) => ({
    kind,
    name: `${kind}-${consumer}${workbench}`,
    example: '',
    where: { consumer: Array(consumer).fill('a'), workbench: Array(workbench).fill('b'), other: [] },
    ...(excused ? { excused } : {}),
  });
  assert.deepEqual(
    strictGaps([
      row('phrase', 1, 0),
      row('phrase', 1, 1),
      row('op', 0, 1),
      row('op', 0, 0),
      row('setting', 0, 0, 'why'),
    ]),
    [
      { kind: 'phrase', name: 'phrase-10', missing: ['workbench'] },
      { kind: 'op', name: 'op-00', missing: ['workbench'] },
    ],
  );
});
