import { existsSync, readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { test as base } from '@playwright/test';
import {
  currentScope,
  fileValue,
  finishedStep,
  isMissing,
  overrideValues,
  parsePath,
  type Scope,
  walk,
} from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { type Expr, formatExpr, LAYERS, type Layer, parseExpr } from './expr.ts';
import { scan } from './parse.ts';

export const MASK = '******';

export interface ResolveOptions {
  /** Values looked up before the data scopes. */
  values?: Record<string, unknown>;
  /** Object for `config:` references. Default: the running test's config and project `use`. */
  config?: Record<string, unknown>;
  /** Base folder for `file:` references. */
  cwd?: string;
  /** Mask secret and masked values, for logs and records. */
  display?: boolean;
}

/** A source returns the value for a key, or undefined when it has none. */
export type Source = (key: string, opts: ResolveOptions) => unknown;

const sources = new Map<string, Source>();
const secretProviders: ((name: string) => string | undefined)[] = [];
const knownSecrets = new Set<string>();

export function registerSource(prefix: string, fn: Source): void {
  if (!/^[a-z][a-z0-9-]*$/.test(prefix)) throw new PbError('E_INPUT', `bad source prefix "${prefix}"`);
  sources.set(prefix, fn);
}

export function registerSecretProvider(fn: (name: string) => string | undefined): void {
  secretProviders.push(fn);
}

const secretListeners: ((value: string) => void)[] = [];

/** Be told about each new secret value (run records use this to mask across processes). */
export function onSecret(fn: (value: string) => void): void {
  secretListeners.push(fn);
}

/** Remember a value so maskText hides it. Short values (under 3 characters) are not tracked. */
export function addSecret(value: unknown): void {
  if (typeof value === 'number') {
    addSecret(String(value));
    return;
  }
  if (typeof value !== 'string' || value.length < 3 || knownSecrets.has(value)) return;
  knownSecrets.add(value);
  for (const fn of secretListeners) fn(value);
}

/** Replace every known secret in text with ******. */
export function maskText(text: string): string {
  let out = text;
  for (const s of [...knownSecrets].sort((a, b) => b.length - a.length)) out = out.split(s).join(MASK);
  return out;
}

/** Mask secrets anywhere inside a JSON-like value. */
export function maskDeep<T>(value: T): T {
  if (typeof value === 'string') return maskText(value) as T;
  if (Array.isArray(value)) return value.map(maskDeep) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskDeep(v)])) as T;
  }
  return value;
}

function testConfig(): Record<string, unknown> {
  try {
    const info = base.info();
    return { ...info.config, project: info.project, use: info.project.use };
  } catch {
    return {};
  }
}

function pathValue(root: unknown, path: string): unknown {
  if (!path) return root;
  const v = walk(root, parsePath(path));
  return isMissing(v) ? undefined : v;
}

// Built-in sources.
registerSource('env', (key) => process.env[key]);
registerSource('config', (key, o) => pathValue(o.config ?? testConfig(), key));
registerSource('file', (key, o) => {
  const [file, path = ''] = key.split('#');
  const full = resolvePath(o.cwd ?? process.cwd(), file);
  let text: string;
  try {
    text = readFileSync(full, 'utf8');
  } catch {
    return undefined;
  }
  const value = /\.json$/i.test(file) ? JSON.parse(text) : text;
  return pathValue(value, path);
});
registerSource('secret', (key) => {
  for (const p of secretProviders) {
    const v = p(key);
    if (v !== undefined) return v;
  }
  const snake = key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]/g, '_');
  const envName = `PLAYBLOCKS_SECRET_${snake.toUpperCase()}`;
  return process.env[envName] ?? process.env[key];
});

interface Resolved {
  value: unknown;
  secret: boolean;
}

/** What a reference found: its value, its entries (history), and the layer that answered. */
interface Found {
  value: unknown;
  entries?: unknown[];
  layer: string;
  secret?: boolean;
}

export interface ResolveEvent {
  /** The reference as written (inside {{ }}). */
  ref: string;
  /** Layer or source that answered each key read by it. */
  layers: string[];
  value: unknown;
  secret: boolean;
}

const resolveListeners: ((e: ResolveEvent) => void)[] = [];

