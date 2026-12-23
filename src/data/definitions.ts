// Caching lives in the definition.
//
// A value that is worked out (a timestamp, a GUID, a call) is a definition: a function whose own
// logic decides, each time its name is used, whether to hand back its last value or make a new one.
// It sees its last value and when it was made, and the step, loop and test it is running in (keys,
// the pass number). PlayBlocks ships ready-made ones (`cache.oncePerPass`, `oncePerStep`,
// `oncePerTest`, `forTime`, `once`) and generators with options (`generate.guid`, ...); a project
// writes its own. Saving the value again under another key freezes it. No special syntax.
//
// A step's own definitions (written in a spec as `given` lines): definitions belonging to one step. They never run
// on their own; their names belong to that step and its nested steps, gone when the step finishes;
// they are referenced the normal way ({{A}}) and, like every definition, worked out only when used.
// A profile is a collection of the same definition blocks (`defineValue` here, project-wide).
import { randomBytes, randomInt } from 'node:crypto';
import { durationMs } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { currentScope, getTestScope } from './context.ts';
import type { Scope } from './scope.ts';

/** Where a definition is being used: identities, not names, so two passes never look alike. */
interface DefinitionKeys {
  /** The scope the name is read from (the step using it). */
  step: number;
  /** The nearest loop's scope, if any. */
  loop?: number;
  /** That loop's pass number (from 1). */
  pass?: number;
  /** The test, if any. */
  test?: number;
}

export interface DefinitionContext {
  /** The definition's name. */
  name: string;
  /** Its last value (undefined before the first). */
  last: unknown;
  /** When the last value was made (ms since the epoch). */
  lastAt?: number;
  /** Where the last value was made. */
  lastKeys?: DefinitionKeys;
  /** How many values it has made so far. */
  made: number;
  /** Where it is being used now. */
  keys: DefinitionKeys;
  /** Now (ms since the epoch). */
  now: number;
  /** Hand back the last value (the trace says "cached"). */
  keep(): unknown;
}

export type DefinitionFn = (ctx: DefinitionContext) => unknown;

/** A definition: its function and what it remembers between uses. */
export interface Definition {
  name: string;
  fn: DefinitionFn;
  /** The kind of value it gives, written as a slot of a line writes it (`money`, `red/blue`). */
  gives?: string;
  /** What it gives as it is written, where that is no code's to say: its references are read with it. */
  says?: unknown;
  /** Async definitions (a subflow) are worked out by settleDefinitions before a template reads them. */
  async?: boolean;
  last?: unknown;
  lastAt?: number;
  lastKeys?: DefinitionKeys;
  made: number;
  /** A promise made by a read that could not wait for it (settleDefinition awaits it). */
  pending?: Promise<unknown>;
  /** Values waiting for the next reads (a settled async value, or what a read before them made, `told` with it). */
  settled?: { value: unknown; told?: boolean }[];
  /**
   * A value held for one phrase of a step (holdDefinitions): every read while it is held gives it,
   * the first one fresh and the rest cached, so an async definition settled before the phrase is
   * read by the phrase's synchronous resolves without running again.
   */
  held?: { value: unknown; used: boolean };
}

const ids = new WeakMap<Scope, number>();
let idSeq = 0;
const idOf = (s: Scope): number => {
  let n = ids.get(s);
  if (n === undefined) ids.set(s, (n = ++idSeq));
  return n;
};

/** Loops and their pass numbers (repeat and `for` mark their scope). */
const loops = new WeakMap<Scope, { pass: number }>();

/** Mark a scope as a loop (its passes share it). */
export function markLoop(scope: Scope): void {
  if (!loops.has(scope)) loops.set(scope, { pass: 0 });
}
/** Set the pass a loop is on (from 1). */
export function setLoopPass(scope: Scope, pass: number): void {
  const l = loops.get(scope);
  if (l) l.pass = pass;
  else loops.set(scope, { pass });
}
/** The nearest loop around a scope, with its pass. */
function nearestLoop(from: Scope = currentScope()): { scope: Scope; pass: number } | undefined {
  for (let s: Scope | undefined = from; s; s = s.parent) {
    const l = loops.get(s);
    if (l) return { scope: s, pass: l.pass };
  }
  return undefined;
}

