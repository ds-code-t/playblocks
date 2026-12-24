// How values are saved. A saved top-level name is one flat list (its history):
// each save adds to it, saving a list adds its items one by one, and a plain read gives the
// latest. "as one entry" keeps a list whole; "insert into" adds one item to a list at any path, and to a
// name's history where what it holds is no list; "overwrite" replaces a name's whole history with one
// entry. A nested path (order.status) always replaces that one value, so objects are never mangled.
//
// Marks belong to a name (a top-level name or an exact path, never a property name wherever it
// appears). The saving rules:
// - keep N with "when full": roll (drop the oldest), ignore (leave it as it is) or error (throw).
//   single is keep 1, roll; constant is keep 1, error (and everything under it frozen).
// - rules (non-null, non-blank, numbers, text) are a contract: a value that breaks one throws,
//   unless that rule is marked "ignore" (the value is skipped, said in the run log, the key keeps
//   its value). "keeping non-blank only" in a sentence is the ignore form; "requiring" throws.
// - secret: the value works as usual and is masked wherever it could leak.
import { isOf, Kept, type ReadAs, standsFor, typeOf } from '../lexicon/index.ts';
import { PbError, valueShort, withArticle } from '../registry/index.ts';
import { type Entry, type MarkSet, ValueMap } from './map.ts';
import { parsePath, type PathPart } from './path.ts';
import { entriesFor, entryNow, notifySave, refuseReadonly, type Scope, sealed } from './scope.ts';
import { relieveHeap } from './valve.ts';
import { copyKept, refuseRing } from './written.ts';

type SaveHow = 'append' | 'overwrite' | 'insert';
type Rule = 'non-null' | 'non-blank' | 'numbers' | 'text';

export interface SaveOptions {
  /** Keep a list as one entry instead of adding its items one by one. */
  oneEntry?: boolean;
  /** An ordered linked map's entry key (default: who wrote it). */
  as?: string;
  how?: SaveHow;
  /** Mark the name while saving (the key-name pill's dropdown). */
  mark?: Mark;
  /** What the value was read as, where it does not say so itself (a number): kept in the record of the save. */
  read?: Pick<ReadAs, 'type' | 'original'>;
}

type WhenFull = 'roll' | 'ignore' | 'error';

export interface Mark {
  single?: boolean;
  constant?: boolean;
  /** Rules that throw when broken. */
  rules?: Rule[];
  /** Rules whose broken values are skipped quietly instead ("keeping non-blank only"). */
  ignore?: Rule[];
  /** How many saved values the key holds (unlimited by default). */
  keep?: number;
  whenFull?: WhenFull;
  /** Masked everywhere it could leak; works as usual in steps. */
  secret?: boolean;
  /**
   * An ordered linked map: each save is one entry, keyed by who
   * wrote it (the innermost named step or flow, else the test) unless the save gives a key; a key
   * written again replaces its entry and moves it last. Read as the last ({{name}}), all
   * ({{$all(name)}}), or by key ({{$linked(name, "key")}}; {{$linked(name)}} is the whole map).
   */
  linked?: boolean;
}

let writer: () => string = () => 'run';

/** Who is writing now (set by the data context: the innermost named step or flow, else the test). */
export function useWriter(fn: () => string): void {
  writer = fn;
}

/** A secret key's value map attributes: masked in logs and in screenshots. */
const MASKED = ['masked in logs', 'masked in screenshots'];

const secretListeners: ((value: unknown, owner?: object) => void)[] = [];
/** Tell of what was saved as a secret, for a test that has it back from another one. */
export function secretAgain(entries: readonly Entry[], owner?: object): void {
  for (const e of entries)
    if (e.attrs.some((a) => MASKED.includes(a))) for (const fn of secretListeners) fn(e.value, owner);
}

/**
 * Be told about each value saved under a secret key (the template module masks it from then on),
 * with the test it belongs to (none: a run or worker value, masked for the rest of the run).
 */
export function onSecretValue(fn: (value: unknown, owner?: object) => void): void {
  secretListeners.push(fn);
}

const skipListeners: ((e: { key: string; value: unknown; rule: Rule; scope: string }) => void)[] = [];

/** Be told about every value a filter rule skipped (run records keep them). */
export function onSkip(fn: (e: { key: string; value: unknown; rule: Rule; scope: string }) => void): void {
  skipListeners.push(fn);
}

/** Mark a name (or an exact path) in a map: single, constant, filter rules. */
function markName(map: ValueMap, path: string, mark: Mark, where: string): void {
  const prev = map.marks.get(path);
  map.marks.set(path, {
    ...prev,
    ...mark,
    rules: [...new Set([...(prev?.rules ?? []), ...(mark.rules ?? [])])],
    ignore: [...new Set([...(prev?.ignore ?? []), ...(mark.ignore ?? [])])],
    where,
  });
}

