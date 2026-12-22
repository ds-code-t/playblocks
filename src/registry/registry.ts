import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { editDistance } from './distance.ts';
import { type ErrorInfo, PbError, toErrorInfo } from './errors.ts';
import type { OpGroup } from './groups.ts';
import type { GuideLayer } from './layers.ts';
import { type Params, validate } from './schema.ts';
import {
  type Availability,
  type Effect,
  type Input,
  type Level,
  mayRun,
  type Reach,
  type View,
} from './tags.ts';

type Mode = 'human' | 'full';

/** An operation's tags as it is defined, each axis as `TAG_AXES` (tags.ts) states it. */
export interface OpTags {
  /** How it acts. List both when the op has a mode setting. */
  input: readonly Input[];
  /** What it sees. */
  view: readonly View[];
  /** Who can call it. */
  on: readonly Availability[];
  effect: Effect;
  /** How far it reaches into the app; none given: `levelOf` its other facts. */
  level?: Level;
}

/** A progress note from a long operation. The surface decides where it goes. */
export interface ProgressNote {
  /** A number that increases with each note for one call. */
  progress: number;
  total?: number;
  message?: string;
}

export interface OpContext {
  mode: Mode;
  /** The mode the caller asked for, when it asked: an operation that calls another hands on this one. */
  asked?: Mode;
  surface: string;
  verbose: boolean;
  cwd: string;
  /** Shared services injected by the host (sessions, stores). Keyed by name. */
  services: Record<string, unknown>;
  /** Aborted when the caller has gone (its connection closed); long ops stop at the next chance. */
  signal?: AbortSignal;
  /**
   * Long operations report through this. The CLI prints it, MCP sends notifications/progress.
   * An operation does not know which surface is listening (principle 9).
   */
  progress?: (note: ProgressNote) => void;
  /**
   * Who the call acts for: the agent (default), or the person,
   * when an agent plays the person in a trial with the human-mode tools. The Workbench treats the
   * person's input as the person's own: not marked as agent input, never refused by shared control.
   */
  actor?: 'agent' | 'person';
  /** Another call of the same batch comes after this one, so its reply may leave out what that one repeats. */
  more?: boolean;
}

export interface OpDef<I = any> {
  name: string;
  /** The group the operation is listed in (`ops <group>`). */
  group: OpGroup;
  summary: string;
  /**
   * Listed as a tool of its own by default on MCP: `core` everywhere, `person` on the human-mode surface
   * (an agent in the person's place). A core tool's `says` is its clause in the agent's first
   * instructions ("session_start a URL or app"), in the order of `rank`.
   */
  listed?: { on: 'core' | 'person'; says?: string; rank?: number };
  /**
   * Its line on the agents' map of tools (guide/tools.md): the layer it is in, the call that comes next
   * as an agent writes it (MCP names, `_` for `.`), and its place in the layer (`rank`, lowest first).
   */
  guide?: { layer: GuideLayer; next?: string; rank?: number };
  /** How it is called, when its call shape from the parameters does not show it well. */
  example?: string;
  /** Its tags; a registered operation always has its level. */
  tags: OpTags & { level: Level };
  params?: Params;
  /** Where the op must run. "session" ops run in the process that holds live sessions (`inHost`). */
  host?: 'session';
  run(input: I, ctx: OpContext): unknown;
}

/** An operation as it is defined: its level may be left to `levelOf`. */
type OpInput<I> = Omit<OpDef<I>, 'tags'> & { tags: OpTags };

/**
 * The level of an operation that states none, from the facts it states: one that does not run
 * where the live sessions are works on files, records and the program itself and touches no app
 * (outside); one there that acts only beyond a person (control input alone) may do anything; any
 * other one reads and acts on a live page the way steps do (page).
 */
function levelOf(def: OpInput<unknown>): Level {
  if (def.host !== 'session') return 'outside';
  return def.tags.input.includes('human') ? 'page' : 'anything';
}

/** The one way an operation is made: its level is its own, or `levelOf` its facts. */
export function defineOp<I = any>(def: OpInput<I>): OpDef<I> {
  if (!/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/.test(def.name)) throw new Error(`bad op name ${def.name}`);
  return { ...def, tags: { ...def.tags, level: def.tags.level ?? levelOf(def) } };
}

