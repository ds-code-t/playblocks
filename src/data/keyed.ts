// Maps with a key. A run that is given a key, and a group or a line that is given a name, keep what is saved
// in them in a map of its own, an entry of the root it runs in under that name: the test, or the flow or
// group with a key around it. What PlayBlocks tells of the run stands in the same map, by its `$` names
// (`$status`, `$runs`, `$RETURN`, `$error` and its times), so `{{checkout.total}}` and
// `{{checkout.$status}}` read one thing.
//
// A run nobody gave a key has no map. What is told of it is kept beside the root it ran in, by the name of
// what ran, for a question about the run alone (`wait for the "Checkout" Step`): no reference reads it.
import { AsyncLocalStorage } from 'node:async_hooks';
import { PbError } from '../registry/index.ts';
import { catalogEntry } from './catalog.ts';
import { recordOf, ValueMap, type WrittenMap } from './map.ts';
import { secretAgain } from './save.ts';
import { entriesFor, entryNow, type Saved, type Scope } from './scope.ts';

/** The nearest root around a scope, itself among them: the test, the worker, or a flow or group with a key. */
export function rootOf(scope: Scope): Scope {
  let s = scope;
  while (s.parent && !s.root) s = s.parent;
  return s;
}

/** The root around a root: what it runs in. */
const around = (root: Scope): Scope | undefined => {
  const out = root.runsIn ?? root.parent;
  return out && rootOf(out);
};

/**
 * The map a step's name has in the root around here, made when there is none: the same name twice is the
 * same map, and every name in it keeps its history. `title` is that of the step that has it.
 */
export function keyedMap(key: string, from: Scope, title = key): ValueMap {
  const root = rootOf(from).map;
  const has = root.latest(key)?.value;
  if (has instanceof ValueMap) return has;
  const file = catalogEntry(key);
  if (file)
    throw new PbError('E_INPUT', `the step name "${key}" is also a data key (${file.file}); rename one`);
  if (root.has(key))
    throw new PbError(
      'E_INPUT',
      `"${root.address(key)}" is a value saved in "${root.latest(key)!.from}", so no step is given that name (${title})`,
      { possibleCause: 'this may be because the step and the value were given one name' },
    );
  const map = new ValueMap(root.kind, { map: root, key, title });
  root.keep(key, [entryNow(root, key, map)]);
  return map;
}

/**
 * A run nobody gave a key: what is told of it, the map of its own that it ran in, where it ran in isolation, and
 * the scope it was called from, which is none its steps read.
 */
interface NoKey {
  told: ValueMap;
  inside?: ValueMap;
  caller?: Scope;
}
type NoKeys = Map<string, NoKey>;
const noKeys = new WeakMap<ValueMap, NoKeys>();
/** The run with no key whose steps a scope runs. */
const ranBy = new WeakMap<Scope, NoKey & { name: string }>();
/** A scope runs the steps of a run nobody gave a key. */
export const runsStepsOf = (scope: Scope, name: string, run: NoKey): unknown =>
  ranBy.set(scope, { name, ...run });

/** The run of its own name that a run with no key began in (a flow that runs itself), and where both are told of. */
const beganIn = new WeakMap<ValueMap, { name: string; around: NoKey; runs: NoKeys }>();
/** What is told of the run of its own name that a run began in; undefined for any other. */
export const runAround = (told: ValueMap): ValueMap | undefined => beganIn.get(told)?.around.told;
/** A run is over: the one of its own name that it began in is told of again, while that goes on. */
function handBack(told: ValueMap): void {
  const { name, around, runs } = beganIn.get(told) ?? {};
  if (!around || runs!.get(name!)?.told !== told || around.told.read('$status') !== 'running') return;
  around.told.put('$runs', told.read('$runs'));
  runs!.set(name!, around);
}

/** Where a run nobody gave a key is told of, by the name of what runs: a new record each time, counted on. */
export function toldOf(name: string, from: Scope, inside?: ValueMap): ValueMap {
  const root = rootOf(from).map;
  const runs: NoKeys = noKeys.get(root) ?? new Map();
  noKeys.set(root, runs);
  const known = begunAround((r) => r.noKey?.name === name && r.noKey.root === root);
  if (known) {
    if (runs.get(name)?.told === known.map) runs.set(name, { told: known.map, inside });
    return known.map;
  }
  const before = runs.get(name)?.told.read('$runs');
  const told = new ValueMap('step');
  if (before !== undefined) told.put('$runs', before);
  // Out by who called whom, so one that runs itself through another flow is known.
  for (
    let s: Scope | undefined = from, around: (NoKey & { name?: string }) | undefined;
    s;
    s = around?.caller ?? s.parent
  ) {
    around = ranBy.get(s);
    if (around?.name !== name || rootOf(s).map !== root) continue;
    beganIn.set(told, { name, around, runs });
    break;
  }
  runs.set(name, { told, inside });
  return told;
}

/**
 * One run of something: a step, a flow, a block, whatever goes on in the background. Its record is told how it
 * stands, what it gave back and why it failed for as long as no other run of that name has begun: what is told
 * is of the latest to begin, whichever ends first. One that began inside another of its name is a part of it.
 */
export interface Run {
  readonly map: ValueMap;
  /** Tell of it; `over` tells those who keep a record of it, for it runs no more. */
  tell(facts: Record<string, unknown>, over?: boolean): void;
  /** Whether its record is of it still: no other has begun there since. */
  stands(): boolean;
}
interface Begun extends Run {
  /** The run of no key: the name of what runs, and the root it is told of in. */
  noKey?: { name: string; root: ValueMap };
  /** What runs has taken it for its own run. */
  taken?: boolean;
}