/** Where a save under a path goes: the map, the name in it, and what of that name's value it changes. */
interface Spot {
  map: ValueMap;
  name: string;
  /** The rest of the path, into the value the name has. */
  part: PathPart[];
  /** The maps whose marks hold for it: its own, and those around it. */
  marked: ValueMap[];
}

const mapsOf = (scope: Scope): ValueMap[] => {
  const out: ValueMap[] = [];
  for (let s: Scope | undefined = scope; s; s = s.parent) out.push(s.map);
  return out;
};

/**
 * A name goes into the scope's own map. A path goes where its first name is: into the map a step's name
 * has, as it is read there (`checkout.total`), or into a part of the value saved under that name.
 */
function spotOf(scope: Scope, path: string, from: Scope): Spot {
  const [head, ...rest] = parsePath(path);
  let name = String(head);
  let part = rest;
  if (!part.length) return { map: scope.map, name, part, marked: mapsOf(scope) };
  const around = mapsOf(from);
  const has = around.find((m) => m.has(name));
  let key = has?.latest(name)?.value;
  if (!(key instanceof ValueMap)) {
    const map = has ?? scope.map;
    return { map, name, part, marked: around.slice(Math.max(0, around.indexOf(map))) };
  }
  let map = key;
  for (;;) {
    map = key;
    name = String(part[0]);
    part = part.slice(1);
    key = map.latest(name)?.value;
    if (!part.length || !(key instanceof ValueMap)) return { map, name, part, marked: [map] };
  }
}

/** The marks on a path and on the names above it (a constant covers everything under it). */
function marksOf({ name, part, marked }: Spot): MarkSet[] {
  const parts = [name, ...part.map(String)];
  const out: MarkSet[] = [];
  for (const { marks } of marked)
    for (let i = parts.length; i > 0; i--) {
      const e = marks.get(parts.slice(0, i).join('.'));
      if (e && (i === parts.length || e.constant)) out.push(e);
    }
  return out;
}

/** Whether a value fits a rule (the "if non-blank" modifier uses this too). */
function fitsRule(given: unknown, rule: Rule): boolean {
  const v = standsFor(given);
  switch (rule) {
    case 'non-null':
      return v !== null && v !== undefined;
    case 'non-blank':
      return (
        v !== null &&
        v !== undefined &&
        !(typeof v === 'string' && !v.trim()) &&
        !(Array.isArray(v) && !v.length)
      );
    case 'numbers':
      return isOf(given, 'number');
    case 'text':
      return typeof v === 'string';
  }
}

function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const x of Object.values(v)) deepFreeze(x);
  }
  return v;
}

/** The refusal to change one part of a value that is one: a date's month, an element's label. */
function whole(v: Kept, path: string): PbError {
  const what = typeOf(v);
  return new PbError(
    'E_INPUT',
    `"${path}" is a part of ${what ? withArticle(what) : 'an element'}, which is not changed by itself`,
    {
      possibleCause:
        'this may be because a date, an amount or a kept element is one value: the whole of it is saved anew under its name',
    },
  );
}

/**
 * Save a value under a name or a path in a scope, following the saving rules and the name's marks. `from`
 * is where a path is read from, when that is a scope inside it.
 */
export function saveValue(
  scope: Scope,
  path: string,
  value: unknown,
  opts: SaveOptions = {},
  from: Scope = scope,
): unknown[] {
  // Keys are trimmed when saved, so a key never starts or ends with a space.
  path = path.trim();
  refuseRing(path, value);
  value = sealed(value, scope);
  const spot = spotOf(scope, path, from);
  const { map, name } = spot;
  // What a run holds as it stood is changed where it stands too. There first: a mark that refuses it does so
  // before anything changed.
  for (const of of map.has(name) ? originsOf(map, name) : copiedFrom(map))
    saveAt({ ...spot, map: of, marked: [of, ...spot.marked] }, scope, path, copyKept(value), opts, false);
  const saved = saveAt(spot, scope, path, value, opts, true);
  // When memory runs low, the largest saved values move to disk (the heap safety valve).
  relieveHeap(scope);
  return saved;
}

/** The maps a copy was made from, the first of them first. */
function copiedFrom({ of }: ValueMap): ValueMap[] {
  return of ? [...copiedFrom(of), of] : [];
}
/** Those that have a name still: a group may have let it go since. */
const originsOf = (map: ValueMap, name: string): ValueMap[] => copiedFrom(map).filter((m) => m.has(name));

