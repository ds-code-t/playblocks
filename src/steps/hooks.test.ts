import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withScope } from '../data/index.ts';
import { HOOK_CATALOG, type HookInfo, type HookKit, hookKind, runHooks, runKind } from './hooks.ts';
import { profile } from '../settings/index.ts';
import { pb } from './run.ts';

function kit(log: string[], over: Partial<HookKit> = {}): HookKit {
  return {
    kinds: new Set(['page']),
    screenshot: async (c) => {
      log.push(`shot ${c}`);
      return true;
    },
    keepPage: async () => {
      log.push('keep page');
    },
    sentence: async (t) => {
      log.push(`step ${t}`);
      return undefined;
    },
    pause: async () => {
      log.push('pause');
    },
    ...over,
  };
}

const at = (i: number, n: number, extra: Partial<HookInfo> = {}): HookInfo => ({
  moment: 'afterPhrase',
  kind: 'phrase',
  phrase: `p${i}`,
  index: i,
  count: n,
  first: i === 1,
  last: i === n,
  only: n === 1,
  ...extra,
});

test('principle 17: every Workbench-only item is passive', () => {
  for (const [name, k] of Object.entries(HOOK_CATALOG))
    if (k.where === 'workbench') assert.equal(k.impact, 'passive', name);
  assert.deepEqual(hookKind({ step: 'click the "A" Button' }).impact, 'active');
  assert.throws(() => hookKind({ do: 'teleport' }), /no built-in hook item "teleport"/);
});

test("whenever rows on the moments: PlayBlocks' defaults, a block's own row, a switch-off by name, after rows innermost first", async () => {
  const log: string[] = [];
  await withScope('test', 't', async () => {
    await pb('whenever a phrase ends, log "tail"');
    await runHooks('afterPhrase', at(1, 1), kit(log));
    await withScope('step', 'quiet', async () => {
      profile({ whenever: { screenshot: 'off', 'whenever a phrase ends, log "tail"': 'off' } });
      await runHooks('afterPhrase', at(1, 1), kit(log));
    });
  });
  // After rows run innermost first: the block's own row before the default screenshot.
  assert.deepEqual(log, ['step log "tail"', 'shot after: p1']);
});

test('whenever rows: Workbench-only defaults switched on are skipped on plain runs; passive failures are noted, active ones thrown', async () => {
  assert.equal(runKind(), 'plain');
  const log: string[] = [];
  await withScope('test', 't2', async () => {
    profile({ whenever: { pause: 'on' } });
    await runHooks('afterStep', { moment: 'afterStep', kind: 'step', sentence: 's' }, kit(log));
    assert.deepEqual(log, []);
    await runHooks(
      'afterPhrase',
      at(1, 1),
      kit(log, {
        screenshot: async () => {
          throw new Error('no page');
        },
      }),
    );
    await withScope('step', 'act', async () => {
      profile({ whenever: { screenshot: 'off' } });
      await pb('whenever a phrase ends, click the "X" Button');
      await assert.rejects(
        runHooks(
          'afterPhrase',
          at(1, 1),
          kit(log, {
            sentence: async () => {
              throw new Error('not found');
            },
          }),
        ),
        /not found/,
      );
    });
  });
});

test('a whenever block takes the options on its line as any block does, and they end with it', async () => {
  await withScope('test', 'options', async () => {
    const seen: unknown[] = [];
    const say = (line: string) => () => pb(line).then((x) => seen.push(x));
    await pb('given "who" is "Ada"');
    await pb('whenever a phrase ends, log "above"');
    await pb(
      'whenever a step ends, log "x"',
      {
        name: 'watched',
        profile: { dialogWait: 1234 },
        defines: { twice: 2 },
        with: { given: 'with' },
        table: [{ town: 'Rome' }],
      },
      async () => {
        await say('get the "dialogWait" setting')();
        await say('return "{{who}} {{twice}} {{given}} {{town}}"')();
        await pb('save "A-1" as "id"');
        await say('return "{{watched.$status}}"')();
        await pb('set the "dialogWait" setting to 5');
      },
    );
    await say('get the "dialogWait" setting')();
    await say('return "{{watched.$status}} {{watched.id}}"')();
    assert.deepEqual(seen, [1234, 'Ada 2 with Rome', 'running', 3000, 'passed A-1']);
    await assert.rejects(
      pb('whenever a step ends, log "y"', { profile: { dialogWait: 1 } }),
      /with no steps under it holds no settings/,
    );
    // The given line above it was the block's, and is no other step's.
    await assert.rejects(pb('ensure "{{who}}" is "Ada"'));
  });
});

test('a whenever row never sets off another while it runs', async () => {
  await withScope('test', 't3', async () => {
    profile({ whenever: { screenshot: 'off' } });
    await pb('whenever a step ends, log "after"');
    const base: HookInfo = { moment: 'afterStep', kind: 'step', sentence: 's' };
    const inner: string[] = [];
    await runHooks(
      'afterStep',
      base,
      kit(inner, {
        sentence: async () => {
          await runHooks('afterStep', base, kit(inner));
          inner.push('ran once');
        },
      }),
    );
    assert.deepEqual(inner, ['ran once']);
  });
});

test('hooks and triggers are not settings: a whenever line is', () => {
  withScope('test', 't4', () => {
    assert.throws(
      () => profile({ hooks: {} } as never),
      /"hooks" .* is not a setting: what runs when something happens is a whenever line/,
    );
    assert.throws(() => profile({ triggers: {} } as never), /"triggers" .* is not a setting/);
    assert.throws(
      () => profile({ whenever: { screenshot: 'maybe' } } as never),
      /"whenever.screenshot" in the test "t4" is on or off/,
    );
  });
});