/** The keys of where a name is being used now. */
function definitionKeys(from: Scope = currentScope()): DefinitionKeys {
  const loop = nearestLoop(from);
  let test: Scope | undefined;
  for (let s: Scope | undefined = from; s; s = s.parent) if (s.kind === 'test') test = s;
  test ??= getTestScope();
  return {
    step: idOf(from),
    ...(loop ? { loop: idOf(loop.scope), pass: loop.pass } : {}),
    ...(test ? { test: idOf(test) } : {}),
  };
}

const KEEP = Symbol('keep');

/** What reads a value as the kind its definition says it gives: the steps module's, which knows the kinds. */
let givenAs: (v: unknown, gives: string, name: string) => unknown = (v) => v;
export function onGives(read: typeof givenAs): void {
  givenAs = read;
}
/** What a definition made, as the kind it says. */
const made = (def: Definition, v: unknown): unknown =>
  def.gives === undefined ? v : givenAs(v, def.gives, def.name);

/** What one use of a definition gave, and whether it was the last value (cached) or a new one. */
interface DefinitionUse {
  value: unknown;
  cached: boolean;
}

const useListeners: ((e: { name: string; cached: boolean }) => void)[] = [];
/** Be told about each use of a definition (the trace says cached or fresh). */
export function onDefinitionUse(fn: (e: { name: string; cached: boolean }) => void): void {
  useListeners.push(fn);
}

/** Use a definition now: run its function, which decides to keep its last value or make a new one. */
export function useDefinition(def: Definition, from: Scope = currentScope()): DefinitionUse {
  let value: unknown;
  let cached = false;
  let told = false;
  if (def.held) {
    value = def.held.value;
    cached = def.held.used;
    def.held.used = true;
  } else if (def.settled?.length) {
    ({ value, told = false } = def.settled.shift()!);
  } else {
    // A known async definition is never started by a synchronous read.
    if (def.async) throw new AsyncDefinitionNeeded(def);
    const keys = definitionKeys(from);
    const ctx: DefinitionContext = {
      name: def.name,
      last: def.last,
      lastAt: def.lastAt,
      lastKeys: def.lastKeys,
      made: def.made,
      keys,
      now: Date.now(),
      keep: () => KEEP,
    };
    const out = def.fn(ctx);
    if (out instanceof Promise) {
      out.catch(() => {});
      def.pending = out;
      def.async = true;
      throw new AsyncDefinitionNeeded(def);
    }
    if (out === KEEP) {
      value = def.last;
      cached = true;
    } else {
      value = made(def, out);
      def.last = value;
      def.lastAt = ctx.now;
      def.lastKeys = keys;
      def.made++;
    }
  }
  attempt?.push({ def, value });
  if (!told) for (const fn of useListeners) fn({ name: def.name, cached });
  return { value, cached };
}

/** Thrown when a template reads an async definition (a subflow) that is not settled yet; `told` where it has a better reason. */
export class AsyncDefinitionNeeded extends PbError {
  readonly definition: Definition;
  constructor(
    def: Definition,
    told = {
      msg: `{{${def.name}}} is worked out by an async definition`,
      possibleCause:
        'this may be because an async definition (a subflow) is read synchronously; it is read with resolveAsync, or by a step, which settles it first',
    },
  ) {
    super('E_TEMPLATE', told.msg, { possibleCause: told.possibleCause });
    this.definition = def;
  }
}

/** Uses of definitions during one attempt at a template (resolveAsync replays them on a retry). */
let attempt: { def: Definition; value: unknown }[] | undefined;

/** Start noting definition uses (resolveAsync). */
export function beginDefinitionAttempt(): { def: Definition; value: unknown }[] {
  attempt = [];
  return attempt;
}
/**
 * Stop noting; with `replay`, every value made in the attempt is handed back again on the next reads. What
 * none of them takes is let go by what this returns.
 */
