// Reserved objects (Dan, 2026-12-03, locked at 15:49): JSONata variables in capitals, read with the
// normal syntax and never clashing with data. `{{$SYSTEM.os.version}}` is a constant, worked out
// once at the start of the run and the same in every worker. `{{$BROWSERS}}` and `{{$BROWSER}}` are
// live: worked out again when read, with a short cache (the liveCache setting, 250 ms by default).
// Projects add their own the same way: defineConstant('BUILD', fn) is read as {{$BUILD.version}},
// defineLive('CART', fn, { cache }) as {{$CART.items}}.
//
// Expressions are evaluated synchronously, so live and not-yet-known values are worked out before a
// step reads them (refreshReserved, with the step's text) and read from that copy.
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
import { PbError } from '../registry/index.ts';

type Fn = () => unknown | Promise<unknown>;

interface Reserved {
  kind: 'constant' | 'live';
  fn: Fn;
  /** For live values: how long a value is kept, in ms (undefined: the liveCache setting). */
  cache?: number;
  builtIn?: boolean;
  value?: unknown;
  known?: boolean;
  at?: number;
}

const NAME = /^[A-Z][A-Z0-9_]*$/;
const table = new Map<string, Reserved>();

function define(name: string, r: Reserved): void {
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
      `$${name} is already defined (as a ${had.kind}); each reserved name is defined once`,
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

/** PlayBlocks' own (SYSTEM here; BROWSERS and BROWSER from the steps). */
export function defineBuiltIn(
  name: string,
  kind: 'constant' | 'live',
  fn: Fn,
  opts: { cache?: number } = {},
): void {
  define(name, { kind, fn, builtIn: true, cache: opts.cache });
}

/** The reserved names, with their kind: for the Workbench's styling and suggestions. */
export function reservedNames(): { name: string; kind: 'constant' | 'live'; builtIn: boolean }[] {
  return [...table].map(([name, r]) => ({ name, kind: r.kind, builtIn: !!r.builtIn }));
}

/** The reserved names an expression or a sentence reads. */
export function reservedIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\$([A-Z][A-Z0-9_]*)\b/g)) if (table.has(m[1])) out.add(m[1]);
  return [...out];
}

/** Work out what `text` reads that is not known yet, or is live and older than its cache. */
export async function refreshReserved(text: string, liveCache = 250): Promise<void> {
  for (const name of reservedIn(text)) {
    const r = table.get(name)!;
    const fresh = r.known && (r.kind === 'constant' || Date.now() - (r.at ?? 0) < (r.cache ?? liveCache));
    if (fresh) continue;
    try {
      r.value = await r.fn();
    } catch (e) {
      throw new PbError('E_STATE', `$${name} could not be worked out: ${(e as Error).message}`);
    }
    r.known = true;
    r.at = Date.now();
  }
}

/** The values to bind for an expression: those worked out so far (constants worked out now if they can be). */
export function reservedValues(src: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const name of reservedIn(src)) {
    const r = table.get(name)!;
    if (!r.known && r.kind === 'constant') {
      const v = r.fn();
      if (!(v instanceof Promise)) {
        r.value = v;
        r.known = true;
        r.at = Date.now();
      }
    }
    if (r.known) out[name] = r.value;
  }
  return out;
}

/** Mark live values as old, so the next read works them out again (after a phrase changed the page or browser). */
export function staleReserved(names?: string[]): void {
  for (const [n, r] of table) if (r.kind === 'live' && (!names || names.includes(n))) r.at = 0;
}

/** Forget the values worked out (tests; a new run). */
export function resetReserved(): void {
  for (const r of table.values()) {
    r.known = false;
    r.value = undefined;
  }
}

// ---------- $SYSTEM ----------

const SECRET = /pass|secret|token|key|auth|cred|cookie|session|private/i;

/** The facts of the machine and the run, worked out once. */
export function systemFacts(): Record<string, unknown> {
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

/** Freeze $SYSTEM for the run: done in the main process before workers start (defineConfig). */
export function freezeSystem(): void {
  if (process.env.PLAYBLOCKS_SYSTEM) return;
  process.env.PLAYBLOCKS_RUN_STARTED ??= new Date().toISOString();
  const { vars: _vars, ...rest } = systemFacts();
  process.env.PLAYBLOCKS_SYSTEM = JSON.stringify(rest);
}

/**
 * $INITIATOR (Dan, 2026-12-06, design part 7): the computer that starts the run, in the same shape
 * as a machine (name, os with its version and label, ip, screens, scaling, session), plus what
 * $SYSTEM always had (user, host, cpus, memoryGb, node, ci, vars, run). Screens and the session are
 * worked out once in the run's main process (PLAYBLOCKS_INITIATOR_FACTS).
 */
export function initiatorValue(): Record<string, unknown> {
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

defineBuiltIn('INITIATOR', 'constant', initiatorValue);
// "system" was the old name of the initiator (2026-12-06): still read, with a note once.
let systemSaid = false;
defineBuiltIn('SYSTEM', 'constant', () => {
  if (!systemSaid) {
    systemSaid = true;
    process.emitWarning(
      '$SYSTEM is now $INITIATOR (the computer that starts the run); $SYSTEM still works as its alias',
      {
        code: 'PLAYBLOCKS_DEPRECATED',
      },
    );
  }
  return initiatorValue();
});