/** Be told about every resolved reference (run records keep them with their step). */
export function onResolve(fn: (e: ResolveEvent) => void): void {
  resolveListeners.push(fn);
}

const MISSING = Symbol('missing');

/** Look a reference up through the layers, or only the layers it names. */
function lookupRef(e: Extract<Expr, { t: 'ref' }>, o: ResolveOptions): Found | typeof MISSING {
  const key = e.key;
  if (e.source) {
    const fn = sources.get(e.source);
    if (!fn)
      throw new PbError('E_TEMPLATE', `unknown source or layer "${e.source}:"`, {
        candidates: [...sources.keys(), ...LAYERS].map((x) => `${x}:`),
      });
    // file: with a plain key reads the files layer (catalog); with a path it reads that file.
    // file: reads a file when the key is a path (folders, #, or an existing file); otherwise
    // it is a key in the files layer ({{file:users.admin.name}}).
    if (e.source === 'file') {
      const cwd = o.cwd ?? process.cwd();
      const isPath = /[/\\#]/.test(key) || existsSync(resolvePath(cwd, key));
      if (!isPath) {
        const v = walkOrMissing(fileValue(key.split('.')[0], cwd), key.split('.').slice(1));
        return v === MISSING ? MISSING : { value: clone(v), layer: 'file' };
      }
    }
    const v = fn(key, o);
    return v === undefined ? MISSING : { value: v, layer: e.source, secret: e.source === 'secret' };
  }
  const head = key;
  const rest = e.path;
  // Values passed in by the caller come first (request bodies, step data).
  if (!e.layers && o.values && head in o.values) {
    const v = walkPath(o.values[head], rest, [o.values[head]]);
    return v === MISSING ? MISSING : { value: v, layer: 'values' };
  }
  const scope = currentScope();
  const want = (e.layers ?? ['override', 'step', 'test', 'run', 'steps', 'file']) as Layer[];
  for (const layer of want) {
    let base: unknown = MISSING;
    let entries: unknown[] | undefined;
    let indexable = true;
    if (layer === 'override') {
      const ov = overrideValues();
      if (head in ov) base = ov[head];
    } else if (layer === 'steps') {
      const f = finishedStep(head);
      if (f) base = clone(f);
    } else if (layer === 'file') {
      const f = fileValue(head, o.cwd ?? process.cwd());
      if (f !== undefined) base = clone(f);
    } else {
      const kinds = layer === 'step' ? ['step'] : layer === 'test' ? ['test'] : ['worker', 'run'];
      for (let s: Scope | undefined = scope; s; s = s.parent) {
        if (kinds.includes(s.kind) && s.values.has(head)) {
          base = s.values.get(head);
          // History is per test: worker and run values are shared by many tests, so their
          // indexes go into the value, never into saves made by other tests.
          entries = s.history.get(head);
          indexable = s.kind === 'step' || s.kind === 'test';
          break;
        }
      }
    }
    if (base === MISSING) continue;
    const v = walkPath(base, rest, indexable ? (entries ?? [base]) : [base], entries ?? [base]);
    return v === MISSING
      ? MISSING
      : { value: v, entries: rest.length ? undefined : (entries ?? [base]), layer };
  }
  return MISSING;
}

/**
 * Walk a path. The first index after a key reaches its saved entries when the key was saved
 * more than once ({{orderId[0]}}, {{orderId[-1]}}); [] gives every entry. Otherwise indexes go
 * into the value ({{rows[1]}}).
 */
function walkPath(
  base: unknown,
  path: (string | number)[],
  entries: unknown[],
  all: unknown[] = entries,
): unknown {
  let v = base;
  let i = 0;
  if (path[0] === '[]') {
    v = all;
    i = 1;
  } else if (typeof path[0] === 'number' && entries.length > 1) {
    const n = path[0] < 0 ? entries.length + path[0] : path[0];
    if (n < 0 || n >= entries.length) return MISSING;
    v = entries[n];
    i = 1;
  }
  return walkOrMissing(v, path.slice(i));
}

function walkOrMissing(base: unknown, path: (string | number)[]): unknown {
  if (base === undefined) return MISSING;
  const parts = path.map((p) => (typeof p === 'number' ? p : String(p)));
  let v: unknown = base;
  for (const p of parts) {
    if (v === null || v === undefined) return MISSING;
    if (typeof p === 'number' && Array.isArray(v)) v = v[p < 0 ? v.length + p : p];
    else v = (v as Record<string, unknown>)[p];
  }
  if (v === undefined || isMissing(v)) return MISSING;
  return v;
}

/** A copy of an object or list, so changing what a template returned never changes the source. */
const clone = <T>(v: T): T => (v !== null && typeof v === 'object' ? structuredClone(v) : v);

function legacyPath(path: string, o: ResolveOptions): unknown {
  const parts = parsePath(path);
  if (o.values && String(parts[0]) in o.values) {
    const v = walk(o.values, parts);
    return isMissing(v) ? MISSING : v;
  }
  const v = currentScope().lookup(path);
  return isMissing(v) ? MISSING : clone(v);
}

function candidates(o: ResolveOptions): string[] {
  return [...new Set([...Object.keys(o.values ?? {}), ...Object.keys(currentScope().all())])].slice(0, 20);
}

function toText(v: unknown): string {
  if (v === undefined || v === null) return '';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

const empty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
const isNum = (v: unknown) =>
  typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)));