export function endDefinitionAttempt(
  log: { def: Definition; value: unknown }[],
  replay: boolean,
): () => void {
  attempt = undefined;
  // One that is held is there for every read as it is.
  const back = replay
    ? log.flatMap(({ def, value }) => (def.held ? [] : [{ def, its: { value, told: true } }]))
    : [];
  for (const { def, its } of back) (def.settled ??= []).push(its);
  return () => {
    for (const { def, its } of back) def.settled = def.settled?.filter((x) => x !== its);
  };
}

/**
 * Work out an async definition now (a step does it before it resolves its templates), so the next
 * read hands the value back synchronously. The function decides as always.
 */
export async function settleDefinition(def: Definition, from: Scope = currentScope()): Promise<void> {
  const keys = definitionKeys(from);
  const ctx: DefinitionContext = {
    name: def.name,
    last: def.last,
    lastAt: def.lastAt,
    lastKeys: def.lastKeys,
    made: def.made,
    keys,
    now: Date.now(),
    keep: () => KEEP,
  };
  const p = def.pending;
  def.pending = undefined;
  const out = await (p ?? def.fn(ctx));
  if (out === KEEP) {
    (def.settled ??= []).push({ value: def.last });
    return;
  }
  def.last = made(def, out);
  def.lastAt = ctx.now;
  def.lastKeys = keys;
  def.made++;
  (def.settled ??= []).push({ value: def.last });
}

const scopeDefs = new WeakMap<Scope, Map<string, Definition>>();
const globalDefs = new Map<string, Definition>();

/** What a ready-made caching carries where its maker does not give the value at once. */
const WAITS = Symbol('waits');
const waits = (v: unknown): boolean =>
  typeof v === 'function' && (v.constructor.name === 'AsyncFunction' || WAITS in v);

/**
 * Whether code was never asked for a value yet: only its first one tells whether it waits, since a plain function
 * may hand on what an async one gives (`() => load()`).
 */
const neverAsked = (d: Definition): boolean => !d.made && !d.async && !d.pending && d.says === undefined;
/** Whether the definition a name reads from here was never asked for a value. */
export function isNeverAsked(name: string, from: Scope = currentScope()): boolean {
  const d = findDefinition(name, from);
  return !!d && neverAsked(d);
}

/** Whether a definition read from a scope is async, or may be: what is read there is looked through for one only then. */
export function definitionsWait(from: Scope = currentScope()): boolean {
  const some = (defs?: Map<string, Definition>) =>
    !!defs && [...defs.values()].some((d) => d.async || d.pending || neverAsked(d));
  for (let s: Scope | undefined = from; s; s = s.parent) if (some(scopeDefs.get(s))) return true;
  return some(globalDefs);
}

function makeDef(name: string, v: unknown, async?: boolean): Definition {
  const n = name.trim();
  if (!n || /[.[\]]/.test(n)) throw new PbError('E_INPUT', `bad definition name "${name}": use a plain name`);
  const fn: DefinitionFn = typeof v === 'function' ? (v as DefinitionFn) : () => v;
  return {
    name: n,
    fn,
    made: 0,
    says: typeof v === 'function' ? (v as { says?: unknown }).says : v,
    ...(async || waits(v) ? { async: true } : {}),
  };
}

/**
 * A step's own definitions (`given` lines in a spec):
 * definitions in place under a step (the current one by default). A plain value (template text
 * too) is a definition that returns itself; a function decides each time.
 */
export function defines(defs: Record<string, unknown>, scope: Scope = currentScope()): void {
  const m = scopeDefs.get(scope) ?? new Map<string, Definition>();
  for (const [k, v] of Object.entries(defs)) {
    const d = makeDef(k, v);
    m.set(d.name, d);
  }
  scopeDefs.set(scope, m);
}

/** Let a definition a scope holds go: something else has its name there from now on. Gives what puts it back. */
export function undefine(name: string, scope: Scope): () => void {
  const defs = scopeDefs.get(scope);
  const def = defs?.get(name);
  defs?.delete(name);
  return () => void (def && defs!.set(name, def));
}

/**
 * A definition for the whole project (a profile's definition block):
 * `defineValue('orderId', cache.oncePerTest(generate.guid()), { gives: 'uuid' })`. With `gives`, the value it
 * makes is read as that kind, and one that is none stops the step that uses it, naming the definition.
 */