/**
 * Whether a call runs in the process that holds the live sessions (`host: 'session'`): not where a
 * parameter it gives makes it read files alone.
 */
export function inHost(op: { host?: string; params?: Params }, input: Record<string, unknown>): boolean {
  return (
    op.host === 'session' &&
    !Object.entries(op.params ?? {}).some(([name, spec]) => spec.files && input[name] !== undefined)
  );
}

/** True when the op may run in human mode (allowed for human input and human view). */
export function isHumanOp(op: OpDef): boolean {
  return op.tags.input.includes('human') && op.tags.view.includes('human');
}

// ---------- surfaces ----------

export interface Surface {
  name: string;
  on: Availability;
  mode: Mode;
}

export function surface(
  on: Availability,
  mode: Mode,
  name = `${on}${mode === 'human' ? '-human' : ''}`,
): Surface {
  return { name, on, mode };
}

export const SURFACES = {
  agent: surface('cli', 'full', 'agent'),
  agentHuman: surface('cli', 'human', 'agent-human'),
  mcp: surface('mcp', 'full', 'mcp'),
  mcpHuman: surface('mcp', 'human', 'mcp-human'),
  gui: surface('gui', 'full', 'gui'),
  guiHuman: surface('gui', 'human', 'gui-human'),
  library: surface('library', 'full', 'library'),
} as const;

function allows(s: Surface, op: OpDef): boolean {
  if (!op.tags.on.includes(s.on)) return false;
  return s.mode === 'full' || isHumanOp(op);
}

// ---------- registry ----------

export class Registry {
  readonly #ops = new Map<string, OpDef>();