interface Val {
  value: unknown;
  entries?: unknown[];
  secret: boolean;
  missing?: string;
  layers: string[];
}

type Fn = (args: Val[], call: Extract<Expr, { t: 'call' }>) => Val;

const one = (v: unknown, from: Val[]): Val => ({
  value: v,
  secret: from.some((a) => a.secret),
  layers: from.flatMap((a) => a.layers),
});
const need = (a: Val | undefined, fn: string): unknown => {
  if (!a || a.missing !== undefined)
    throw new PbError('E_TEMPLATE', `missing reference "${a?.missing ?? '?'}"`, {
      fix: `set the value first, or add | default('...') (in ${fn})`,
    });
  return a.value;
};
const list = (a: Val) => a.entries ?? (Array.isArray(a.value) ? a.value : [a.value]);

/** Functions and modifiers (decisions 10 and 15). A pipe passes the left side as the first argument. */
export const FUNCTIONS: Record<string, Fn> = {
  // history picks
  all: ([a]) => one(a.entries ?? [need(a, 'all')], [a]),
  first: ([a]) => one(list(a)[0], [a]),
  last: ([a]) => one(list(a).at(-1), [a]),
  at: ([a, n]) => one(list(a).at(Number(n.value)), [a]),
  lastNonEmpty: ([a]) =>
    one(
      [...list(a)].reverse().find((x) => !empty(x)),
      [a],
    ),
  firstNonEmpty: (args) => {
    if (args.length === 1)
      return one(
        list(args[0]).find((x) => !empty(x)),
        args,
      );
    const hit = args.find((x) => x.missing === undefined && !empty(x.value));
    return hit ? one(hit.value, [hit]) : one(undefined, args);
  },
  firstNumber: (args) => {
    const pool =
      args.length === 1 ? list(args[0]) : args.filter((x) => x.missing === undefined).map((x) => x.value);
    return one(pool.find(isNum), args);
  },
  count: ([a]) => one(list(a).length, [a]),
  // Only a missing value takes the default (as before); firstNonEmpty also skips empty ones.
  default: ([a, d]) => (a.missing !== undefined ? { ...d, layers: ['default'] } : a),
  // conversions
  json: ([a]) => one(JSON.stringify(need(a, 'json')), [a]),
  text: ([a]) => one(toText(need(a, 'text')), [a]),
  number: ([a]) => {
    const v = need(a, 'number');
    if (!isNum(v)) throw new PbError('E_TEMPLATE', `${JSON.stringify(v)} is not a number`);
    return one(Number(v), [a]);
  },
  list: (args) => one(args.length === 1 ? list(args[0]) : args.map((x) => x.value), args),
  upper: ([a]) => one(toText(need(a, 'upper')).toUpperCase(), [a]),
  lower: ([a]) => one(toText(need(a, 'lower')).toLowerCase(), [a]),
  trim: ([a]) => one(toText(need(a, 'trim')).trim(), [a]),
  mask: ([a]) => {
    addSecret(need(a, 'mask'));
    return { ...a, secret: true };
  },
};

/** Add a function for templates: registerFunction('slug', ([a]) => ...). */
export function registerFunction(fname: string, fn: (...values: unknown[]) => unknown): void {
  FUNCTIONS[fname] = (args) => one(fn(...args.map((a) => a.value)), args);
}

