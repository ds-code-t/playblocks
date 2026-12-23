// Reserved objects: JSONata variables in capitals, read with the
// normal syntax and never clashing with data. `{{$INITIATOR.os.version}}` is a constant, worked out
// once at the start of the run and the same in every worker. `{{$BROWSERS}}` and `{{$BROWSER}}` are
// live: worked out again when read, with a short cache (the liveCache setting, 250 ms by default).
// Projects add their own the same way: defineConstant('BUILD', fn) is read as {{$BUILD.version}},
// defineLive('CART', fn, { cache }) as {{$CART.items}}.
//
// Expressions are evaluated synchronously, so live and not-yet-known values are worked out before a
// step reads them (refreshReserved, with the step's text) and read from that copy. One that holds parts
// (`{{$USER}}`, `{{$USERS}}`) keeps no copy: each part is worked out as an expression reads it.
import {
  arch,
  cpus,
  hostname,
  networkInterfaces,
  platform,
  release,
  totalmem,
  type,
  userInfo,
} from 'node:os';
import { editDistance, PbError, withArticle } from '../registry/index.ts';

type Fn = () => unknown | Promise<unknown>;

/** Values by their names, each worked out only when it is read. */
export type Parts = ReadonlyMap<string, () => unknown>;

interface Reserved {
  kind: 'constant' | 'live';
  fn: Fn;
  /** For live values: how long a value is kept, in ms (undefined: the liveCache setting). */
  cache?: number;
  builtIn?: boolean;
  /** What a built-in one holds, and a path into it. */
  about?: string;
  example?: string;
  /** What its value goes with: steps that run at once each read their own (the browser in focus). */
  of?: () => object;
  /** The values worked out, by what each goes with, and the last of all. */
  values: WeakMap<object, Kept>;
  last?: Kept;
  /** Counts up as its values grow old before their time. */
  round: number;
  /** What it holds now, asked each time an expression reads one of its parts; nothing where it holds none. */
  parts?: () => (() => Parts) | undefined;
  /** Why a reference to it, as it is written, finds nothing now. */
  why?: (ref: string) => string;
}

interface Kept {
  value: unknown;
  at: number;
  round: number;
}

/** What a value is that goes with nothing: one for all. */
const ALL = {};
const keptOf = (r: Reserved): Kept | undefined => r.values.get(r.of?.() ?? ALL);

function keep(r: Reserved, value: unknown, of = r.of?.() ?? ALL): void {
  r.last = { value, at: Date.now(), round: r.round };
  r.values.set(of, r.last);
}

const NAME = /^[A-Z][A-Z0-9_]*$/;
const table = new Map<string, Reserved>();

function define(name: string, given: Omit<Reserved, 'values' | 'round'>): void {
  const r: Reserved = { ...given, values: new WeakMap(), round: 0 };
  if (!NAME.test(name))
    throw new PbError('E_INPUT', `a reserved name is in capitals (letters, digits, _), got "${name}"`, {
      possibleCause:
        "this may be because no reserved object has that name (defineConstant('BUILD', () => ({ version: '1.2' })) adds one, read as {{$BUILD.version}})",
    });
  const had = table.get(name);
  if (had?.builtIn && !r.builtIn)
    throw new PbError('E_INPUT', `$${name} is PlayBlocks' own reserved object; pick another name`);
  if (had && !had.builtIn && !r.builtIn && had.fn !== r.fn)
    throw new PbError(
      'E_INPUT',
      `$${name} is already defined (as ${withArticle(had.kind)}); each reserved name is defined once`,
    );
  table.set(name, r);
}

/** A project's own constant: worked out once, the first time a step reads it, then frozen. */
export function defineConstant(name: string, fn: Fn): void {
  define(name, { kind: 'constant', fn });
}

/** A project's own live object: worked out again when read, kept for `cache` ms (0: always fresh). */
export function defineLive(name: string, fn: Fn, opts: { cache?: number } = {}): void {
  if (opts.cache !== undefined && !(opts.cache >= 0))
    throw new PbError('E_INPUT', `cache is a number of ms, 0 or more; got ${opts.cache}`);
  define(name, { kind: 'live', fn, cache: opts.cache });
}

/**
 * PlayBlocks' own ($INITIATOR here; the browsers and the apps from the steps), each with what it
 * holds and a path into it.
 */
