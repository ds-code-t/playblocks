// Every template, word and member of the grammar, every operation and every setting is exercised by at least one
// test file, or excused with a reason in docs/regression/coverage-exceptions.md. One in the demo and one
// through the Workbench is what the strict check asks (`npm run regression:coverage`).
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { coverageMap, coverageMarkdown, placeOf, sentencesIn, strictGaps, uncovered } from './coverage.ts';

const ROOT = join(import.meta.dirname, '..', '..');

test('every template, word, member, operation and setting has a test (or a written reason)', async () => {
  const rows = await coverageMap(ROOT);
  assert.deepEqual(
    uncovered(rows).map((r) => `${r.kind} ${r.name}`),
    [],
    'add a test for each, or excuse it in docs/regression/coverage-exceptions.md',
  );
  assert.match(coverageMarkdown(rows), /^# Coverage map/);
});

test('the map reads sentences from tests and counts the templates and words each reading holds', async () => {
  assert.deepEqual(
    sentencesIn(
      `await pb('click the "A" Button'); cli('step', "ensure the title is \\"x\\"");\n  - 'go back'`,
    ),
    ['click the "A" Button', 'ensure the title is "x"', 'go back'],
  );
  const rows = await coverageMap(ROOT);
  const row = (kind: string, name: string) => rows.find((r) => r.kind === kind && r.name === name);
  // `click` and the template of a thing named and typed are read in the demo's tests.
  assert.ok(row('word', 'click')?.where.consumer.length);
  assert.ok(row('template', 'noun.thing')?.where.consumer.length);
  // A member counts as one, apart from a word spelt the same.
  assert.ok(row('member', 'label')?.where.consumer.length);
  // A template of several shapes counts by any of them: `is` in the present or the past.
  assert.ok(row('template', 'is')?.where.consumer.length);
  assert.equal(placeOf('examples/consumer/tests/1.spec.ts'), 'consumer');
  assert.equal(placeOf('src/workbench/x.e2e.ts'), 'workbench');
  assert.equal(placeOf('src/steps/x.test.ts'), 'other');
});

test('the strict check asks for a demo and a Workbench test, and never for an op in the demo', () => {
  const row = (
    kind: 'template' | 'op' | 'setting',
    consumer: number,
    workbench: number,
    excused?: string,
  ) => ({
    kind,
    name: `${kind}-${consumer}${workbench}`,
    example: '',
    where: { consumer: Array(consumer).fill('a'), workbench: Array(workbench).fill('b'), other: [] },
    ...(excused ? { excused } : {}),
  });
  assert.deepEqual(
    strictGaps([
      row('template', 1, 0),
      row('template', 1, 1),
      row('op', 0, 1),
      row('op', 0, 0),
      row('setting', 0, 0, 'why'),
    ]),
    [
      { kind: 'template', name: 'template-10', missing: ['workbench'] },
      { kind: 'op', name: 'op-00', missing: ['workbench'] },
    ],
  );
});
