// The values a paused test holds, as one tree for people and agents: what stands around the step that
// waits (its line, the groups and the flow it is in), the test, what stands around every test, and the
// run. A run or a group with a key is a branch, with how it went, and the one the step stands in is a place
// of its own besides, since its steps read what it saved by its name alone. A value has each save it had,
// with when and from where. Masked values stay masked here.
import { types } from 'node:util';
import {
  changeValue,
  currentScope,
  isLargeRef,
  namesGiven,
  overrideNames,
  pathName,
  runMap,
  saveToRun,
  type Scope,
  ValueMap,
} from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { maskText, maskValue } from '../template/index.ts';

/** A value as it is shown; `masked`: what is shown is not the value itself (a secret in it, more than a tree can show, one told in words), so it is never edited back in. */
interface Shown {
  value: unknown;
  masked?: boolean;
}

/** One save under a name. */
interface Save extends Shown {
  at: string;
  from: string;
  test?: string;
  /** Who wrote it, where the name is kept per writer. */
  writer?: string;
}

interface ValueNode extends Partial<Shown> {
  name: string;
  /** What it is read by in its place: `checkout.total` for one in the map of a key. */
  key: string;
  /** What has the name nearer the step, and is what the step reads by it: another place, what is given there or to the step, an override. */
  covered?: string;
  /** Its fixed id. */
  id: string;
  /** What is said of it. */
  attrs: string[];
  /** Its saves, oldest first: the last ones of many. */
  saves: Save[];
  /** How many it had before those. */
  earlier?: number;
  /** What a key's map holds, in place of a value of its own. */
  values?: ValueNode[];
  /** How the run of that key went: its `$` names (`$status`, `$runs`, `$RETURN`). */
  told?: Record<string, unknown>;
}

/** What one place holds. */
export interface ValuePlace {
  /** What an edit names it by: `test`, `run`, or a number, 1 the nearest to the step that waits. */
  in: string;
  title: string;
  /** The step that waits does not read it: its flow runs in isolation. */
  unread?: true;
  /** What it holds is read there and never changed. */
  locked?: true;
  values: ValueNode[];
}

/** How many saves of a name are told: a loop may have thousands. */
const SAVES = 20;

/** The longest value told whole, in characters of JSON; one longer is told by its size. */
const LONGEST = 100_000;

/** A value as JSON, a date object as no text there: JSON writes it as one, which it is not. */
const asItIs = (v: unknown): string | undefined =>
  JSON.stringify(v, function (this: Record<string, unknown>, k, x: unknown) {
    return types.isDate(this[k]) ? {} : x;
  });

const shown = (v: unknown): Shown => {
  if (isLargeRef(v)) return { value: `(${v.kind}, ${v.bytes} bytes)`, masked: true };
  const tooLong = (json = ''): Shown | undefined =>
    json.length > LONGEST ? { value: `(${json.length} characters)`, masked: true } : undefined;
  let json: string | undefined;
  try {
    json = JSON.stringify(v);
  } catch {
    // What JSON refuses is told in words.
  }
  const long = tooLong(json);
  if (long) return long;
  const m = maskValue(v);
  const told = JSON.stringify(m);
  const same = json !== undefined && told === json && told === asItIs(v);
  return tooLong(told) ?? { value: m, ...(same ? {} : { masked: true }) };
};

