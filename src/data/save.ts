// How values are saved. A saved top-level name is one flat list (its history):
// each save adds to it, saving a list adds its items one by one, and a plain read gives the
// latest. "as one entry" keeps a list whole; "insert into" adds one item to a list at any path;
// "overwrite" replaces a name's whole history with one entry. A nested path (order.status) always
// replaces that one value, so objects are never mangled.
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
import { PbError } from '../registry/index.ts';
import { parsePath } from './path.ts';
import { notifySave, type Scope } from './scope.ts';
import { refuseRing } from './written.ts';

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

/** The entries of an ordered linked map as one object, in order (key -> value). */
export function linkedEntries(
  keys: string[] | undefined,
  values: unknown[] | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!keys || !values) return out;
  keys.forEach((k, i) => {
    out[k] = values[i];
  });
  return out;
}

interface MarkEntry extends Mark {
  /** Where it was set, for the error a later save gets. */
  where: string;
}

const marks = new WeakMap<Scope, Map<string, MarkEntry>>();

/** A secret key's value map attributes: masked in logs and in screenshots. */
const MASKED = ['masked in logs', 'masked in screenshots'];

const secretListeners: ((value: unknown, owner?: object) => void)[] = [];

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

/** Mark a name (or an exact path) in a scope: single, constant, filter rules. */
export function markName(scope: Scope, path: string, mark: Mark, where = scope.name): void {
  let m = marks.get(scope);
  if (!m) {
    m = new Map();
    marks.set(scope, m);
  }
  const prev = m.get(path);
  m.set(path, {
    ...prev,
    ...mark,
    rules: [...new Set([...(prev?.rules ?? []), ...(mark.rules ?? [])])],
    ignore: [...new Set([...(prev?.ignore ?? []), ...(mark.ignore ?? [])])],
    where,
  });
}

/** The marks on a path and on the names above it (a constant covers everything under it). */
function marksOf(scope: Scope, path: string): MarkEntry[] {
  const parts = parsePath(path).map(String);
  const out: MarkEntry[] = [];
  for (let s: Scope | undefined = scope; s; s = s.parent) {
    const m = marks.get(s);
    if (!m) continue;
    for (let i = parts.length; i > 0; i--) {
      const p = parts.slice(0, i).join('.');
      const e = m.get(p);
      if (e && (i === parts.length || e.constant)) out.push(e);
    }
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
    `"${path}" is a part of ${what ? `a ${what}` : 'an element'}, which is not changed by itself`,
    {
      possibleCause:
        'this may be because a date, an amount or a kept element is one value: the whole of it is saved anew under its name',
    },
  );
}