  add(...ops: OpDef[]): this {
    for (const op of ops) {
      if (this.#ops.has(op.name)) throw new Error(`duplicate op ${op.name}`);
      // Nothing runs without saying how far it reaches into the app.
      if (!op.tags?.level) throw new Error(`op ${op.name} has no level (make it with defineOp)`);
      this.#ops.set(op.name, op);
    }
    return this;
  }

  has(name: string): boolean {
    return this.#ops.has(name);
  }

  get(name: string): OpDef {
    const op = this.#ops.get(name);
    if (!op) {
      const names = [...this.#ops.keys()];
      const near = names.filter((n) => n.startsWith(name) || n.includes(name.split('.').pop()!));
      // A misspelling: the names one or two edits away (`snapp` is `snap`).
      const typo = names
        .map((n) => ({ n, d: editDistance(name, n, 2) }))
        .filter((x) => x.d <= 2)
        .sort((a, b) => a.d - b.d || a.n.length - b.n.length)
        .map((x) => x.n);
      const candidates = [...new Set([...typo, ...near])].slice(0, 8);
      throw new PbError('E_UNKNOWN_OP', `unknown operation "${name}"`, {
        possibleCause: typo.length
          ? `the name may be misspelt: did you mean ${typo[0]}? (ops lists the operations)`
          : 'the name may be misspelt (playblocks ops lists the operations)',
        candidates,
      });
    }
    return op;
  }

  list(s?: Surface): OpDef[] {
    const all = [...this.#ops.values()].sort((a, b) => a.name.localeCompare(b.name));
    return s ? all.filter((op) => allows(s, op)) : all;
  }

  /** Narrow to a surface. The result offers only allowed ops and fixes the mode. */
  view(s: Surface): Registry {
    const r = new Registry();
    r.add(...this.list(s));
    return r;
  }
}

/** Compact one-line tag string, e.g. "in:h+c view:h+f on:lib,cli,mcp read lvl:o" (the level by its initial). */
export function tagString(op: OpDef): string {
  const t = op.tags;
  const ab = (xs: readonly string[]) => xs.map((x) => x[0]).join('+');
  const on = t.on.map((x) => (x === 'library' ? 'lib' : x)).join(',');
  return `in:${ab(t.input)} view:${ab(t.view)} on:${on} ${t.effect} lvl:${t.level[0]}`;
}

let levelGate: ((ctx: OpContext) => Reach | undefined) | undefined;

/**
 * The level in force for the calls of a process (agents and the Workbench): set once by the module
 * that knows the settings. An operation that needs more is refused by the one rule (`mayRun`).
 */
export function gateLevels(fn: (ctx: OpContext) => Reach | undefined): void {
  levelGate = fn;
}

let telling: (said: unknown, ctx: OpContext) => unknown = (said) => said;

/**
 * How what a live page or app says may be told: what an operation where the live sessions are gives
 * back, or fails with, goes through it before anything is cut from it or written. Set once by the module
 * that knows what is a secret.
 */
export function tellAs(fn: typeof telling): void {
  telling = fn;
}

// ---------- envelope ----------

export interface Envelope {
  ok: boolean;
  op: string;
  ms: number;
  items?: unknown[];
  next?: string;
  trunc?: { at: number; total: number; file?: string };
  /** A few pointers to what happened in the session since the last call. Not an instruction. */
  attention?: { ptr: string; reason: string }[];
  err?: ErrorInfo;
}

interface ReadOptions {
  fields?: string[];
  where?: string;
  limit?: number;
  next?: string;
  budget?: number;
}

export interface InvokeOptions extends ReadOptions {
  surface?: Surface;
  /** Requested mode. A human surface rejects "full". */
  mode?: Mode;
  verbose?: boolean;
  cwd?: string;
  services?: Record<string, unknown>;
  /** Passed to the op as ctx.signal (the hub aborts it when the client's connection closes). */
  signal?: AbortSignal;
  /** Passed to the op as ctx.progress. */
  progress?: (note: ProgressNote) => void;
  /** Who the call acts for: the agent (default) or the person (human-mode surfaces only). */
  actor?: 'agent' | 'person';
  /** Passed to the op as ctx.more (a batch's calls before its last). */
  more?: boolean;
}

function getPath(obj: unknown, path: string): unknown {
  let cur: any = obj;
  for (const k of path.split('.')) {
    if (cur == null) return undefined;
    cur = cur[k];
  }
  return cur;
}

function applyWhere(items: unknown[], where: string): unknown[] {
  const conds = where
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const m = /^([\w.]+)\s*(!=|=|~)\s*(.*)$/.exec(c);
      if (!m)
        throw new PbError('E_INPUT', `bad where clause "${c}"`, {
          possibleCause: 'the clause may be written in another form (key=value, key!=value or key~text)',
        });
      return { key: m[1], op: m[2], val: m[3] };
    });
  return items.filter((it) =>
    conds.every(({ key, op, val }) => {
      const v = getPath(it, key);
      const s = v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      if (op === '=') return s === val;
      if (op === '!=') return s !== val;
      return s.toLowerCase().includes(val.toLowerCase());
    }),
  );
}

function pickFields(item: unknown, fields: string[]): unknown {
  if (!item || typeof item !== 'object') return item;
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = getPath(item, f);
    if (v !== undefined) out[f] = v;
  }
  return out;
}

function toItems(result: unknown): unknown[] {
  if (result === undefined) return [];
  return Array.isArray(result) ? result : [result];
}

const actorStore = new AsyncLocalStorage<'agent' | 'person'>();
const surfaceStore = new AsyncLocalStorage<string>();

/**
 * The promise's result, unless `signal` aborts first. A result or error that arrives after the
 * abort is ignored, so a cancelled call does not surface as an unhandled rejection.
 */
export async function raceSignal<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
  const settled = p.then(
    (v) => ({ ok: true as const, v }),
    (e: unknown) => ({ ok: false as const, e }),
  );
  if (!signal) {
    const r = await settled;
    if (!r.ok) throw r.e;
    return r.v;
  }
  const aborted = new Promise<{ aborted: true }>((res) => {
    if (signal.aborted) res({ aborted: true });
    else signal.addEventListener('abort', () => res({ aborted: true }), { once: true });
  });
  const r = await Promise.race([settled, aborted]);
  if ('aborted' in r) throw new PbError('E_STATE', 'the call was cancelled (the client went away)');
  if (!r.ok) throw r.e;
  return r.v;
}

/** The surface the op being run was called through (gui: the Workbench page), if any. */
export function invokeSurface(): string | undefined {
  return surfaceStore.getStore();
}