/** Save a value in its spot; `tell`: the save is told of, and what a rule skips. */
function saveAt(
  spot: Spot,
  scope: Scope,
  path: string,
  value: unknown,
  opts: SaveOptions,
  tell: boolean,
): unknown[] {
  const { map, name, part } = spot;
  refuseReadonly(scope, map);
  const had = entriesFor(map, name);
  if (opts.mark) markName(map, [name, ...part].join('.'), opts.mark, scope.name);
  const ms = marksOf(spot);
  const constant = ms.find((m) => m.constant);
  if (constant && spot.marked.some((m) => m.has(name)))
    throw new PbError('E_STATE', `"${path}" is a constant (set in ${constant.where}) and cannot change`, {
      possibleCause: 'this may be because a constant keeps its first value',
    });
  // Rules are a contract: a broken one throws, unless it is marked ignore (then the value is skipped).
  const ignored = new Set(ms.flatMap((m) => m.ignore ?? []));
  const rules = [...new Set([...ms.flatMap((m) => m.rules ?? []), ...ignored])];
  const items =
    Array.isArray(value) && !opts.oneEntry && opts.how !== 'insert' && !part.length ? value : [value];
  const fit = items.filter((v) => {
    const broken = rules.find((r) => !fitsRule(v, r));
    if (!broken) return true;
    if (!ignored.has(broken))
      throw new PbError(
        'E_ASSERT',
        `"${path}" takes ${broken} values only; got ${JSON.stringify(v) ?? 'nothing'}`,
        {
          possibleCause: `this may be because the value does not fit the rule saved with the name (a rule marked "ignore" skips such values instead, keeping ${broken} only)`,
        },
      );
    if (tell) for (const fn of skipListeners) fn({ key: path, value: v, rule: broken, scope: scope.name });
    return false;
  });
  if (!fit.length) return [];
  const kept = map.takes(fit);
  const secret = ms.some((m) => m.secret);
  if (secret) {
    const owner = scope.find('test');
    for (const fn of secretListeners) for (const v of kept) fn(v, owner);
  }
  /** Give the name its entries, the last of them saved now, and tell of it. */
  const keep = (entries: Entry[], told: unknown, key = map.address(name)): void => {
    const entry = entries.at(-1)!;
    if (secret) entry.attrs = [...new Set([...entry.attrs, ...MASKED])];
    map.keep(name, entries);
    if (tell) notifySave({ key, value: told, map, name, entry, ...(opts.read ? { read: opts.read } : {}) });
  };
  /** What is saved now, as an entry; a list saved as one value says so. */
  const made = (v: unknown, by?: Pick<Entry, 'writer' | 'nth'>): Entry => ({
    ...entryNow(map, name, v, by),
    ...(opts.oneEntry && Array.isArray(v) ? { list: true as const } : {}),
  });
  let saved = kept;
  if (part.length) {
    // A path changes one value inside the name's latest entry, which is the same entry, saved now again.
    const was = map.read(name);
    const now = entryNow(map, name, withPart(was, part, kept[0], opts.how === 'insert', path));
    const last = now.value === was ? had.pop() : undefined;
    keep(last ? [...had, Object.assign(last, now)] : [now], kept[0], [map.address(name), ...part].join('.'));
  } else if (opts.how === 'insert' && had.at(-1)?.list) {
    // The name holds a list (`set`, `kept whole`): the item goes into it.
    const last = had.pop()!;
    const list = [...(map.read(name) as unknown[]), kept[0]];
    keep([...had, Object.assign(last, entryNow(map, name, list))], kept[0]);
  } else if (opts.how === 'overwrite' || ms.some((m) => m.single || m.constant)) {
    const v = kept[kept.length - 1];
    keep([made(constant ? deepFreeze(v) : v)], v);
    saved = [v];
  } else {
    // A name kept per writer has one entry for each, the newest last.
    const writes = ms.some((m) => m.linked) ? (opts.as ?? writer()) : undefined;
    // keep N, and what happens when it is full.
    const { keep: most = Number.POSITIVE_INFINITY, whenFull = 'roll' } =
      ms.findLast((m) => m.keep !== undefined) ?? {};
    let entries = had;
    // Several are kept together, and so is what is put to them; of a writer's several the last alone stays.
    const last = opts.how === 'insert' ? had.at(-1)?.nth : undefined;
    let nth = writes !== undefined ? undefined : items === value ? 0 : last === undefined ? last : last + 1;
    saved = kept.filter((v) => {
      const at =
        writes === undefined ? -1 : entries.findIndex((e, i) => (e.writer ?? String(i + 1)) === writes);
      const others = at < 0 ? entries : entries.toSpliced(at, 1);
      if (others.length >= most && whenFull === 'ignore') return false;
      if (others.length >= most && whenFull === 'error')
        throw new PbError('E_STATE', `"${path}" keeps ${most} value${most === 1 ? '' : 's'} and is full`, {
          possibleCause:
            'this may be because the name keeps a fixed number of values and does not roll (a rolling one drops the oldest)',
        });
      const room = Math.max(0, others.length - most + 1);
      entries = [...others.slice(room), made(v, { writer: writes, nth })];
      if (nth !== undefined) nth++;
      keep(entries, v);
      return true;
    });
  }
  return saved;
}

