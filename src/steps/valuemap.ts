// The values a paused test holds, as one tree for people and agents: what stands around the step that
// waits (its line, the groups and the flow it is in), the test, what stands around every test, and the
// run. A run or a group with a key is a branch, with how it went; a value has each save it had, with when
// and from where. Masked values stay masked here.
import {
  changeValue,
  currentScope,
  isLargeRef,
  runMap,
  saveToRun,
  type Scope,
  ValueMap,
} from '../data/index.ts';
import { maskText, maskValue } from '../template/index.ts';

/** A value as it is shown; `masked`: part of it is hidden, a secret or more than a tree can show, so it is never edited back in. */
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
  /** What it is read by: `checkout.total` for one in the map of a key. */
  key: string;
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

const shown = (v: unknown): Shown => {
  if (isLargeRef(v)) return { value: `(${v.kind}, ${v.bytes} bytes)`, masked: true };
  const json = JSON.stringify(v) ?? '';
  if (json.length > LONGEST) return { value: `(${json.length} characters)`, masked: true };
  const m = maskValue(v);
  return JSON.stringify(m) === json ? { value: m } : { value: m, masked: true };
};

const nodesOf = (map: ValueMap): ValueNode[] =>
  map.names().flatMap((name): ValueNode[] => {
    const e = map.latest(name);
    // What PlayBlocks tells of a run is said on its branch.
    if (!e || (map.under && name.startsWith('$'))) return [];
    const { attrs, value } = e;
    const node = { name, key: map.address(name), id: map.id(name), attrs };
    if (value instanceof ValueMap) {
      const facts = value.names().filter((n) => n.startsWith('$'));
      const told = Object.fromEntries(facts.map((n) => [n, shown(value.read(n)).value]));
      return [{ ...node, saves: [], values: nodesOf(value), told }];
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

/** Each place a step reads values of, the nearest first, with the scope and the map that hold them. */
function places(from: Scope): (Omit<ValuePlace, 'values'> & { scope?: Scope; map: ValueMap })[] {
  const test = from.find('test');
  const chain: Scope[] = [];
  for (let s: Scope | undefined = from; s; s = s.parent) chain.push(s);
  // A flow in isolation reads nothing of its test, which is told of all the same.
  const unread = !!test && !chain.includes(test);
  if (unread) chain.push(test);
  return [
    // A map with a key is a branch of the place it is in.
    ...chain
      .filter(({ map }) => !map.under)
      .map((scope, i) => ({
        in: scope === test ? 'test' : String(i + 1),
        title: TITLES[scope.kind] ?? maskText(scope.name),
        ...(unread && scope === test ? { unread } : {}),
        ...(scope.readonly ? { locked: true as const } : {}),
        scope,
        map: scope.map,
      })),
    { in: 'run', title: 'the run', map: runMap() },
  ];
}

/** The values there are where a step stands, by the place that holds them: those that hold any. */
export const valueMap = (from: Scope = currentScope()): ValuePlace[] =>
  places(from).flatMap(({ map, scope: _s, ...place }) => {
    const values = nodesOf(map);
    return values.length ? [{ ...place, values }] : [];
  });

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
    const place = places(from).find((p) => p.in === where);
    changeValue(place?.scope ?? from, key, value, { oneEntry: true });
  }
}