export function defineValue(
  name: string,
  fn: DefinitionFn | unknown,
  opts: { async?: boolean; gives?: string } = {},
): void {
  const d = { ...makeDef(name, fn, opts.async), ...(opts.gives === undefined ? {} : { gives: opts.gives }) };
  globalDefs.set(d.name, d);
}

/** Remove a project-wide definition (tests and the Workbench). */
export function undefineValue(name: string): boolean {
  return globalDefs.delete(name.trim());
}

/** The definition a scope itself holds under a name (a step's own definitions), if any. */
export function scopeDefinition(scope: Scope, name: string): Definition | undefined {
  return scopeDefs.get(scope)?.get(name);
}

/** The names of the definitions read from a scope: its own, those of the steps around it, the project's. */
export function definitionNames(from: Scope): string[] {
  const own: string[] = [];
  for (let s: Scope | undefined = from; s; s = s.parent) own.push(...(scopeDefs.get(s)?.keys() ?? []));
  return [...own, ...globalDefs.keys()];
}

/** The project-wide definition of a name, if any. */
export function globalDefinition(name: string): Definition | undefined {
  return globalDefs.get(name);
}

/** The definition a name reads from here: the nearest step's own definitions, else the project's. */
function findDefinition(name: string, from: Scope = currentScope()): Definition | undefined {
  for (let s: Scope | undefined = from; s; s = s.parent) {
    const d = scopeDefs.get(s)?.get(name);
    if (d) return d;
  }
  return globalDefs.get(name);
}

/**
 * Work out the async definitions among these names (a phrase's references) and hold each one's value
 * while the phrase runs, so the runner's synchronous resolves read it (async `where` entries in
 * steps). Only async definitions are touched; a plain one is still worked out when the resolve
 * reaches it. Returns the release, called when the phrase ends.
 */
export async function holdDefinitions(names: string[], from: Scope = currentScope()): Promise<() => void> {
  const releases: (() => void)[] = [];
  for (const n of [...new Set(names)]) {
    const d = findDefinition(n, from);
    if (d?.async || d?.pending) releases.push(await holdDefinition(d, from));
  }
  return () => {
    for (const release of releases) release();
  };
}

/** Work out one async definition and hold its value, as `holdDefinitions` does. */
export async function holdDefinition(d: Definition, from: Scope = currentScope()): Promise<() => void> {
  if (d.held) return () => {};
  if (!d.settled?.length) await settleDefinition(d, from);
  d.held = { value: d.settled!.shift()!.value, used: false };
  return () => {
    d.held = undefined;
  };
}

/**
 * A definition under no name of its own: what code works out in a file that defines something else. `name`
 * is how a failure and the trace say it.
 */
export const workedOut = (name: string, fn: DefinitionFn): Definition => ({ name, fn, made: 0 });

/** Hold what definitions gave when they were read ahead, so a phrase reads that; returns the release. */
export function holdUsed(uses: Iterable<{ def: Definition; value: unknown }>): () => void {
  const held = new Set<Definition>();
  for (const { def, value } of uses) {
    if (def.held) continue;
    def.held = { value, used: false };
    held.add(def);
  }
  return () => {
    for (const d of held) d.held = undefined;
  };
}

// ---------- ready-made caching ----------

interface CacheOptions {
  /** Make a new one once the last is older than this (ms, or an amount of time: "30s", "5m", "1 hour"). */
  maxAge?: number | string;
}

type Make = (ctx: DefinitionContext) => unknown;

const fresh = (ctx: DefinitionContext, o: CacheOptions): boolean =>
  ctx.made === 0 ||
  (o.maxAge !== undefined && ctx.lastAt !== undefined && ctx.now - ctx.lastAt > durationMs(o.maxAge));

const asItsMaker = (make: Make, fn: DefinitionFn): DefinitionFn =>
  waits(make) ? Object.assign(fn, { [WAITS]: true }) : fn;

/**
 * Ready-made caching definitions. Each wraps a maker:
 * `cache.oncePerPass(generate.guid())`.
 */
