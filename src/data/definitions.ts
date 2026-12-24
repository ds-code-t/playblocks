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
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes, randomInt } from 'node:crypto';
import { durationMs } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { currentScope, getTestScope } from './context.ts';
import type { Scope } from './scope.ts';

/** Where a definition is being used: identities, not names, so two passes never look alike. */
interface DefinitionKeys {
  /** The scope the name is read from (the step using it). */
  step: number;
  /** The nearest loop, if any: each time one runs it is another. */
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
  /** The value it made last in this pass of the nearest loop, outside a loop in this test (undefined before the first). */
  inPass?: Made;
  /** How many values it has made so far. */
  made: number;
  /** Where it is being used now. */
  keys: DefinitionKeys;
  /** Now (ms since the epoch). */
  now: number;
  /** Hand back the last value, or the one it made in this pass (`keep(ctx.inPass)`): the trace says "cached". */
  keep(made?: Made): unknown;
}

/** A value a definition made, and when (ms since the epoch). */
interface Made {
  value: unknown;
  at: number;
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
  /** Async definitions (a subflow) are worked out by settleDefinition before a template reads them. */
  async?: boolean;
  last?: unknown;
  lastAt?: number;
  lastKeys?: DefinitionKeys;
  /** What it made last in each pass, for as long as something is in that pass. */
  inPass: WeakMap<object, Made>;
  made: number;
  /** A promise made by a read that could not wait for it (settleDefinition awaits it). */
  pending?: Promise<unknown>;
  /** The one call of a function that it works out (`useCall`): the function and what it was given. */
  call?: string;
}

const ids = new WeakMap<object, number>();
let idSeq = 0;
const idOf = (s: object): number => {
  let n = ids.get(s);
  if (n === undefined) ids.set(s, (n = ++idSeq));
  return n;
};

/** The pass a scope is in: the loop that runs there, and the pass number. */
const loops = new WeakMap<Scope, { readonly loop: object; readonly pass: number }>();

/**
 * A loop begins in a scope; what is given back says which pass (from 1) its steps are in from there on:
 * `{{$loop}}`, and what is made once for a pass. Each time a loop runs it is one of its own, also where one line
 * holds several, whose scope is in the pass that began last.
 */
export function loopIn(scope: Scope = currentScope()): (pass: number) => void {
  const loop = {};
  return (pass) => {
    loops.set(scope, { loop, pass });
    scope.set('$loop', pass);
  };
}

/** The scope each copy was made of. */
const copyOf = new WeakMap<Scope, Scope>();
/** Where a name is given as a scope gives it: those it is a copy of that give it still, the first of them first, and itself. */
export function givenAlike(name: string, scope: Scope): Scope[] {
  const of = copyOf.get(scope);
  const def = scopeDefinition(scope, name);
  return [...(of && def && scopeDefinition(of, name) === def ? givenAlike(name, of) : []), scope];
}

/** A copy of a scope reads as it stands: by the definitions it holds, and in the pass it is in. */
export function definesAlike(copy: Scope, of: Scope): void {
  copyOf.set(copy, of);
  const pass = loops.get(of);
  if (pass) loops.set(copy, pass);
  const defs = scopeDefs.get(of);
  if (defs) scopeDefs.set(copy, new Map(defs));
}

/** The pass of what is in no loop and no test. */
const OUTSIDE = {};

/** What a definition is told as it is used, and the pass it is used in: the nearest loop's, else the test. */
function usedIn(def: Definition, from: Scope): { ctx: DefinitionContext; pass: object } {
  let loop: ReturnType<typeof loops.get>;
  let test: Scope | undefined;
  for (let s: Scope | undefined = from; s; s = s.parent) {
    loop ??= loops.get(s);
    if (s.kind === 'test') test = s;
  }
  test ??= getTestScope();
  const pass = loop ?? test ?? OUTSIDE;
  const { name, last, lastAt, lastKeys, made } = def;
  const keys = {
    step: idOf(from),
    ...(loop ? { loop: idOf(loop.loop), pass: loop.pass } : {}),
    ...(test ? { test: idOf(test) } : {}),
  };
  const keep = (again?: Made): unknown => new Again(again ? again.value : last);
  return {
    ctx: { name, last, lastAt, lastKeys, inPass: def.inPass.get(pass), made, keys, now: Date.now(), keep },
    pass,
  };
}

/** What a definition gives where it hands back a value it made before. */
class Again {
  readonly value: unknown;
  constructor(value: unknown) {
    this.value = value;
  }
}