/** The run each record tells of now. */
const latest = new WeakMap<ValueMap, Run>();
/** The runs that have begun and whose doing is still to begin. */
const doing = new AsyncLocalStorage<readonly Begun[]>();
const begunAround = (is: (r: Begun) => boolean): Begun | undefined =>
  doing.getStore()?.find((r) => !r.taken && is(r));

/** What is told of one run alone. */
const FACTS = ['$RETURN', '$error', '$passed', '$startedAt', '$endedAt', '$parent', '$children'];

/**
 * A run begins: it is running now, one more than there were, and all that was told of the one before it goes.
 * One that began around here for this very record (`runAs`) is that same run, going on.
 */
export function beginRun(map: ValueMap, facts: Record<string, unknown> = {}): Run {
  const same = begunAround((r) => r.map === map);
  if (same) {
    same.taken = true;
    same.tell(facts);
    return same;
  }
  const run = runIn(map);
  for (const k of FACTS) map.forget(k);
  run.tell({ $status: 'running', $runs: Number(map.read('$runs') ?? 0) + 1, ...facts });
  return run;
}

/** The same of a run nobody gave a key, by the name of what runs. */
export function beginNoKey(name: string, from: Scope): Run {
  const run: Begun = beginRun(toldOf(name, from));
  run.noKey = { name, root: rootOf(from).map };
  return run;
}

/** A run that a record tells of from now on. */
export function runIn(map: ValueMap): Run {
  const stands = (): boolean => latest.get(map) === run;
  const run: Begun = {
    map,
    stands,
    tell(facts, over = false) {
      if (!stands()) return;
      // One that is skipped has nothing of what an older one gave.
      if (facts.$status === 'skipped') for (const k of FACTS) map.forget(k);
      if (facts.$status && facts.$status !== 'running' && !facts.$error) map.forget('$error');
      for (const [k, v] of Object.entries(facts)) map.put(k, v);
      if (facts.$status && facts.$status !== 'running') handBack(map);
      if (over && map.under) for (const fn of recordListeners) fn(map.under.key, recordOf(map));
    },
  };
  latest.set(map, run);
  return run;
}

/** Do what a run that has begun is of: what begins in it for the same record is that run, handed on by who took it before. */
export function runAs<T>(runs: readonly Run[], fn: () => T): T {
  for (const r of runs as readonly Begun[]) r.taken = false;
  return doing.run([...runs, ...(doing.getStore() ?? [])], fn);
}

/** Whether two maps are one: what is saved to the run is read into another map each time. */
export const sameMap = (a: ValueMap, b: ValueMap): boolean =>
  a === b || (a.kind === 'run' && b.kind === 'run');

/**
 * Put a save of a step into its own map too, under the name it was saved by: one entry, read both ways. Where
 * it took the place of what the step had saved there (`set`), it does so here.
 */
export function link(map: ValueMap, { map: at, name, entry }: Saved, before: readonly Saved[]): void {
  if (!entry || name.startsWith('$')) return;
  if (at.entries(name)?.length === 1)
    unlink(
      map,
      name,
      before.filter((e) => e.name === name && sameMap(e.map, at)),
    );
  const had = entriesFor(map, name);
  if (!had.includes(entry)) map.keep(name, [...had, entry]);
}

/** Take what a step saved under a name, and let go since, out of its own map. */
export function unlink(map: ValueMap, name: string, gone: readonly Saved[]): void {
  const went = new Set(gone.map((e) => e.entry));
  const had = map.entries(name) ?? [];
  const left = had.filter((x) => !went.has(x));
  if (left.length === had.length) return;
  if (left.length) map.keep(name, left);
  else map.forget(name);
}

/**
 * Put back what a step left in another test of the run: into its map, and, under the names it saved past
 * itself, into the root it runs in.
 */
export function putBack(map: ValueMap, left: WrittenMap, past: readonly string[], test?: Scope): void {
  const was = ValueMap.from(map.kind, left);
  const root = map.under!.map;
  for (const name of was.names()) {
    const entries = was.entries(name) ?? [];
    secretAgain(entries, test);
    map.keep(name, [...entries]);
    if (past.includes(name)) root.keep(name, [...entriesFor(root, name), ...entries]);
  }
}

const recordListeners: ((name: string, record: Record<string, unknown>) => void)[] = [];
/** Be told when a named step's record is final (run records keep it, for field suggestions). */
export function onStepRecord(fn: (name: string, record: Record<string, unknown>) => void): void {
  recordListeners.push(fn);
}

/** A run, by the name it is asked about: its key, else the name of what ran. */
interface Ran {
  name: string;
  told: ValueMap;
  /** The map runs inside it are told of in. */
  inside?: ValueMap;
}

/** The runs told of in a map. */
const ranIn = (map: ValueMap): Ran[] => [
  ...map.names().flatMap((name) => {
    const told = map.latest(name)?.value;
    return told instanceof ValueMap ? [{ name, told, inside: told }] : [];
  }),
  ...[...(noKeys.get(map) ?? [])].map(([name, run]) => ({ name, ...run })),
];

/** Every run in the test, the ones in the roots around here first, then those that ran inside them. */
export function runsAround(from: Scope): Ran[] {
  const out: Ran[] = [];
  for (let r: Scope | undefined = rootOf(from); r; r = around(r)) out.push(...ranIn(r.map));
  const seen = new Set<ValueMap>();
  // The list goes on to what is added to it on the way.
  for (const { inside } of out)
    if (inside && !seen.has(inside)) {
      seen.add(inside);
      out.push(...ranIn(inside));
    }
  return out;
}

/** The run of a name, as a question about a step asks: the nearest around here, else one that ran inside another. */
export const runNamed = (name: string, from: Scope): ValueMap | undefined =>
  runsAround(from).find((r) => r.name === name)?.told;