export function defineBuiltIn(
  name: string,
  kind: 'constant' | 'live',
  fn: Fn,
  said: { about: string; example: string; cache?: number; of?: () => object },
): void {
  define(name, { kind, fn, builtIn: true, ...said });
}

/**
 * PlayBlocks' own whose parts are read one by one, each filled as a data file's are: nothing is worked out
 * that no expression reads. `parts` gives what it holds now, or nothing; `why` says why a reference to it
 * finds nothing.
 */
export function definePartsBuiltIn(
  name: string,
  parts: NonNullable<Reserved['parts']>,
  said: { about: string; example: string; why?: Reserved['why'] },
): void {
  define(name, { kind: 'live', fn: () => undefined, parts, builtIn: true, ...said });
}

/** PlayBlocks' own reserved objects, each with what it holds and a path into it. */
export function builtInReserved(): {
  name: string;
  kind: 'constant' | 'live';
  builtIn: true;
  example: string;
  help: string;
}[] {
  return [...table]
    .filter(([, r]) => r.builtIn)
    .map(([name, r]) => ({
      name,
      kind: r.kind,
      builtIn: true as const,
      example: r.example ?? '',
      help: r.about ?? '',
    }));
}

/**
 * The names in an expression that a reserved object does not have and that are a letter or two off one it has
 * (`$INITIATOR.oss`), each with that one. Only a constant of PlayBlocks' own is the same before a run.
 */