/** Who the op being run acts for (the agent unless a person-side call said otherwise). */
export function invokeActor(): 'agent' | 'person' {
  return actorStore.getStore() ?? 'agent';
}

/** Run an op through a surface and wrap the outcome in the reply envelope. Never throws. */
export async function invoke(
  reg: Registry,
  name: string,
  input: Record<string, unknown> = {},
  opts: InvokeOptions = {},
): Promise<Envelope> {
  const t0 = performance.now();
  const s = opts.surface ?? SURFACES.agent;
  const env: Envelope = { ok: false, op: name, ms: 0 };
  let told = <T>(said: T): T => said;
  try {
    const op = reg.get(name);
    if (!allows(s, op)) {
      throw new PbError('E_TIER', `"${name}" is not available on surface ${s.name}`, {
        possibleCause:
          s.mode === 'human' ? 'this op needs full access' : `available on: ${op.tags.on.join(', ')}`,
      });
    }
    if (s.mode === 'human' && opts.mode === 'full') {
      throw new PbError('E_TIER', 'a human-mode surface cannot widen to full mode');
    }
    const mode: Mode = s.mode === 'human' ? 'human' : (opts.mode ?? (isHumanOp(op) ? 'human' : 'full'));
    if (mode === 'human' && !isHumanOp(op)) throw new PbError('E_TIER', `"${name}" has no human mode`);
    if (opts.actor === 'person' && s.mode !== 'human')
      throw new PbError('E_TIER', 'acting as the person needs a human-mode surface', {
        possibleCause:
          'the call may come through a full-mode surface (--surface cli-human, or the MCP server with --person, is the human one)',
      });
    const ctx: OpContext = {
      actor: opts.actor ?? 'agent',
      mode,
      asked: opts.mode,
      surface: s.name,
      verbose: !!opts.verbose,
      cwd: opts.cwd ?? process.cwd(),
      services: opts.services ?? {},
      signal: opts.signal,
      progress: opts.progress,
      ...(opts.more ? { more: true } : {}),
    };
    const reach = op.tags.level === 'outside' ? undefined : levelGate?.(ctx);
    if (reach) mayRun(`"${name}"`, op.tags.level, reach);
    const args = validate(op.params ?? {}, input);
    if (op.host === 'session') told = (said) => telling(said, ctx) as typeof said;
    let items = toItems(
      told(await surfaceStore.run(s.name, () => actorStore.run(ctx.actor!, () => op.run(args, ctx)))),
    );
    if (opts.where) items = applyWhere(items, opts.where);
    const offset = opts.next ? Number.parseInt(opts.next, 10) || 0 : 0;
    if (offset) items = items.slice(offset);
    if (opts.limit !== undefined && items.length > opts.limit) {
      env.next = String(offset + opts.limit);
      items = items.slice(0, opts.limit);
    }
    if (opts.fields?.length) items = items.map((it) => pickFields(it, opts.fields!));
    env.ok = true;
    env.items = items;
    if (opts.budget) applyBudget(env, opts.budget, ctx.cwd);
  } catch (e) {
    env.ok = false;
    env.err = told(toErrorInfo(e));
    delete env.items;
  }
  env.ms = Math.round(performance.now() - t0);
  return env;
}

function applyBudget(env: Envelope, budget: number, cwd: string): void {
  const items = env.items ?? [];
  if (JSON.stringify(env).length <= budget) return;
  let file: string | undefined;
  try {
    const dir = join(cwd, '.playblocks', 'out');
    mkdirSync(dir, { recursive: true });
    file = join(dir, `${env.op}-${Date.now()}.json`);
    writeFileSync(file, JSON.stringify(items));
  } catch {
    file = undefined;
  }
  const kept: unknown[] = [];
  env.items = kept;
  env.trunc = { at: 0, total: items.length, file };
  for (const it of items) {
    kept.push(it);
    env.trunc.at = kept.length;
    if (JSON.stringify(env).length > budget) {
      kept.pop();
      env.trunc.at = kept.length;
      break;
    }
  }
  // A single long text item (for example a snapshot) is cut instead of dropped.
  if (!kept.length && typeof items[0] === 'string') {
    const room = Math.max(0, budget - JSON.stringify(env).length - 8);
    kept.push(items[0].slice(0, room));
  }
}
