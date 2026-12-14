import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OpContext } from '../registry/index.ts';
import { dialogOp, stepOp } from './drivestep.ts';
import { snap } from './ops.ts';
import { blockedBy } from './sessions.ts';

test('an open page dialog is a blocking state: snap names it, a step fails at once, dialog answers it', async () => {
  const answered: string[] = [];
  const s = {
    id: 's1',
    kind: 'browser',
    page: { url: () => 'http://127.0.0.1/x' },
    driver: {
      snapshot: () => {
        throw new Error('the page must not be read while the dialog is open');
      },
    },
    watch: {
      rows: [],
      openDialog: {
        type: 'confirm',
        message: 'Delete it?',
        seq: 7,
        answer: {
          accept: async (t?: string) => {
            answered.push(`accept${t ? `:${t}` : ''}`);
          },
          dismiss: async () => {
            answered.push('dismiss');
          },
        },
      },
    },
  };
  const m = { get: () => s, snap: async () => blockedBy(s as never), cwd: '.' };
  const ctx = { services: { sessions: m }, cwd: '.', mode: 'human' } as unknown as OpContext;

  const shown = (await snap.run({}, ctx)) as unknown[];
  assert.deepEqual(shown[0], { url: 'http://127.0.0.1/x', blocked: 'dialog', targets: 1 });
  assert.equal(shown[1], 'dialog confirm "Delete it?" [blocking] watch:7');

  await assert.rejects(
    () => stepOp.run({ sentence: 'click the "Save" Button', timeout: 1000 }, ctx) as Promise<unknown>,
    (e: { code: string; message: string; possibleCause: string }) =>
      e.code === 'E_STATE' &&
      /blocked: dialog confirm/.test(e.message) &&
      /dialog accept/.test(e.possibleCause),
  );

  await assert.rejects(
    () => dialogOp.run({ answer: 'later' }, ctx) as Promise<unknown>,
    (e: { code: string }) => e.code === 'E_INPUT',
  );
  const done = (await dialogOp.run({ answer: 'dismiss' }, ctx)) as { answered: string; was: string };
  assert.equal(done.answered, 'dismiss');
  assert.deepEqual(answered, ['dismiss']);
  assert.doesNotThrow(() => blockedBy(s as never));
  await assert.rejects(
    () => dialogOp.run({ answer: 'accept' }, ctx) as Promise<unknown>,
    (e: { code: string }) => e.code === 'E_NOT_FOUND',
  );
});