export function reservedSlips(expression: string): { said: string; like: string }[] {
  const bare = expression.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`/g, ' ');
  const near = (name: string, all: Iterable<string>): string | undefined =>
    [...all].find((n) => editDistance(n.toLowerCase(), name.toLowerCase(), 2) <= Math.min(2, n.length - 1));
  return [...bare.matchAll(/\$([A-Z][A-Z0-9_]*)((?:\.[A-Za-z_]\w*)*)/g)].flatMap(([, name, path]) => {
    const r = table.get(name);
    if (!r) {
      const like = near(name, table.keys());
      return like ? [{ said: `$${name}`, like: `$${like}` }] : [];
    }
    let value: unknown = r.builtIn && r.kind === 'constant' ? r.fn() : undefined;
    let at = `$${name}`;
    for (const part of path.split('.').slice(1)) {
      // The environment's variables are each machine's own.
      if (!value || typeof value !== 'object' || Array.isArray(value) || at.endsWith('.vars')) return [];
      if (!(part in value)) {
        const like = near(part, Object.keys(value));
        return like ? [{ said: `${at}.${part}`, like: `${at}.${like}` }] : [];
      }
      value = (value as Record<string, unknown>)[part];
      at += `.${part}`;
    }
    return [];
  });
}

/** Why a reference finds nothing, where it reads a reserved object that can say. */
export function reservedWhy(ref: string): string | undefined {
  for (const name of reservedIn(ref)) {
    const why = table.get(name)!.why?.(ref);
    if (why) return why;
  }
  return undefined;
}

/** The reserved names an expression or a sentence reads. */
function reservedIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\$([A-Z][A-Z0-9_]*)\b/g)) if (table.has(m[1])) out.add(m[1]);
  return [...out];
}

/** Work out what `text` reads that is not known yet, or is live and older than its cache. */
export async function refreshReserved(text: string, liveCache = 250): Promise<void> {
  for (const name of reservedIn(text)) {
    const r = table.get(name)!;
    if (r.parts) continue;
    const had = keptOf(r);
    const young = had?.round === r.round && Date.now() - had.at < (r.cache ?? liveCache);
    if (had && (r.kind === 'constant' || young)) continue;
    const of = r.of?.();
    try {
      keep(r, await r.fn(), of);
    } catch (e) {
      throw new PbError('E_STATE', `$${name} could not be worked out: ${(e as Error).message}`);
    }
  }
}

/** Makes the value of one whose parts are read one by one: the resolver's, which fills what they hold. */
let asRead: (parts: () => Parts, name: string) => unknown = () => undefined;
export function useParts(make: typeof asRead): void {
  asRead = make;
}

/**
 * The values to bind for an expression: those worked out so far (constants worked out now if they can be),
 * and those whose parts are read as it reads them.
 */
export function reservedValues(src: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const name of reservedIn(src)) {
    const r = table.get(name)!;
    if (r.parts) {
      const parts = r.parts();
      if (parts) out[name] = asRead(parts, `$${name}`);
      continue;
    }
    if (!r.last && r.kind === 'constant') {
      const v = r.fn();
      if (!(v instanceof Promise)) keep(r, v);
    }
    const had = keptOf(r) ?? r.last;
    if (had) out[name] = had.value;
  }
  return out;
}

/** Mark live values as old, so the next read works them out again (after a phrase changed the page or browser). */
export function staleReserved(names?: string[]): void {
  for (const [n, r] of table) if (r.kind === 'live' && (!names || names.includes(n))) r.round++;
}

// ---------- $INITIATOR ----------

const SECRET = /pass|secret|token|key|auth|cred|cookie|session|private/i;

/** The facts of the machine and the run, worked out once. */
function systemFacts(): Record<string, unknown> {
  // Workers take the main process's copy, so every worker sees the same values.
  // (The environment's variables are read in each worker: they are the same, and too big to pass.)
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env))
    if (v !== undefined && !k.startsWith('PLAYBLOCKS_')) vars[k] = SECRET.test(k) ? '****' : v;
  const shared = process.env.PLAYBLOCKS_SYSTEM;
  if (shared)
    try {
      return { ...(JSON.parse(shared) as Record<string, unknown>), vars };
    } catch {}
  const ip =
    Object.values(networkInterfaces())
      .flat()
      .find((n) => n && n.family === 'IPv4' && !n.internal)?.address ?? '127.0.0.1';
  const os = platform() === 'win32' ? 'windows' : platform() === 'darwin' ? 'mac' : platform();
  let user = '';
  try {
    user = userInfo().username;
  } catch {}
  const facts = {
    os: { name: os, type: type(), version: release(), arch: arch() },
    user,
    host: hostname(),
    ip,
    cpus: cpus().length,
    memoryGb: Math.round(totalmem() / 2 ** 30),
    node: process.version,
    ci: !!process.env.CI,
    vars,
    run: {
      startedAt: process.env.PLAYBLOCKS_RUN_STARTED ?? new Date().toISOString(),
      tags: (process.env.PLAYBLOCKS_TAGS ?? '').split(/[\s,]+/).filter(Boolean),
      project: process.env.PLAYBLOCKS_PROJECT ?? '',
      trigger: process.env.PLAYBLOCKS_TRIGGER ?? (process.env.CI ? 'ci' : 'local'),
    },
  };
  return facts;
}

/** Freeze $INITIATOR for the run: done in the main process before workers start (defineConfig). */
export function freezeSystem(): void {
  if (process.env.PLAYBLOCKS_SYSTEM) return;
  process.env.PLAYBLOCKS_RUN_STARTED ??= new Date().toISOString();
  const { vars: _vars, ...rest } = systemFacts();
  process.env.PLAYBLOCKS_SYSTEM = JSON.stringify(rest);
}

/**
 * $INITIATOR: the computer that starts the run, in the same shape
 * as a machine (name, os with its version and label, ip, screens, scaling, session), plus what
 * $INITIATOR always had (user, host, cpus, memoryGb, node, vars, run). Screens and the session are
 * worked out once in the run's main process (PLAYBLOCKS_INITIATOR_FACTS).
 */
function initiatorValue(): Record<string, unknown> {
  const base = systemFacts() as Record<string, unknown> & {
    os: Record<string, unknown>;
    host: string;
    user: string;
  };
  let extra: Record<string, unknown> = {};
  try {
    extra = JSON.parse(process.env.PLAYBLOCKS_INITIATOR_FACTS ?? '{}') as Record<string, unknown>;
  } catch {}
  const eos = (extra.os ?? {}) as Record<string, unknown>;
  return {
    ...base,
    name: (extra.name as string) ?? base.host,
    os: { ...base.os, ...(eos.label ? { label: eos.label } : {}) },
    ip: (extra.ip as string) ?? base.ip,
    screens: (extra.screens as unknown[]) ?? [],
    scaling: (extra.scaling as number) ?? 1,
    session: (extra.session as Record<string, unknown>) ?? { user: base.user, kind: 'unknown' },
  };
}

defineBuiltIn('INITIATOR', 'constant', initiatorValue, {
  example: 'os.version',
  about:
    'The machine and the run, worked out once at the start: os.name, os.version, user, host, ip, ci, vars.HOME (secret-looking names masked), run.tags, run.project, run.startedAt, run.trigger.',
});
