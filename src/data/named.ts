// Named and saved elements: keeping one under a name, and finding it again. What one is, and what it
// holds, is in `element.ts`.
import { PbError } from '../registry/index.ts';
import { currentScope, withScope } from './context.ts';
import { AsyncDefinitionNeeded, onlyAsked } from './definitions.ts';
import { NamedElement, thingKept } from './element.ts';
import { lookUpAlong, mapHolding } from './lookup.ts';
import { ValueMap } from './map.ts';
import { type PathPart, selectPath } from './path.ts';
import type { Scope } from './scope.ts';
import { copyKept } from './written.ts';

/** Name an element in a scope (the current step by default), as `as "order"` does. */
export function nameElement(name: string, el: NamedElement, scope: Scope = currentScope()): NamedElement {
  const n = name.trim();
  if (!n) throw new PbError('E_INPUT', 'a name is empty');
  scope.set(n, el);
  return el;
}

/**
 * The named element a name reads from here, if it holds one; with an index, the one at that place in
 * what was saved under the name (`rows[1]`, the second of `save every Row as "rows"`), and with a path the part
 * of a map that is one (`order.buyer`). `layers`: those the reference is pinned to (`{{run: order}}`).
 */
export function namedElement(
  name: string,
  from: Scope = currentScope(),
  layers?: readonly string[],
): NamedElement | undefined {
  const { found, rest: path } = asked(name, from, layers);
  const [at] = path;
  let v = gives(found?.value, at);
  if (typeof at === 'number') {
    const saved = found?.entries ?? [];
    const all = saved.length > 1 || !Array.isArray(v) ? saved : v;
    v = all[at < 0 ? all.length + at : at];
    path.shift();
  }
  v = within(v, path);
  return v instanceof NamedElement ? v : undefined;
}
/** What a name holds, only asked. One that has to be waited for keeps nothing before it is there. */
function asked(name: string, from: Scope, layers?: readonly string[]): ReturnType<typeof lookUpAlong> {
  try {
    return onlyAsked(() => lookUpAlong(name, from, { layers }));
  } catch (e) {
    if (e instanceof AsyncDefinitionNeeded) return { rest: [] };
    throw e;
  }
}
/** What a name on its own reads, or by a place in it: of what ran under it, what that gave. */
const gives = (value: unknown, part: PathPart | undefined): unknown =>
  value instanceof ValueMap && typeof part !== 'string' && value.has('$RETURN')
    ? value.read('$RETURN')
    : value;
/** What stands at a path in a map or a list, and nothing where that leads into a kept thing, whose parts are values. */
function within(value: unknown, path: readonly PathPart[]): unknown {
  let v = value;
  for (const part of path) v = v instanceof NamedElement ? undefined : selectPath(v, [part]);
  return v;
}

/**
 * What a name keeps together, read from here: those its last save kept, where it kept several (`save every Row
 * as "rows"`), or the items of a list; `from` is the place of the first among all that is saved under it.
 * Undefined for a name that keeps one thing by itself. `layers`: as in `namedElement`.
 */
export function keptTogether(
  name: string,
  scope: Scope = currentScope(),
  layers?: readonly string[],
): { values: unknown[]; from: number } | undefined {
  const { found, rest: path } = asked(name, scope, layers);
  const value = within(gives(found?.value, path[0]), path);
  if (Array.isArray(value)) return { values: value, from: 0 };
  const from = path.length ? undefined : found?.together;
  return from === undefined ? undefined : { values: found!.entries!.slice(from), from };
}

/**
 * Names as they stand here now, for what is written with them to be read so later on, whatever is saved under
 * them by then: gives what runs a function where they hold what they hold now. A name nothing is saved under is
 * read as it stands by then.
 */
export function asTheyStand(names: readonly string[], from: Scope = currentScope()): <T>(fn: () => T) => T {
  const then = names.flatMap((name) => {
    const entries = mapHolding(name, from)
      ?.entries(name)
      ?.map((e) => ({ ...e, value: copyKept(e.value) }));
    return entries ? [{ name, entries }] : [];
  });
  if (!then.length) return (fn) => fn();
  return (fn) =>
    withScope('step', 'names as they stood', () => {
      const { map } = currentScope();
      for (const { name, entries } of then) map.keep(name, [...entries]);
      return fn();
    });
}

/** What happens when `.live` or `.query` falls back to the other: a warning (default), an error, or quietly. */
type FallbackMode = 'warn' | 'error' | 'silent';
let fallbackMode: () => FallbackMode = () => 'warn';
/** Set by the steps module from the block settings (`namedFallback`). */
export function useNamedFallback(fn: () => FallbackMode): void {
  fallbackMode = fn;
}

/** How each live property finds an element (the steps module gives the page's ways). */
interface NamedFinders<T> {
  byKey(el: NamedElement): Promise<T | undefined>;
  byDescription(el: NamedElement): Promise<T | undefined>;
}

/** What finding a named element gave: the thing found, the way that found it, and any fallback warning. */
interface NamedFound<T> {
  found: T;
  via: 'live' | 'query';
  warning?: string;
}

const warnListeners: ((w: string) => void)[] = [];
/** Be told about fallbacks (the step is flagged, the run log noted). */
export function onNamedFallback(fn: (w: string) => void): void {
  warnListeners.push(fn);
}

/**
 * Find a named element again through `.live` (identity) or `.query` (its description). One that
 * cannot be found falls back to the other with a warning, by the fallback setting; never silently
 * unless the setting says so. Neither found: an error naming both.
 */
export async function findNamed<T>(
  name: string,
  el: NamedElement,
  via: 'live' | 'query',
  finders: NamedFinders<T>,
): Promise<NamedFound<T>> {
  const first = via === 'live' ? finders.byKey : finders.byDescription;
  const other = via === 'live' ? finders.byDescription : finders.byKey;
  const hit = await first(el);
  if (hit !== undefined) return { found: hit, via };
  const mode = fallbackMode();
  const otherVia = via === 'live' ? 'query' : 'live';
  const { description } = thingKept(el);
  const why =
    via === 'live'
      ? `{{${name}.live}} is not on the page by its identity; {{${name}.query}} (its description, ${description}) is used instead`
      : `{{${name}.query}} (${description}) finds nothing now; {{${name}.live}} (the same element by identity) is used instead`;
  if (mode === 'error')
    throw new PbError(
      'E_STATE',
      why.replace(/ is used instead$/, ' would be used, but the fallback setting is error'),
      {
        possibleCause: 'this may be because the element moved or changed since it was named',
      },
    );
  const back = await other(el);
  if (back === undefined)
    throw new PbError(
      'E_NOT_FOUND',
      `{{${name}}} is found neither by its identity nor by its description (${description})`,
      {
        possibleCause: 'this may be because the element is gone from the page since it was named',
      },
    );
  if (mode === 'warn') for (const fn of warnListeners) fn(why);
  return { found: back, via: otherVia, ...(mode === 'warn' ? { warning: why } : {}) };
}