/** Note a value a definition made, as the kind it says. */
function noteMade(def: Definition, { ctx, pass }: ReturnType<typeof usedIn>, out: unknown): unknown {
  const value = def.gives === undefined ? out : givenAs(out, def.gives, def.name);
  def.inPass.set(pass, { value, at: ctx.now });
  def.last = value;
  def.lastAt = ctx.now;
  def.lastKeys = ctx.keys;
  def.made++;
  return value;
}

/** What reads a value as the kind its definition says it gives: the steps module's, which knows the kinds. */
let givenAs: (v: unknown, gives: string, name: string) => unknown = (v) => v;
export function onGives(read: typeof givenAs): void {
  givenAs = read;
}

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

/** What each definition gave last to the phrase that is being done, and whether something read it since it was made. */
type Had = Map<Definition, { value: unknown; read: boolean }>;
const phrases = new AsyncLocalStorage<Had>();
/** Do what is phrases one after the other (`phraseBegins`): what one had of a definition is nothing to the next. */
export const inPhrases = <T>(run: () => T): T => phrases.run(new Map(), run);
export const phraseBegins = (): void => phrases.getStore()?.clear();

let asks = false;
/**
 * Only ask of what a name holds (whether it is there, whether it is a kept thing), which is no use of it: a definition
 * that gave this phrase nothing yet is worked out for whoever reads it first, and else says what it gave last.
 */
export function onlyAsked<T>(read: () => T): T {
  const around = asks;
  asks = true;
  try {
    return read();
  } finally {
    asks = around;
  }
}

/** Use a definition now: run its function, which decides to keep its last value or make a new one. */
export function useDefinition(def: Definition, from: Scope = currentScope()): DefinitionUse {
  const had = phrases.getStore();
  const asked = asks && !!had;
  const held = readyHere((r) => r.held.get(def));
  const was = had?.get(def);
  if (asked) {
    const has = held ?? readyHere((r) => r.ahead.get(def)?.[0]) ?? was;
    if (has) return { value: has.value, cached: true };
  }
  let value: unknown;
  let cached = false;
  let told: boolean | undefined;
  const again = held
    ? undefined
    : (attempt?.again.get(def)?.shift() ??
      readyHere((r) => r.ahead.get(def)?.shift()) ??
      (was && !was.read ? { value: was.value, told: true } : undefined));
  if (held) {
    value = held.value;
    cached = held.used;
    held.used = true;
  } else if (again) {
    ({ value, told } = again);
  } else {
    // A known async definition is never started by a synchronous read.
    if (def.async) throw new AsyncDefinitionNeeded(def);
    const use = usedIn(def, from);
    const out = reading(() => def.fn(use.ctx));
    if (out instanceof Promise) {
      out.catch(() => {});
      def.pending = out;
      def.async = true;
      throw new AsyncDefinitionNeeded(def);
    }
    cached = out instanceof Again;
    value = out instanceof Again ? out.value : noteMade(def, use, out);
  }
  if (!def.call) had?.set(def, { value, read: !asked });
  // Whoever has it handed back later is told of it no more.
  if (!asked) attempt?.uses.push({ def, value, told: true });
  if (!told && !def.call) for (const fn of useListeners) fn({ name: def.name, cached });
  return { value, cached };
}

/**
 * What a call of a function gives, worked out as a definition is: waited for by whoever can where it has to be, and
 * handed back to who reads again, the call told from others by `call`, which is asked for only where somebody does.
 * The trace says nothing of it.
 */
export function useCall(name: string, call: () => string, fn: () => unknown): unknown {
  const id = (attempt ?? readyHere((r) => (r.calls.size ? r : undefined))) && call();
  let def = id === undefined ? undefined : (attempt?.calls.get(id) ?? readyHere((r) => r.calls.get(id)));
  if (!def) {
    def = { ...workedOut(name, fn), call: id ?? name };
    if (id !== undefined) attempt?.calls.set(id, def);
  }
  return useDefinition(def).value;
}
const callsOf = (defs: Iterable<Definition>): Map<string, Definition> =>
  new Map([...defs].flatMap((d) => (d.call === undefined ? [] : [[d.call, d] as const])));

