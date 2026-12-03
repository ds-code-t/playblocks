// How values are saved (Dan, 2026-12-02). A saved top-level name is one flat list (its history):
// each save adds to it, saving a list adds its items one by one, and a plain read gives the
// latest. "as one entry" keeps a list whole; "insert into" adds one item to a list at any path;
// "overwrite" replaces a name's whole history with one entry. A nested path (order.status) always
// replaces that one value, so objects are never mangled.
//
// Marks belong to a name (a top-level name or an exact path, never a property name wherever it
// appears): single (every save replaces), constant (a single that can never change, everything
// under it frozen), and filter rules (non-null, non-blank, numbers only, text only) that skip a
// value that does not fit, without an error, and say so in the run log.
import { PbError } from '../registry/index.ts';
import { parsePath } from './path.ts';
import { notifySave, type Scope } from './scope.ts';

export type SaveHow = 'append' | 'overwrite' | 'insert';
export type Rule = 'non-null' | 'non-blank' | 'numbers' | 'text';

export interface SaveOptions {
  /** Keep a list as one entry instead of adding its items one by one. */
  oneEntry?: boolean;
  how?: SaveHow;
  /** Mark the name while saving (the key-name pill's dropdown). */
  mark?: Mark;
}

export interface Mark {
  single?: boolean;
  constant?: boolean;
  rules?: Rule[];
}

interface MarkEntry extends Mark {
  /** Where it was set, for the error a later save gets. */
  where: string;
}

const marks = new WeakMap<Scope, Map<string, MarkEntry>>();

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
    where,
  });
}

/** The marks on a path and on the names above it (a constant covers everything under it). */
export function marksOf(scope: Scope, path: string): MarkEntry[] {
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

function fits(v: unknown, rule: Rule): boolean {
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
      return typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)));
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

/** Save a value under a name or a path, following the saving rules and the name's marks. */
export function saveValue(scope: Scope, path: string, value: unknown, opts: SaveOptions = {}): unknown[] {
  if (opts.mark) markName(scope, path, opts.mark);
  const parts = parsePath(path).map((p) => (typeof p === 'number' ? p : String(p)));
  const head = String(parts[0]);
  const ms = marksOf(scope, path);
  const constant = ms.find((m) => m.constant);
  if (constant && scope.owner(head))
    throw new PbError('E_STATE', `"${path}" is a constant (set in ${constant.where}) and cannot change`, {
      fix: 'save under another name',
    });
  // Filter rules: what does not fit is skipped, not an error.
  const rules = ms.flatMap((m) => m.rules ?? []);
  const items =
    Array.isArray(value) && !opts.oneEntry && opts.how !== 'insert' && parts.length === 1 ? value : [value];
  const kept = items.filter((v) => {
    const broken = rules.find((r) => !fits(v, r));
    if (broken) for (const fn of skipListeners) fn({ key: path, value: v, rule: broken, scope: scope.name });
    return !broken;
  });
  if (!kept.length) return [];
  if (parts.length > 1) {
    // A nested path changes one value inside the name's latest entry.
    const owner = scope.owner(head) ?? scope;
    let root = owner.values.get(head);
    if (root === undefined || root === null || typeof root !== 'object') {
      root = typeof parts[1] === 'number' ? [] : {};
      owner.values.set(head, root);
      owner.history.set(head, [root]);
    }
    let cur = root as Record<string | number, unknown>;
    for (let i = 1; i < parts.length - 1; i++) {
      const k = parts[i];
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
    notifySave({ key: path, value: kept[0], scope: owner.kind, name: owner.name });
    return kept;
  }
  const single = opts.how === 'overwrite' || ms.some((m) => m.single || m.constant);
  if (single) {
    const v = kept[kept.length - 1];
    scope.values.set(head, constant || opts.mark?.constant ? deepFreeze(v) : v);
    scope.history.set(head, [v]);
    notifySave({ key: head, value: v, scope: scope.kind, name: scope.name });
    return [v];
  }
  for (const v of kept) {
    scope.values.set(head, v);
    const h = scope.history.get(head);
    if (h) h.push(v);
    else scope.history.set(head, [v]);
    notifySave({ key: head, value: v, scope: scope.kind, name: scope.name });
  }
  return kept;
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
    const v = owner.values.get(name);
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
      { fix: 'write through a plain path or filter, not a computed value' },
    );
  for (const m of matches) {
    if (Object.isFrozen(m))
      throw new PbError('E_STATE', `a match of "${selector}" is a constant and cannot change`);
  }
  for (const m of matches) (m as Record<string, unknown>)[prop] = value;
  notifySave({ key: `${selector}.${prop}`, value, scope: scope.kind, name: scope.name });
  return matches.length;
}
