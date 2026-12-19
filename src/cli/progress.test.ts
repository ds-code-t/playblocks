// --progress prints the same notes the operation reports, on stderr.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineOp, Registry } from '../registry/index.ts';
import { main } from './main.ts';

test('--progress prints notes and still returns the envelope', async () => {
  const reg = new Registry().add(
    defineOp({
      name: 'a.work',
      group: 'tools',
      summary: 'reports',
      tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'read' },
      run(_i, ctx) {
        ctx.progress?.({ progress: 1, message: 'work' });
        return { done: true };
      },
    }),
  );
  const out: string[] = [];
  const err: string[] = [];
  const env = await main(
    ['a.work', '--progress'],
    {
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      cwd: process.cwd(),
      env: {},
    },
    reg,
  );
  assert.equal(env.ok, true);
  assert.deepEqual(err, ['progress 1 work']);
  assert.match(out[0], /"op":"a.work"/);
});
