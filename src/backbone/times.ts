// The time a claim looks back over: `was "Saving" in the last 5 seconds`.
//
// It is written as a noun (`the last 5 seconds`) and ends the claim, whatever the claim ends with: a state,
// a written or stored value, a sum, the second of two ends, a noun with all that describes it. The grammar
// gives it to what stands right before it, as it gives any `in`; here the claim gets it back. In front of a
// line it is of every step after it (`in the last 5 seconds, …`). Anywhere else nothing looks back over it,
// so no line has it there.
import type { Reading, ReadingNode } from './engine.ts';

type N = ReadingNode & Record<string, unknown>;
const isNode = (v: unknown): v is N => !!v && typeof v === 'object' && !Array.isArray(v) && 'is' in v;
const base = (n: N): string => n.is.split('/')[0];

/** The part of each claim that may end it: what it is held against, or what says where or when. */
const ENDS: Record<string, string> = {
  'claim.state.where': 'where',
  'alone.claim.where': 'where',
  'claim.is': 'what',
  'claimverb.claim': 'obj',
  'order.claim': 'obj',
  'relation.claim': 'obj',
  'span.claim': 'to',
};

/** The claims with a time of their own, and each without it. */
const TIMED: Record<string, string> = {
  'span.when': 'span.claim',
  'claim.state.when': 'claim.state.where',
  'alone.claim.when': 'alone.claim.where',
};

/** A filter that says a time: `in the last 5 seconds`. */
const saysTime = (f: unknown): f is N => isNode(f) && base(f) === 'relation.filter' && isTime(f.obj);
const isTime = (o: unknown): o is N => isNode(o) && base(o) === 'noun.window';
/** A length of time where a place stands: `is visible for 3 seconds`, `is in 5 seconds`. */
const saysLength = (x: N): boolean =>
  /^relation\.(filter|claim)$/.test(base(x)) && isNode(x.obj) && base(x.obj) === 'lit.amount';

interface TimedClaim {
  time: ReadingNode;
  /** The claim without it. */
  rest: ReadingNode;
  /** What of the reading stands otherwise in `rest`, or not at all: the filters on the way to the time. */
  read: ReadingNode[];
}

/** The time a claim ends with, and the claim without it; undefined for one that ends with none. */
export function timeOfClaim(claim: ReadingNode): TimedClaim | undefined {
  const read: N[] = [];
  let time: N | undefined;
  /** What stands there without the time it ends with, or itself. */
  const without = (x: unknown): unknown => {
    if (Array.isArray(x)) {
      const last = without(x.at(-1));
      return time ? [...x.slice(0, -1), last] : x;
    }
    if (!isNode(x)) return x;
    if (isTime(x.when)) {
      time = x.when;
      return x.head;
    }
    // It ends with the amount added to it, which says no time.
    if ('adds' in x) return x;
    const filters = [x.filters].flat().filter((f) => f !== undefined);
    const f = filters.at(-1);
    if (saysTime(f)) {
      time = f.obj as N;
      read.push(f);
      const { filters: _, ...bare } = x;
      return filters.length > 1 ? { ...x, filters: filters.slice(0, -1) } : bare;
    }
    // Nothing of it says a time itself: the last thing said of it may.
    const [holder, key] = isNode(f)
      ? [f, 'to' in f ? 'to' : 'obj']
      : [x, ['items', 'of'].find((k) => k in x) ?? ''];
    if (!(key in holder)) return x;
    const inside = without(holder[key]);
    if (!time) return x;
    if (holder === x) return { ...x, [key]: inside };
    read.push(holder);
    return { ...x, filters: [...filters.slice(0, -1), { ...holder, [key]: inside }] };
  };
  const n = claim as N;
  // Between two ends, and after a place, the time is the claim's own.
  const untimed = TIMED[base(n)];
  if (untimed) {
    const { when, ...rest } = n;
    return { time: when as N, rest: { ...rest, is: n.is.replace(base(n), untimed) } as N, read: [] };
  }
  const end = ENDS[base(n)];
  if (!end || n[end] === undefined) return undefined;
  if (saysTime(n[end])) {
    const { [end]: f, ...rest } = n;
    return { time: (f as N).obj as N, rest: rest as N, read: [f as N] };
  }
  const rest = without(n[end]);
  return time && { time, rest: { ...n, [end]: rest } as N, read };
}

/** Whether a claim says how something stood, not how it stands. */
const looksBack = (n: N): boolean =>
  n.is.endsWith('/past') || (isNode(n.tense) && n.tense.is.endsWith('/past'));

const anyLooksBack = (x: unknown): boolean =>
  Array.isArray(x)
    ? x.some(anyLooksBack)
    : isNode(x) && (looksBack(x) || Object.values(x).some((v) => typeof v === 'object' && anyLooksBack(v)));

/** The first time of a reading that nothing looks back over, or that lasts, where it stands and why. */
export function idleTime(reading: Reading | Reading[]): { at: number; message: string } | undefined {
  const used = new Set<unknown>();
  let idle: { at: number; message: string } | undefined;
  const look = (x: unknown): void => {
    if (idle) return;
    if (Array.isArray(x)) for (const y of x) look(y);
    if (!isNode(x)) return;
    if (saysLength(x))
      idle = {
        at: x.at,
        message:
          'nothing stands in a length of time, and no claim lasts one: a step waits by itself for what it needs, `wait for 3 seconds` lets time go by, and `was not visible in the last 3 seconds` looks back over it',
      };
    const time = timeOfClaim(x)?.time;
    if (time && !used.has(time)) {
      used.add(time);
      if (!looksBack(x))
        idle = {
          at: time.at,
          message:
            'a claim about now looks back over no time: how it stood is asked with `was`, or a verb in the past (`was visible in the last 5 seconds`)',
        };
    }
    // In front of a line it is of the steps after it, one of which looks back.
    if (base(x) === 'opener' && isNode(x.head))
      for (const f of [x.head.filters].flat()) if (saysTime(f)) used.add(f.obj);
    if (base(x) === 'chain.opener' && x.then !== undefined && !anyLooksBack(x.then)) {
      const head = isNode(x.opener) && isNode(x.opener.head) ? x.opener.head : undefined;
      const f = [head?.filters].flat().find(saysTime);
      if (f) noClaim(f.obj as N);
    }
    if (saysTime(x) && !used.has(x.obj)) noClaim(x.obj as N);
    if (isTime(x.when) && !used.has(x.when)) noClaim(x.when);
    for (const [k, v] of Object.entries(x)) if (k !== 'is' && k !== 'at') look(v);
  };
  const noClaim = (time: N): void => {
    idle ??= {
      at: time.at,
      message:
        'a time ends a claim that looks back (`was "Saving" in the last 5 seconds`), or stands in front of the line (`in the last 5 seconds, …`): nothing here looks back over it',
    };
  };
  look(reading);
  return idle;
}