/** What a map holds; `at`: what leads to it from the place it is told in. */
const nodesOf = (map: ValueMap, at = ''): ValueNode[] =>
  map.names().flatMap((name): ValueNode[] => {
    const e = map.latest(name);
    // What PlayBlocks tells of a run is said on its branch.
    if (!e || (map.under && name.startsWith('$'))) return [];
    const { attrs, value } = e;
    const key = `${at}${pathName(name)}`;
    const node = { name, key, id: map.id(name), attrs };
    if (value instanceof ValueMap) {
      const facts = value.names().filter((n) => n.startsWith('$'));
      const told = Object.fromEntries(facts.map((n) => [n, shown(value.read(n)).value]));
      return [{ ...node, saves: [], values: nodesOf(value, `${key}.`), told }];
    }
    const all = map.entries(name) ?? [];
    const saves = all.slice(-SAVES).map(
      ({ value: v, at, from, test, writer }, i, last): Save => ({
        ...shown(i === last.length - 1 ? map.read(name) : v),
        at,
        from: maskText(from),
        ...(test ? { test } : {}),
        ...(writer === undefined ? {} : { writer }),
      }),
    );
    const { value: now, masked } = saves.at(-1) as Save;
    return [
      {
        ...node,
        value: now,
        ...(masked ? { masked } : {}),
        saves,
        ...(all.length > SAVES ? { earlier: all.length - SAVES } : {}),
      },
    ];
  });

const TITLES: Partial<Record<Scope['kind'], string>> = {
  test: 'the test',
  worker: 'the worker',
  run: 'what the run started with',
};

/** What a place is: a flow has one for what it was given, called by its name, and one for what it saved. */
function titleOf({ kind, name, root, map: { under } }: Scope): string {
  if (TITLES[kind]) return TITLES[kind];
  const called = (x: string) => JSON.stringify(maskText(x));
  if (under) return `what ${called(under.title)} saved as ${called(under.key)}`;
  return root ? `what ${called(name)} saved` : maskText(name);
}

/** Each place a step reads values of, the nearest first, with the scope and the map that hold them. */
function places(from: Scope): (Omit<ValuePlace, 'values'> & { scope?: Scope; map: ValueMap })[] {
  const test = from.find('test');
  const chain: Scope[] = [];
  for (let s: Scope | undefined = from; s; s = s.parent) chain.push(s);
  // A flow in isolation reads nothing of its test, which is told of all the same.
  const unread = !!test && !chain.includes(test);
  if (unread) chain.push(test);
  return [
    ...chain.map((scope, i) => ({
      in: scope === test ? 'test' : String(i + 1),
      title: titleOf(scope),
      ...(unread && scope === test ? { unread } : {}),
      ...(scope.readonly ? { locked: true as const } : {}),
      scope,
      map: scope.map,
    })),
    { in: 'run', title: 'the run', map: runMap() },
  ];
}

/**
 * The values there are where a step stands, by the place that holds them: those that hold any. `own`: the names
 * that a step about to run is given for itself, by the lines above it or its own `defines`.
 */
export function valueMap(from: Scope = currentScope(), own: readonly string[] = []): ValuePlace[] {
  /** What the step reads each name from. */
  const read = new Map<string, string>();
  const reads = (names: readonly string[], where: string): void => {
    for (const n of names) if (!read.has(n)) read.set(n, where);
  };
  reads(overrideNames(), 'an override of the run');
  reads(own, 'what the step is given');
  return places(from).flatMap(({ map, scope, ...place }) => {
    const values = nodesOf(map);
    if (!place.unread) {
      for (const n of values) {
        const covered = read.get(n.name);
        if (covered !== undefined) n.covered = covered;
      }
      // What was saved in a place comes before what is given there.
      reads(map.names(), place.title);
      reads(scope ? namesGiven(scope) : [], `what is given in ${place.title}`);
    }
    return values.length ? [{ ...place, values }] : [];
  });
}

/** A value changed by hand while its test waits: in the place it names, else where the step that waits reads it. */
export interface ValueEdit {
  key: string;
  value: unknown;
  in?: string;
}

/** Change a value as an edit says: one more save of it, a list as one value. */
export function editValue({ key, value, in: where }: ValueEdit, from: Scope = currentScope()): void {
  if (where === 'run') saveToRun(key, value, { oneEntry: true });
  else {
    const all = places(from);
    const place = all.find((p) => p.in === where);
    if (where !== undefined && !place)
      throw new PbError('E_INPUT', `"${key}" is not changed: "${where}" is no place a value is held in`, {
        candidates: all.map((p) => p.in),
      });
    changeValue(place?.scope ?? from, key, value, { oneEntry: true });
  }
}
