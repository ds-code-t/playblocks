import assert from 'node:assert/strict';
import { test } from 'node:test';
import { investigationOf } from './investigate.ts';

test('needs investigation: only when no known cause explains it, sources disagree, or something was not checked', () => {
  assert.equal(investigationOf(['nothing matches the "Svae" Button; did you mean "Save"?']), undefined);
  const odd = investigationOf(['Test timeout of 30000ms exceeded.'], [], ['diagnosis/snapshot.json']);
  assert.deepEqual(odd?.why, ['no known cause explains this failure']);
  assert.deepEqual(odd?.evidence, ['diagnosis/snapshot.json']);
  const disagree = investigationOf(
    ['the "Save" Button is covered'],
    [
      {
        ref: 'n1',
        role: 'button',
        name: 'Save',
        level: 'reachable',
        claims: {
          name: [
            { s: 'dom', v: 'Save' },
            { s: 'ocr', v: 'Submit' },
          ],
        },
        facts: [],
        unknown: ['whether it is drawn: no screenshot in this capture'],
      },
    ],
  );
  assert.ok(disagree?.why.some((w) => w.startsWith('sources disagree on n1')));
  assert.ok(disagree?.why.some((w) => w.startsWith('could not check on n1')));
});
