import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withHands } from '../driver/index.ts';
import type { OpContext } from '../registry/index.ts';
import { dialogOp, stepOp } from './drivestep.ts';
import { Answers } from '../steps/index.ts';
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
    answers: new Answers(),
    watch: {
      rows: [],
      openDialog: {
        type: 'confirm',
        message: 'Delete it?',
        seq: 7,
        answer: {
          defaultValue: () => 'Bo',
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
  const prompt = s.watch.openDialog;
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
  const [done] = (await dialogOp.run({ answer: 'dismiss' }, ctx)) as [{ answered: string }];
  assert.equal(done.answered, 'dismiss');
  assert.deepEqual(answered, ['dismiss']);
  assert.doesNotThrow(() => blockedBy(s as never));
  await assert.rejects(
    () => dialogOp.run({ answer: 'accept' }, ctx) as Promise<unknown>,
    (e: { code: string }) => e.code === 'E_NOT_FOUND',
  );
  // A prompt accepted with nothing typed keeps the text it has, as OK does; a text given takes its place.
  for (const text of [undefined, 'Ava', '']) {
    Object.assign(s.watch, { openDialog: prompt });
    await dialogOp.run({ answer: 'accept', ...(text === undefined ? {} : { text }) }, ctx);
  }
  assert.deepEqual(answered, ['dismiss', 'accept:Bo', 'accept:Ava', 'accept']);
});

test('a step whose click opens a dialog replies at once with the blocking line, and its run stops', async () => {
  const { Snapshot } = await import('../snapshot/index.ts');
  const page = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: '<button data-pb-box="10,10,80,30">Delete</button><button data-pb-box="100,10,80,30">Undo</button>',
  });
  let release: () => void = () => {};
  const acts: string[] = [];
  const s: Record<string, unknown> & { watch: { rows: unknown[]; openDialog?: unknown } } = {
    id: 's1',
    kind: 'browser',
    answers: new Answers(),
    watch: { rows: [] },
  };
  s.driver = {
    kind: 'browser',
    snapshot: async () => page.file,
    // The page's click handler runs confirm(): the click does not return until it is answered.
    act: (ref: string) => {
      acts.push(ref);
      s.watch.openDialog = {
        type: 'confirm',
        message: 'Delete it?',
        seq: 3,
        answer: { defaultValue: () => '', accept: async () => release(), dismiss: async () => release() },
      };
      return new Promise<void>((r) => {
        release = () => {
          s.watch.openDialog = undefined;
          r();
        };
      });
    },
  };
  const m = {
    get: () => s,
    snap: async () => {
      blockedBy(s as never);
      s.last = page;
      return page;
    },
    input: (_s: unknown, fn: Parameters<typeof withHands>[1]) => withHands(s, fn),
    cwd: '.',
  };
  const ctx = { services: { sessions: m }, cwd: '.', mode: 'human' } as unknown as OpContext;
  const t0 = Date.now();
  const reply = (await stepOp.run(
    { sentence: 'click the "Delete" Button, then click the "Undo" Button', timeout: 8000, counters: false },
    ctx,
  )) as [{ blocked?: string }, string];
  assert.ok(Date.now() - t0 < 2000, `took ${Date.now() - t0} ms`);
  assert.equal(reply[0].blocked, 'dialog confirm "Delete it?" [blocking] watch:3');
  assert.match(reply[1], /^page: untitled, step 1, acted on n\d+ \[.*\]: a dialog waits for its answer$/);
  // Answering the dialog lets the click return; the rest of the sentence does not run.
  const [done] = (await dialogOp.run({ answer: 'dismiss' }, ctx)) as [{ answered: string }];
  assert.equal(done.answered, 'dismiss');
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(acts.length, 1, `acted on ${acts.join(', ')}`);
});

test('"click …, then dismiss the Dialog" answers the confirm the click opens and goes on', async () => {
  const { Snapshot } = await import('../snapshot/index.ts');
  const page = new Snapshot({
    v: 1,
    kind: 'browser',
    viewport: { width: 800, height: 600 },
    html: '<button data-pb-box="10,10,80,30">Delete</button>',
  });
  const answers: string[] = [];
  const s: Record<string, unknown> & { watch: { rows: unknown[]; openDialog?: unknown } } = {
    id: 's1',
    kind: 'browser',
    answers: new Answers(),
    watch: { rows: [] },
  };
  s.driver = {
    kind: 'browser',
    snapshot: async () => page.file,
    act: () =>
      new Promise<void>((r) => {
        s.watch.openDialog = {
          type: 'confirm',
          message: 'Delete it?',
          seq: 4,
          answer: {
            defaultValue: () => '',
            accept: async () => {
              answers.push('accept');
              r();
            },
            dismiss: async () => {
              answers.push('dismiss');
              r();
            },
          },
        };
      }),
  };
  const m = {
    get: () => s,
    snap: async () => {
      blockedBy(s as never);
      s.last = page;
      return page;
    },
    input: (_s: unknown, fn: Parameters<typeof withHands>[1]) => withHands(s, fn),
    cwd: '.',
  };
  const ctx = { services: { sessions: m }, cwd: '.', mode: 'human' } as unknown as OpContext;
  const reply = (await stepOp.run(
    { sentence: 'click the "Delete" Button, then dismiss the Dialog', timeout: 3000, counters: 'false' },
    ctx,
  )) as [{ blocked?: string; dialogs?: string[] }, string];
  assert.deepEqual(answers, ['dismiss']);
  assert.equal(reply[0].blocked, undefined);
  assert.deepEqual(reply[0].dialogs, ['dismissed confirm "Delete it?"']);
});

// A closed page is named as such, not in the driver's own words ("Target page, context or browser
// has been closed"), and `session list` shows a closed page and a waiting dialog the way a person
// would see them.
test('a closed page is named at once; session list marks closed and blocked sessions', async () => {
  const { SessionManager } = await import('./sessions.ts');
  const closedPage = { isClosed: () => true, url: () => 'http://x/' };
  const s = { id: 's1', kind: 'browser', page: closedPage, watch: {} };
  assert.throws(
    () => blockedBy(s as never),
    (e: Error & { code?: string }) => e.code === 'E_STATE' && /page of session s1 was closed/.test(e.message),
  );
  const m = new SessionManager('.');
  const open = { isClosed: () => false, url: () => 'http://x/' };
  (m as any).sessions.set('s1', { ...s, startedAt: 't' });
  (m as any).sessions.set('s2', {
    id: 's2',
    kind: 'browser',
    page: open,
    startedAt: 't',
    watch: { openDialog: { type: 'alert', message: 'hi', seq: 3 } },
  });
  const list = m.list();
  assert.deepEqual(
    list.map((x) => [x.id, x.closed ?? false, x.blocked ?? '']),
    [
      ['s1', true, ''],
      ['s2', false, 'dialog alert "hi" [blocking] watch:3'],
    ],
  );
});
