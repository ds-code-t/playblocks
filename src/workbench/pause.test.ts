import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { pauseResume, pauseValues } from './ops.ts';

const saves = (...values: unknown[]) =>
  values.map((value) => ({ value, at: '2026-12-01T10:00:00Z', from: 's' }));

test('while paused: names only by default, named keys on asking, edits ride along with resume', (ctx) => {
  const dir = tempDir(ctx, 'pb-pause-');
  const c = { cwd: dir } as never;
  assert.equal(pauseValues.name, 'pause.values');
  assert.equal(pauseResume.name, 'pause.resume');
  assert.throws(() => pauseValues.run({}, c), /no test is paused/);
  mkdirSync(join(dir, '.playblocks'), { recursive: true });
  const value = (name: string, id: string, all: unknown[], key = name) => ({
    name,
    key,
    id,
    attrs: [],
    value: all.at(-1),
    saves: saves(...all),
  });
  writeFileSync(
    join(dir, '.playblocks', 'paused.json'),
    JSON.stringify({
      sentence: 'x',
      values: [
        { in: '1', title: 'Pay', values: [value('total', 'v1', [1])] },
        {
          in: 'test',
          title: 'the test',
          values: [
            { ...value('total', 'v2', [11, 12]), earlier: 3, covered: 'Pay' },
            value('password', 'v3', ['****']),
            {
              name: 'checkout',
              key: 'checkout',
              id: 'v4',
              attrs: [],
              saves: [],
              told: { $status: 'passed' },
              values: [value('total', 'v5', [9], 'checkout.total')],
            },
          ],
        },
      ],
    }),
  );
  const names = pauseValues.run({}, c) as Record<string, unknown>[];
  assert.deepEqual(
    names.map((e) => [e.in, e.key, e.saves, e.covered]),
    [
      ['1', 'total', 1, undefined],
      ['test', 'total', 5, 'Pay'],
      ['test', 'password', 1, undefined],
      ['test', 'checkout', undefined, undefined],
      ['test', 'checkout.total', 1, undefined],
    ],
  );
  assert.ok(names.every((e) => !('value' in e)));
  const some = pauseValues.run({ keys: ['password', 'checkout'] }, c) as Record<string, unknown>[];
  assert.equal(some[0].value, '****');
  assert.deepEqual([some[1].holds, some[1].told], [['checkout.total'], { $status: 'passed' }]);
  const edits = [{ key: 'total', value: 13, in: 'test' }];
  // A title is no place, and neither is a number that none has.
  for (const at of ['the test', '9'])
    assert.throws(
      () => pauseResume.run({ action: 'continue', edits: [{ ...edits[0], in: at }] }, c),
      /no place/,
    );
  pauseResume.run({ action: 'continue', edits }, c);
  const r = JSON.parse(readFileSync(join(dir, '.playblocks', 'resume.json'), 'utf8'));
  assert.deepEqual(r, { action: 'continue', edits });
});