/** Save a value under a name or a path, following the saving rules and the name's marks. */
export function saveValue(scope: Scope, path: string, value: unknown, opts: SaveOptions = {}): unknown[] {
  // Keys are trimmed when saved, so a key never starts or ends with a space.
  path = path.trim();
  refuseRing(path, value);
  if (opts.mark) markName(scope, path, opts.mark);
  const read = opts.read ? { read: opts.read } : {};
  const parts = parsePath(path).map((p) => (typeof p === 'number' ? p : String(p)));
  const head = String(parts[0]);
  const ms = marksOf(scope, path);
  const constant = ms.find((m) => m.constant);
  if (constant && scope.owner(head))
    throw new PbError('E_STATE', `"${path}" is a constant (set in ${constant.where}) and cannot change`, {
      possibleCause: 'this may be because a constant keeps its first value',
    });
  // Rules are a contract: a broken one throws, unless it is marked ignore (then the value is skipped).
  const ignored = new Set(ms.flatMap((m) => m.ignore ?? []));
  const rules = [...new Set([...ms.flatMap((m) => m.rules ?? []), ...ignored])];
  const items =
    Array.isArray(value) && !opts.oneEntry && opts.how !== 'insert' && parts.length === 1 ? value : [value];
  const kept = items.filter((v) => {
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
    for (const fn of skipListeners) fn({ key: path, value: v, rule: broken, scope: scope.name });
    return false;
  });
  if (!kept.length) return [];
  if (ms.some((m) => m.secret)) {
    const owner = scope.find('test');
    for (const fn of secretListeners) for (const v of kept) fn(v, owner);
  }
  const secret = ms.some((m) => m.secret);
  if (parts.length > 1) {
    // A nested path changes one value inside the name's latest entry.
    const owner = scope.owner(head) ?? scope;
    let root = owner.read(head);
    if (root === undefined || root === null || typeof root !== 'object') {
      root = typeof parts[1] === 'number' ? [] : {};
      owner.values.set(head, root);
      owner.history.set(head, [root]);
    } else if (root !== owner.values.get(head)) {
      // Read back from disk (the heap safety valve moved it): it is the latest entry again.
      owner.values.set(head, root);
      const h = owner.history.get(head);
      if (h?.length) h[h.length - 1] = root;
    }
    let cur = root as Record<string | number, unknown>;
    if (root instanceof Kept) throw whole(root, path);
    for (let i = 1; i < parts.length - 1; i++) {
      const k = parts[i];
      if (cur[k] instanceof Kept) throw whole(cur[k], path);
      if (cur[k] === undefined || cur[k] === null || typeof cur[k] !== 'object')
        cur[k] = typeof parts[i + 1] === 'number' ? [] : {};
      cur = cur[k] as Record<string | number, unknown>;
    }
    const last = parts[parts.length - 1];
    if (opts.how === 'insert') {
      if (cur[last] === undefined) cur[last] = [];
      if (!Array.isArray(cur[last]))
        throw new PbError('E_INPUT', `"${path}" is not a list; insert into needs a list`);
      (cur[last] as unknown[]).push(kept[0]);
    } else cur[last] = kept[0];
    owner.noteSaved(head);
    if (secret) owner.mark(head, ...MASKED);
    notifySave({ key: path, value: kept[0], scope: owner.kind, name: owner.name, ...read });
    return kept;
  }
  const single = opts.how === 'overwrite' || ms.some((m) => m.single || m.constant);
  if (single) {
    const v = kept[kept.length - 1];
    scope.values.set(head, constant || opts.mark?.constant ? deepFreeze(v) : v);
    scope.history.set(head, [v]);
    scope.noteSaved(head);
    if (secret) scope.mark(head, ...MASKED);
    notifySave({ key: head, value: v, scope: scope.kind, name: scope.name, ...read });
    return [v];
  }
  // keep N, and what happens when it is full.
  const limited = [...ms].reverse().find((m) => m.keep !== undefined);
  if (ms.some((m) => m.linked)) {
    // An ordered linked map: one entry per key, the newest last.
    const key = opts.as ?? writer();
    const saved: unknown[] = [];
    for (const v of kept) {
      const h = [...(scope.history.get(head) ?? [])];
      const keys = [...(scope.linked.get(head) ?? h.map((_, i) => String(i + 1)))];
      const at = keys.indexOf(key);
      if (at >= 0) {
        keys.splice(at, 1);
        h.splice(at, 1);
      } else if (limited?.keep !== undefined && h.length >= limited.keep) {
        if ((limited.whenFull ?? 'roll') === 'ignore') continue;
        if (limited.whenFull === 'error')
          throw new PbError('E_STATE', `"${path}" keeps ${limited.keep} entries and is full`);
        keys.splice(0, h.length - limited.keep + 1);
        h.splice(0, h.length - limited.keep + 1);
      }
      h.push(v);
      keys.push(key);
      scope.history.set(head, h);
      scope.linked.set(head, keys);
      scope.values.set(head, v);
      scope.noteSaved(head);
      if (secret) scope.mark(head, ...MASKED);
      saved.push(v);
      notifySave({ key: head, value: v, scope: scope.kind, name: scope.name, ...read });
    }
    return saved;
  }
  const keep = limited?.keep;
  const full: WhenFull = limited?.whenFull ?? 'roll';
  const saved: unknown[] = [];
  for (const v of kept) {
    const h = scope.history.get(head) ?? [];
    if (keep !== undefined && h.length >= keep) {
      if (full === 'ignore') continue;
      if (full === 'error')
        throw new PbError('E_STATE', `"${path}" keeps ${keep} value${keep === 1 ? '' : 's'} and is full`, {
          possibleCause:
            'this may be because the name keeps a fixed number of values and does not roll (a rolling one drops the oldest)',
        });
      h.splice(0, h.length - keep + 1);
    }
    h.push(v);
    scope.history.set(head, h);
    scope.values.set(head, v);
    scope.noteSaved(head);
    if (secret) scope.mark(head, ...MASKED);
    saved.push(v);
    notifySave({ key: head, value: v, scope: scope.kind, name: scope.name, ...read });
  }
  return saved;
}

/**
 * Write a value into every match of a query (users[role="admin"].status): the selector finds
 * stored objects and the last name is set on each. Only stored data can be written: if any match
 * is something the query built (a computed value), nothing changes and the error names it. A
 * query that finds nothing writes nothing.
 */
export function writeMatches(
  scope: Scope,
  selector: string,
  prop: string,
  value: unknown,
  run: (query: string, input: Record<string, unknown>) => unknown,
  roots: (query: string) => string[],
): number {
  const input: Record<string, unknown> = {};
  const stored = new Set<unknown>();
  const collect = (v: unknown) => {
    if (!v || typeof v !== 'object' || stored.has(v)) return;
    stored.add(v);
    for (const x of Object.values(v)) collect(x);
  };
  for (const name of roots(selector)) {
    const owner = scope.owner(name);
    if (!owner) continue;
    const v = owner.read(name);
    input[name] = v;
    collect(v);
  }
  const found = run(selector, input);
  if (found === undefined) return 0;
  const matches = Array.isArray(found) && !stored.has(found) ? found : [found];
  const bad = matches.filter((m) => !stored.has(m));
  if (bad.length)
    throw new PbError(
      'E_INPUT',
      `${bad.length} match${bad.length === 1 ? ' is' : 'es are'} not stored data (the query computed ${JSON.stringify(bad[0]).slice(0, 80)}); nothing was changed`,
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
  notifySave({ key: `${selector}.${prop}`, value, scope: scope.kind, name: scope.name });
  return matches.length;
}
