// "Remember" (Dan, voice, 2026-12-04 14:52 to 15:06, locked): a toggle on any block that works out
// a value (a GUID, say). The value is worked out once and reused while inside the chosen block (a
// loop, the parent step, or the whole test, which acts as the top step), and worked out fresh the
// next time that block starts: within a loop, one GUID for every pass of that loop and a new one
// when the loop runs again. An optional maximum age works it out again once it is older. Separate
// from the save options, which say where a value lives; "remember within" says when it resets.
import { currentScope, getTestScope, type Scope, type ScopeKind } from '../data/index.ts';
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
/** Scopes of loops (repeat blocks), so "within the loop" finds the nearest one. */
const loops = new WeakSet<Scope>();

export function markLoop(scope: Scope): void {
  loops.add(scope);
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
  if (o.within === 'test') {
    const t = getTestScope();
    if (!t) throw new PbError('E_STATE', 'remember within the test needs a test');
    return t;
  }
  if (o.within === 'parent') return from;
  for (let s: Scope | undefined = from; s; s = s.parent) if (loops.has(s)) return s;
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
