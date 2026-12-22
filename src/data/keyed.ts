// Maps with a key. A flow, a group and a line that is given a name keep what is saved in them in a map
// of its own, an entry of the root it runs in under that name: the test, or the flow or group with a key
// around it. What PlayBlocks tells of the run stands in the same map, by its `$` names (`$status`,
// `$runs`, `$RETURN`, `$error` and its times), so `{{checkout.total}}` and `{{checkout.$status}}` read one thing.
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

/** How a key is given. */
interface KeyGiven {
  /** The title of the step that has it. */
  title?: string;
  /** Nobody wrote it: a flow's own name. A saved value or a data file of that name goes first, and each run has a map of its own. */
  implicit?: boolean;
  /** A run that starts: under a name nobody wrote, it does not go on from the run before. */
  fresh?: boolean;
}

/**
 * The map a step's name has in the root around here, made when there is none: the same name twice is the
 * same map, and every name in it keeps its history. Undefined for a name nobody wrote that something else has.
 */
export function keyedMap(key: string, from: Scope, o: KeyGiven = {}): ValueMap | undefined {
  const root = rootOf(from).map;
  const has = root.latest(key)?.value;
  const title = o.title ?? key;
  if (has instanceof ValueMap && !(o.fresh && has.under?.implicit)) {
    // Now somebody has written it.
    if (!o.implicit) has.under!.implicit = false;
    return has;
  }
  const file = catalogEntry(key);
  const value = root.has(key) && !(has instanceof ValueMap);
  if (o.implicit && (file || value)) return undefined;
  if (file)
    throw new PbError('E_INPUT', `the step name "${key}" is also a data key (${file.file}); rename one`);
  if (value)
    throw new PbError(
      'E_INPUT',
      `"${root.address(key)}" is a value saved in "${root.latest(key)!.from}", so no step is given that name (${title})`,
      { possibleCause: 'this may be because the step and the value were given one name' },
    );
  const map = new ValueMap(root.kind, {
    map: root,
    key,
    title,
    ...(o.implicit ? { implicit: true } : {}),
  });
  // A flow that runs again under its own name starts with a map of its own, and is counted on.
  if (has instanceof ValueMap && has.has('$runs')) map.put('$runs', has.read('$runs'));
  root.keep(key, [entryNow(root, key, map)]);
  return map;
}

/**
 * Tell of a run in its own map: how it stands, what it gave back, why it failed. As it starts, all that was
 * told of the run before it goes, but how many there were. `over` tells those who keep a record of it.
 */
export function tell(map: ValueMap, facts: Record<string, unknown>, over = false): void {
  if (facts.$status === 'running') for (const k of FACTS) map.forget(k);
  else if (facts.$status && !facts.$error) map.forget('$error');
  for (const [k, v] of Object.entries(facts)) map.put(k, v);
  if (over && map.under) for (const fn of recordListeners) fn(map.under.key, recordOf(map));
}
/** What is told of one run alone. */
const FACTS = ['$RETURN', '$error', '$passed', '$startedAt', '$endedAt', '$parent', '$children'];

/** Put what a step saved into its own map too, under the name it was saved by: one entry, read both ways. */
export function link(map: ValueMap, saved: readonly Saved[]): void {
  for (const { name, entry } of saved) {
    if (!entry || name.startsWith('$')) continue;
    const had = entriesFor(map, name);
    if (!had.includes(entry)) map.keep(name, [...had, entry]);
  }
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

const keyedIn = (map: ValueMap): ValueMap[] =>
  map.names().flatMap((k) => {
    const v = map.latest(k)?.value;
    return v instanceof ValueMap ? [v] : [];
  });

/** The map under a key as it is seen from here: the nearest root's that has it, then each root's around. */
export function keyedNear(key: string, from: Scope): ValueMap | undefined {
  for (let r: Scope | undefined = rootOf(from); r; r = around(r)) {
    const v = r.map.latest(key)?.value;
    if (v instanceof ValueMap) return v;
  }
  return undefined;
}

/** Every run with a name in the test, the ones in the roots around here first, then those that ran inside them. */
export function runsAround(from: Scope): ValueMap[] {
  const out = new Set<ValueMap>();
  for (let r: Scope | undefined = rootOf(from); r; r = around(r)) for (const m of keyedIn(r.map)) out.add(m);
  // A set goes on to what is added to it on the way.
  for (const m of out) for (const inside of keyedIn(m)) out.add(inside);
  return [...out];
}

/** The run of a name, as a question about a step asks: the nearest around here, else one that ran inside another. */
export const runNamed = (name: string, from: Scope): ValueMap | undefined =>
  keyedNear(name, from) ?? runsAround(from).find((m) => m.under?.key === name);