/** A value with one part of it changed, or an item put into a list in it: the value itself, or one made for it. */
function withPart(value: unknown, part: PathPart[], v: unknown, insert: boolean, path: string): unknown {
  const made = (next: PathPart): unknown => (typeof next === 'number' ? [] : {});
  const holds = (x: unknown): x is Record<PathPart, unknown> => x !== null && typeof x === 'object';
  const root = holds(value) ? value : made(part[0]);
  let cur = root as Record<PathPart, unknown>;
  if (cur instanceof Kept) throw whole(cur, path);
  for (const [i, k] of part.slice(0, -1).entries()) {
    if (cur[k] instanceof Kept) throw whole(cur[k], path);
    if (!holds(cur[k])) cur[k] = made(part[i + 1]);
    cur = cur[k] as Record<PathPart, unknown>;
  }
  const last = part[part.length - 1];
  if (!insert) cur[last] = v;
  else {
    cur[last] ??= [];
    if (!Array.isArray(cur[last]))
      throw new PbError('E_INPUT', `"${path}" is not a list; insert into needs a list`);
    (cur[last] as unknown[]).push(v);
  }
  return root;
}

/** What a map with a key holds, as one object of the very values that are saved in it. */
const asStored = (map: ValueMap): Record<string, unknown> =>
  Object.fromEntries(
    map.names().map((k) => {
      const v = map.held(k);
      return [k, v instanceof ValueMap ? asStored(v) : v];
    }),
  );

/**
 * Write a value into every match of a query (users[role="admin"].status): the selector finds
 * stored objects and the last name is set on each. Only stored data can be written: if any match
 * is something the query built (a computed value), nothing changes and the error names it. A
 * query that finds nothing writes nothing. What a run holds as it stood is written where it stands too.
 */
export function writeMatches(
  scope: Scope,
  selector: string,
  prop: string,
  value: unknown,
  run: (query: string, input: Record<string, unknown>) => unknown,
  roots: (query: string) => string[],
): number {
  const around = mapsOf(scope);
  const from = roots(selector).flatMap((name) => {
    const map = around.find((m) => m.has(name));
    return map ? [{ name, map }] : [];
  });
  const write = (names: typeof from, v: unknown): number | undefined =>
    writeIn(names, selector, prop, v, (input) => run(selector, input));
  let wrote: number | undefined;
  const origins = from.map(({ name, map }) => originsOf(map, name));
  for (let k = 0; origins.some((maps) => maps[k]); k++)
    wrote = write(
      from.map(({ name, map }, i) => ({ name, map: origins[i][k] ?? map })),
      copyKept(value),
    );
  const matches = write(from, value) ?? wrote;
  if (matches === undefined) return 0;
  notifySave({ key: `${selector}.${prop}`, value, map: from[0]?.map ?? scope.map, name: prop });
  return matches;
}

/** Write a value into every match of a query over these names; gives back how many, undefined where it finds none. */
function writeIn(
  names: readonly { name: string; map: ValueMap }[],
  selector: string,
  prop: string,
  value: unknown,
  run: (input: Record<string, unknown>) => unknown,
): number | undefined {
  const input: Record<string, unknown> = {};
  const stored = new Set<unknown>();
  const collect = (v: unknown) => {
    if (!v || typeof v !== 'object' || stored.has(v)) return;
    stored.add(v);
    for (const x of Object.values(v)) collect(x);
  };
  for (const { name, map } of names) {
    const v = map.held(name);
    if (v === undefined) continue;
    const step = v instanceof ValueMap ? asStored(v) : undefined;
    input[name] = step ?? v;
    for (const x of step ? Object.values(step) : [v]) collect(x);
  }
  const found = run(input);
  if (found === undefined) return undefined;
  const matches = Array.isArray(found) && !stored.has(found) ? found : [found];
  const bad = matches.filter((m) => !stored.has(m));
  if (bad.length)
    throw new PbError(
      'E_INPUT',
      `${bad.length} match${bad.length === 1 ? ' is' : 'es are'} not stored data (the query computed ${valueShort(bad[0])}); nothing was changed`,
      {
        possibleCause:
          'this may be because the query computes its matches, so there is nothing stored to write to (a plain path or filter has)',
      },
    );
  for (const m of matches) {
    if (m instanceof Kept) throw whole(m, `${selector}.${prop}`);
    if (Object.isFrozen(m))
      throw new PbError('E_STATE', `a match of "${selector}" is a constant and cannot change`);
  }
  for (const m of matches) (m as Record<string, unknown>)[prop] = value;
  return matches.length;
}