/** What a definition's own code reads is read, whoever asks for what it gives. */
function reading<T>(run: () => T): T {
  const around = asks;
  asks = false;
  try {
    return run();
  } finally {
    asks = around;
  }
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

/** What one definition gave to one read; `told` once the trace has it. */
export interface DefinitionUsed {
  def: Definition;
  value: unknown;
  told?: true;
}
/** An attempt at something that reads without waiting: what each definition gave it, and what they give it again. */
let attempt:
  | { uses: DefinitionUsed[]; again: Map<Definition, DefinitionUsed[]>; calls: Map<string, Definition> }
  | undefined;

/**
 * Read once without waiting. What definitions gave an attempt before this one (`given`) they give again, in the
 * same order, so nothing is made twice; it is this reader's alone. Gives what each gave now, and the async
 * definition it stopped at, where it did.
 */
export function attemptRead<T>(
  given: readonly DefinitionUsed[],
  read: () => T,
): { uses: DefinitionUsed[]; got: T; needs?: undefined } | { uses: DefinitionUsed[]; needs: Definition } {
  const around = attempt;
  const again = new Map<Definition, DefinitionUsed[]>();
  for (const u of given) again.set(u.def, [...(again.get(u.def) ?? []), u]);
  const { uses } = (attempt = { uses: [], again, calls: callsOf(again.keys()) });
  try {
    return { uses, got: read() };
  } catch (e) {
    if (e instanceof AsyncDefinitionNeeded) return { uses, needs: e.definition };
    throw e;
  } finally {
    attempt = around;
  }
}

/**
 * Work out an async definition now (a step does it before it resolves its templates), and give its value to
 * who asked: it is nobody else's. The function decides as always.
 */
export async function settleDefinition(def: Definition, from: Scope = currentScope()): Promise<unknown> {
  const use = usedIn(def, from);
  const p = def.pending;
  def.pending = undefined;
  const out = await (p ?? def.fn(use.ctx));
  return out instanceof Again ? out.value : noteMade(def, use, out);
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
    inPass: new WeakMap(),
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

/** The names of the definitions a scope itself holds. */
export const namesGiven = (scope: Scope): string[] => [...(scopeDefs.get(scope)?.keys() ?? [])];

/** The names of the definitions read from a scope: its own, those of the steps around it, the project's. */
export function definitionNames(from: Scope): string[] {
  const own: string[] = [];
  for (let s: Scope | undefined = from; s; s = s.parent) own.push(...namesGiven(s));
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

/** What a phrase has ready for what it reads without waiting; one that is done has nothing. */
interface Ready {
  /** A value for every read, and whether something has read it. */
  held: Map<Definition, { value: unknown; used: boolean }>;
  /** Values made before the phrase came to them, each for one read, in turn. */
  ahead: Map<Definition, DefinitionUsed[]>;
  /** The calls among these. */
  calls: Map<string, Definition>;
}
/** What the phrases around this place have ready, the innermost first. */
const readyFor = new AsyncLocalStorage<readonly Ready[]>();
function readyHere<T>(of: (r: Ready) => T | undefined): T | undefined {
  for (const r of readyFor.getStore() ?? []) {
    const its = of(r);
    if (its !== undefined) return its;
  }
  return undefined;
}

/** How a phrase makes ready what it reads. */
interface MakeReady {
  /**
   * Work out the async definitions among these (by name, or themselves), and hold what each gave: the phrase
   * reads the same value however often. A plain one is left to be worked out when a resolve reaches it.
   */
  settle(defs: Iterable<string | Definition>): Promise<void>;
  /** Hold what definitions gave when they were read ahead. */
  hold(uses: Iterable<DefinitionUsed>): void;
  /** Hand back what plain ones gave when they were read ahead, each to one read, so nothing is made twice. */
  ahead(uses: Iterable<DefinitionUsed>): void;
}

/**
 * Do something (a phrase of a line) that reads definitions without waiting, with what waits made ready before.
 * What is ready is this phrase's alone: a line beside it has its own, and what it leaves running, or did not
 * come to, has none of it.
 */
export async function withDefinitionsReady<T>(
  run: (ready: MakeReady) => Promise<T>,
  from: Scope = currentScope(),
): Promise<T> {
  const own: Ready = { held: new Map(), ahead: new Map(), calls: new Map() };
  const isHeld = (def: Definition) => !!readyHere((r) => r.held.get(def));
  const add = <T>(to: Map<Definition, T>, def: Definition, has: T) => {
    to.set(def, has);
    if (def.call !== undefined) own.calls.set(def.call, def);
  };
  const ready: MakeReady = {
    async settle(defs) {
      for (const d of new Set(defs)) {
        const def = typeof d === 'string' ? findDefinition(d, from) : d;
        if (def && !isHeld(def) && (def.async || def.pending))
          add(own.held, def, { value: await settleDefinition(def, from), used: false });
      }
    },
    hold(uses) {
      for (const { def, value } of uses) if (!isHeld(def)) add(own.held, def, { value, used: false });
    },
    ahead(uses) {
      for (const u of uses) if (!isHeld(u.def)) add(own.ahead, u.def, [...(own.ahead.get(u.def) ?? []), u]);
    },
  };
  try {
    return await readyFor.run([own, ...(readyFor.getStore() ?? [])], () => run(ready));
  } finally {
    own.held.clear();
    own.ahead.clear();
    own.calls.clear();
  }
}

/**
 * A definition under no name of its own: what code works out in a file that defines something else. `name`
 * is how a failure and the trace say it.
 */
export const workedOut = (name: string, fn: DefinitionFn): Definition => ({
  name,
  fn,
  inPass: new WeakMap(),
  made: 0,
});

// ---------- ready-made caching ----------

interface CacheOptions {
  /** Make a new one once the last is older than this (ms, or an amount of time: "30s", "5m", "1 hour"). */
  maxAge?: number | string;
}

type Make = (ctx: DefinitionContext) => unknown;

/** Whether a value made at a time is too old by now. */
const tooOld = ({ now }: DefinitionContext, at: number | undefined, { maxAge }: CacheOptions): boolean =>
  maxAge !== undefined && at !== undefined && now - at > durationMs(maxAge);
const fresh = (ctx: DefinitionContext, o: CacheOptions): boolean =>
  ctx.made === 0 || tooOld(ctx, ctx.lastAt, o);

/**
 * A maker that is asked for a new value only where `anew` says so, else one it made is handed back `again`. While one that waits is being made, whoever
 * asks where that one would do has it too: two lines at once are given one value, as two in turn are.
 */
function caching(
  make: Make,
  anew: (ctx: DefinitionContext) => boolean,
  again: (ctx: DefinitionContext) => unknown = (ctx) => ctx.keep(),
): DefinitionFn {
  let making: { value: Promise<unknown>; at: number; keys: DefinitionKeys } | undefined;
  const fn: DefinitionFn = (ctx) => {
    const { at: lastAt, keys: lastKeys } = making ?? {};
    if (making && !anew({ ...ctx, made: ctx.made + 1, lastAt, lastKeys, inPass: undefined }))
      return making.value;
    if (!anew(ctx)) return again(ctx);
    const value = make(ctx);
    if (value instanceof Promise) {
      const mine = { value, at: ctx.now, keys: ctx.keys };
      making = mine;
      const over = () => void (making === mine && (making = undefined));
      value.then(over, over);
    }
    return value;
  };
  return waits(make) ? Object.assign(fn, { [WAITS]: true }) : fn;
}

/**
 * Ready-made caching definitions. Each wraps a maker:
 * `cache.oncePerPass(generate.guid())`.
 */
export const cache = {
  /** Made once, then the same value whenever it is used. */
  once: (make: Make, o: CacheOptions = {}): DefinitionFn => caching(make, (ctx) => fresh(ctx, o)),
  /** One value per pass of the nearest loop (a new one each pass, and when the loop runs again); outside a loop, one per test. */
  oncePerPass: (make: Make, o: CacheOptions = {}): DefinitionFn =>
    caching(
      make,
      (ctx) =>
        (!ctx.inPass || tooOld(ctx, ctx.inPass.at, o)) &&
        (fresh(ctx, o) ||
          ctx.lastKeys?.loop !== ctx.keys.loop ||
          ctx.lastKeys?.pass !== ctx.keys.pass ||
          ctx.lastKeys?.test !== ctx.keys.test),
      (ctx) => ctx.keep(ctx.inPass),
    ),
  /** One value per step using it (the parent step the name is read in). */
  oncePerStep: (make: Make, o: CacheOptions = {}): DefinitionFn =>
    caching(make, (ctx) => fresh(ctx, o) || ctx.lastKeys?.step !== ctx.keys.step),
  /** One value per test. */
  oncePerTest: (make: Make, o: CacheOptions = {}): DefinitionFn =>
    caching(make, (ctx) => fresh(ctx, o) || ctx.lastKeys?.test !== ctx.keys.test),
  /** The same value for a time, then a new one. */
  forTime: (time: number | string, make: Make): DefinitionFn =>
    caching(make, (ctx) => fresh(ctx, { maxAge: time })),
  /** A new value every time it is used (what a plain function does; written out for reading). */
  never: (make: Make): DefinitionFn => caching(make, () => true),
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