function evaluate(e: Expr, o: ResolveOptions, src: string): Val {
  switch (e.t) {
    case 'lit':
      return { value: e.v, secret: false, layers: [] };
    case 'list': {
      const items = e.items.map((x) => evaluate(x, o, src));
      return one(
        items.map((x) => need(x, 'a list')),
        items,
      );
    }
    case 'obj': {
      const vals = e.entries.map(([k, x]) => [k, evaluate(x, o, src)] as const);
      return one(
        Object.fromEntries(vals.map(([k, v]) => [k, need(v, 'an object')])),
        vals.map(([, v]) => v),
      );
    }
    case 'call': {
      const fn = FUNCTIONS[e.name];
      if (!fn)
        throw new PbError('E_TEMPLATE', `unknown function "${e.name}" in {{${src}}}`, {
          candidates: Object.keys(FUNCTIONS),
        });
      return fn(
        e.args.map((x) => evaluate(x, o, src)),
        e,
      );
    }
    case 'ref': {
      const f = lookupRef(e, o);
      if (f === MISSING) return { value: undefined, missing: formatExpr(e), secret: false, layers: [] };
      if (f.secret) addSecret(f.value);
      return { value: f.value, entries: f.entries, secret: !!f.secret, layers: [f.layer] };
    }
  }
}

function resolveRef(raw: string, o: ResolveOptions): Resolved {
  // Nested references resolve first: {{orders[{{index}}].id}}
  const inner = raw.includes('{{') ? String(resolveTemplate(raw, { ...o, display: false })) : raw;
  let expr: Expr;
  try {
    expr = parseExpr(inner);
  } catch (err) {
    // Keys the expression grammar cannot read as written (spaces, a leading digit) still work
    // as a plain path, as they did before the expression language.
    if (/[|(){}[\]"']/.test(inner.replace(/\[\d+\]/g, ''))) throw err;
    const v = legacyPath(inner, o);
    if (v === MISSING)
      throw new PbError('E_TEMPLATE', `missing reference "${inner}"`, {
        fix: "set the value first, or add | default('...')",
        candidates: candidates(o),
      });
    for (const l of resolveListeners) l({ ref: inner, layers: ['path'], value: v, secret: false });
    return { value: v, secret: false };
  }
  const v = evaluate(expr, o, inner);
  if (v.missing !== undefined) {
    throw new PbError('E_TEMPLATE', `missing reference "${v.missing}"`, {
      fix: "set the value first, or add | default('...')",
      candidates: candidates(o),
    });
  }
  for (const l of resolveListeners) l({ ref: inner, layers: v.layers, value: v.value, secret: v.secret });
  return { value: v.value, secret: v.secret };
}

function resolveTemplate(src: string, o: ResolveOptions): unknown {
  const parts = scan(src);
  if (parts.length === 1 && parts[0].kind === 'ref') {
    const r = resolveRef(parts[0].raw, o);
    return o.display && r.secret ? MASK : r.value;
  }
  let out = '';
  for (const p of parts) {
    if (p.kind === 'text') out += p.text;
    else {
      const r = resolveRef(p.raw, o);
      out += o.display && r.secret ? MASK : toText(r.value);
    }
  }
  return out;
}

/**
 * Resolve a template. A template that is exactly one reference keeps the value's
 * type; otherwise the result is text. Non-strings pass through unchanged.
 */
export function resolve<T = unknown>(template: unknown, opts: ResolveOptions = {}): T {
  if (typeof template !== 'string') return template as T;
  const v = resolveTemplate(template, opts);
  return (opts.display && typeof v === 'string' ? maskText(v) : v) as T;
}

/** Resolve every string inside objects and arrays (for request bodies and step data). */
export function resolveDeep<T>(value: T, opts: ResolveOptions = {}): T {
  if (typeof value === 'string') return resolve(value, opts) as T;
  if (Array.isArray(value)) return value.map((v) => resolveDeep(v, opts)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveDeep(v, opts)])) as T;
  }
  return value;
}

/** Short tag-function form: t`Hello {{customer.name}}` */
export function t(strings: TemplateStringsArray, ...vals: unknown[]): string {
  return String(resolve(String.raw({ raw: strings }, ...vals)));
}
