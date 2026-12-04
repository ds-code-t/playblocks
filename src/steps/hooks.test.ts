import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withScope } from '../data/index.ts';
import { HOOK_CATALOG, type HookInfo, type HookKit, hookKind, runHooks, runKind } from './hooks.ts';
import { settings } from './settings.ts';

function kit(log: string[], over: Partial<HookKit> = {}): HookKit {
  return {
    kinds: new Set(['page']),
    screenshot: async (c) => {
      log.push(`shot ${c}`);
      return true;
    },
    freeze: async () => {
      log.push('freeze');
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
    if (k.where === 'workbench') assert.equal(k.effect, 'passive', name);
  assert.deepEqual(hookKind({ step: 'click the "A" Button' }).effect, 'active');
  assert.throws(() => hookKind({ do: 'teleport' }), /no built-in hook item "teleport"/);
});

test('hooks: position, the defaults, a nested switch-off, and the order of after hooks', async () => {
  const log: string[] = [];
  await withScope('test', 't', async () => {
    settings({
      hooks: {
        afterPhrase: {
          last: { do: 'log', message: 'x', when: { position: 'last' } },
          tail: { step: 'log "tail"', when: { position: 'last' } },
        },
      },
    });
    await runHooks('afterPhrase', at(1, 2), kit(log));
    await runHooks('afterPhrase', at(2, 2), kit(log));
    await withScope('step', 'quiet', async () => {
      settings({ hooks: { afterPhrase: { screenshot: 'off', tail: 'off' } } });
      await runHooks('afterPhrase', at(1, 1), kit(log));
    });
  });
  // After hooks run innermost first: the later-set items before the default screenshot.
  assert.deepEqual(log, ['shot after: p1', 'step log "tail"', 'shot after: p2']);
});

test('hooks: Workbench-only items are skipped on plain runs; passive failures are noted, active ones thrown', async () => {
  assert.equal(runKind(), 'plain');
  const log: string[] = [];
  await withScope('test', 't2', async () => {
    settings({ hooks: { afterPhrase: { inherit: false, stop: { do: 'pause' } } } });
    await runHooks('afterPhrase', at(1, 1), kit(log));
    assert.deepEqual(log, []);
    settings({ hooks: { afterPhrase: { inherit: false, shot: { do: 'screenshot' } } } });
    await runHooks(
      'afterPhrase',
      at(1, 1),
      kit(log, {
        screenshot: async () => {
          throw new Error('no page');
        },
      }),
    );
    settings({ hooks: { afterPhrase: { inherit: false, act: { step: 'click the "X" Button' } } } });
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

test('hooks: $HOOK in a condition, and a hook never triggers hooks', async () => {
  const log: string[] = [];
  await withScope('test', 't3', async () => {
    settings({
      hooks: {
        afterStep: {
          onFail: { step: 'log "failed"', if: '{{$HOOK.failed}}' },
        },
      },
    });
    const base: HookInfo = { moment: 'afterStep', kind: 'step', sentence: 's' };
    await runHooks('afterStep', { ...base, failed: false, passed: true }, kit(log));
    await runHooks('afterStep', { ...base, failed: true, passed: false }, kit(log));
    assert.deepEqual(log, ['step log "failed"']);
    // Inside a hook, hooks don't run again.
    const inner: string[] = [];
    await runHooks(
      'afterStep',
      { ...base, failed: true },
      kit(inner, {
        sentence: async () => {
          await runHooks('afterStep', { ...base, failed: true }, kit(inner));
          inner.push('ran once');
        },
      }),
    );
    assert.deepEqual(inner, ['ran once']);
  });
});
