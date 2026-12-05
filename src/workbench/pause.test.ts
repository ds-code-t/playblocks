import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { pauseResume, pauseValues } from './ops.ts';

test('while paused: names only by default, named keys on asking, edits ride along with resume', (ctx) => {
  const dir = tempDir(ctx, 'pb-pause-');
  const c = { cwd: dir } as never;
  assert.equal(pauseValues.name, 'pause.values');
  assert.equal(pauseResume.name, 'pause.resume');
  assert.throws(() => pauseValues.run({}, c), /no test is paused/);
  mkdirSync(join(dir, '.playblocks'), { recursive: true });
  writeFileSync(
    join(dir, '.playblocks', 'paused.json'),
    JSON.stringify({
      sentence: 'x',
      values: {
        test: [
          { key: 'total', id: 'v1', value: 12, attrs: [] },
          { key: 'password', id: 'v2', value: '****', attrs: ['masked'] },
        ],
        run: [],
      },
    }),
  );
  const names = pauseValues.run({}, c) as { test: Record<string, unknown>[] };
  assert.deepEqual(
    names.test.map((e) => e.key),
    ['total', 'password'],
  );
  assert.ok(!('value' in names.test[0]!));
  const one = pauseValues.run({ keys: ['password'] }, c) as { test: { value: unknown }[] };
  assert.deepEqual(
    one.test.map((e) => e.value),
    ['****'],
  );
  pauseResume.run({ action: 'continue', edits: [{ key: 'total', value: 13 }] }, c);
  const r = JSON.parse(readFileSync(join(dir, '.playblocks', 'resume.json'), 'utf8'));
  assert.deepEqual(r, { action: 'continue', edits: [{ key: 'total', value: 13 }] });
});