export const cache = {
  /** Made once, then the same value whenever it is used. */
  once: (make: Make, o: CacheOptions = {}): DefinitionFn =>
    asItsMaker(make, (ctx) => (fresh(ctx, o) ? make(ctx) : ctx.keep())),
  /** One value per pass of the nearest loop (a new one each pass, and when the loop runs again); outside a loop, one per test. */
  oncePerPass: (make: Make, o: CacheOptions = {}): DefinitionFn =>
    asItsMaker(make, (ctx) =>
      fresh(ctx, o) ||
      ctx.lastKeys?.loop !== ctx.keys.loop ||
      ctx.lastKeys?.pass !== ctx.keys.pass ||
      ctx.lastKeys?.test !== ctx.keys.test
        ? make(ctx)
        : ctx.keep(),
    ),
  /** One value per step using it (the parent step the name is read in). */
  oncePerStep: (make: Make, o: CacheOptions = {}): DefinitionFn =>
    asItsMaker(make, (ctx) =>
      fresh(ctx, o) || ctx.lastKeys?.step !== ctx.keys.step ? make(ctx) : ctx.keep(),
    ),
  /** One value per test. */
  oncePerTest: (make: Make, o: CacheOptions = {}): DefinitionFn =>
    asItsMaker(make, (ctx) =>
      fresh(ctx, o) || ctx.lastKeys?.test !== ctx.keys.test ? make(ctx) : ctx.keep(),
    ),
  /** The same value for a time, then a new one. */
  forTime: (time: number | string, make: Make): DefinitionFn =>
    asItsMaker(make, (ctx) => (fresh(ctx, { maxAge: time }) ? make(ctx) : ctx.keep())),
  /** A new value every time it is used (what a plain function does; written out for reading). */
  never: (make: Make): DefinitionFn => asItsMaker(make, (ctx) => make(ctx)),
};

// ---------- generators ----------

interface GuidOptions {
  /** Digits in it (default true). */
  digits?: boolean;
  /** Letters in it (default true; a-f when digits are on too, as a GUID has). */
  letters?: boolean;
  /** Dashes in the 8-4-4-4-12 places (default true; needs length 32). */
  dashes?: boolean;
  /** Characters without dashes (default 32). */
  length?: number;
  /** Capital letters (default false). */
  upper?: boolean;
}

function pickFrom(alphabet: string, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += alphabet[randomInt(alphabet.length)];
  return s;
}

/** Generators with options, each a maker for a definition (or used plainly: generate.guid()({}) ). */
export const generate = {
  /** A GUID: `generate.guid()`, `generate.guid({ dashes: false })`, `generate.guid({ letters: false, length: 12 })`. */
  guid:
    (o: GuidOptions = {}): Make =>
    () => {
      const digits = o.digits !== false;
      const letters = o.letters !== false;
      if (!digits && !letters) throw new PbError('E_INPUT', 'a GUID needs digits or letters');
      const n = o.length ?? 32;
      let s: string;
      if (digits && letters && n === 32) {
        const b = randomBytes(16);
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        s = b.toString('hex');
      } else s = pickFrom((digits ? '0123456789' : '') + (letters ? 'abcdef' : ''), n);
      if (o.dashes !== false && n === 32)
        s = `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
      return o.upper ? s.toUpperCase() : s;
    },
  /** The time now: ISO text by default, or ms since the epoch (`{ as: 'ms' }`). */
  timestamp:
    (o: { as?: 'iso' | 'ms' } = {}): Make =>
    (ctx) =>
      o.as === 'ms' ? ctx.now : new Date(ctx.now).toISOString(),
  /** A whole number from min to max (default 0 to 999999). */
  number:
    (o: { min?: number; max?: number } = {}): Make =>
    () =>
      randomInt(o.min ?? 0, (o.max ?? 999_999) + 1),
  /** Random text: letters and digits by default. */
  text:
    (o: { length?: number; letters?: boolean; digits?: boolean; upper?: boolean } = {}): Make =>
    () => {
      const a =
        (o.letters !== false ? (o.upper ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : 'abcdefghijklmnopqrstuvwxyz') : '') +
        (o.digits !== false ? '0123456789' : '');
      if (!a) throw new PbError('E_INPUT', 'random text needs letters or digits');
      return pickFrom(a, o.length ?? 8);
    },
};
