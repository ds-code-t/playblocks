// "Remember" (Dan, voice, 2026-12-04 14:52 to 15:06, locked): a toggle on any block that works out
// a value (a GUID, say). The value is worked out once and reused while inside the chosen block (a
// loop, the parent step, or the whole test, which acts as the top step), and worked out fresh the
// next time that block starts: within a loop, one GUID for every pass of that loop and a new one
// when the loop runs again. An optional maximum age works it out again once it is older. Separate
// from the save options, which say where a value lives; "remember within" says when it resets.
//
// Replaced (batch 17, G166, locked 2026-12-08 15:30) by caching in each definition: `defineValue`
// or a `where` block with `cache.oncePerPass`, `oncePerStep`, `oncePerTest`, `forTime` (data module).
// The `remember` option on pb() still works for steps already written (judgment call, build of
// 2026-12-09) and says once per process that it is replaced. Loops are marked in the data module, so
// both see the same loops.
import {
  currentScope,
  getTestScope,
  markLoop as markDataLoop,
  nearestLoop,
  type Scope,
  type ScopeKind,
} from '../data/index.ts';
import { PbError } from '../registry/index.ts';

export interface RememberOptions {
  /** Which block: the nearest loop, the step this one is nested in, or the whole test. */
  within: 'loop' | 'parent' | 'test';
  /** Work it out again once it is older than this: ms, or "30s", "5m", "1h". */
  maxAge?: number | string;
}

interface Kept {
  at: number;
  result: unknown;
  saves: { key: string; value: unknown; kind: ScopeKind; name: string }[];
}

const kept = new WeakMap<Scope, Map<string, Kept>>();

/** Mark a loop's scope (repeat blocks), so "within the loop" and per-pass caching find it. */
export function markLoop(scope: Scope): void {
  markDataLoop(scope);
}

let warned = false;
function replacedNote(): void {
  if (warned) return;
  warned = true;
  process.emitWarning(
    'remember is replaced by caching in definitions (cache.oncePerPass, oncePerStep, oncePerTest, forTime with defineValue or a where block); it still works',
    { code: 'PLAYBLOCKS_REMEMBER_REPLACED' },
  );
}

const age = (v: number | string | undefined): number | undefined => {
  if (v === undefined) return undefined;
  if (typeof v === 'number') return v;
  const m = /^(\d+(?:\.\d+)?)\s*(ms|s|m|h)?$/.exec(v.trim());
  if (!m)
    throw new PbError('E_INPUT', `remember: maxAge "${v}" is not a time`, {
      possibleCause: 'maxAge may be written in another form (a span: 30s, 5m, 1h, or a number of ms)',
    });
  return Number(m[1]) * { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[(m[2] ?? 'ms') as 'ms'];
};

/** The block a remembered value belongs to, from where the step runs. */
export function rememberScope(o: RememberOptions, from: Scope = currentScope()): Scope {
  replacedNote();
  if (o.within === 'test') {
    const t = getTestScope();
    if (!t) throw new PbError('E_STATE', 'remember within the test needs a test');
    return t;
  }
  if (o.within === 'parent') return from;
  const loop = nearestLoop(from);
  if (loop) return loop.scope;
  throw new PbError('E_INPUT', 'remember within the loop: this step is in no loop', {
    possibleCause:
      "this may be because the step is in no loop, so within: 'loop' has nothing to remember within ('parent' or 'test' do)",
  });
}

/** A value remembered here (and still young enough), or undefined. */
export function recall(o: RememberOptions, key: string, scope: Scope): Kept | undefined {
  const k = kept.get(scope)?.get(key);
  if (!k) return undefined;
  const max = age(o.maxAge);
  if (max !== undefined && Date.now() - k.at > max) return undefined;
  return k;
}

export function remember(scope: Scope, key: string, value: Omit<Kept, 'at'>): void {
  const m = kept.get(scope) ?? new Map<string, Kept>();
  m.set(key, { ...value, at: Date.now() });
  kept.set(scope, m);
}
