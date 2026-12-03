import { existsSync, readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { test as base } from '@playwright/test';
import {
  catalog,
  currentScope,
  dataFile,
  entryValue,
  fileValue,
  finishedStep,
  isMissing,
  overrideValues,
  parsePath,
  readRunStore,
  type Scope,
  strictRoot,
  treeNames,
  treeValue,
  walk,
} from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { type Expr, formatExpr, LAYERS, type Layer, parseExpr } from './expr.ts';
import { scan } from './parse.ts';
import { compileQuery, queryName, registerQueryFunction, rootNames, runQuery } from './query.ts';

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
  /** Applied to each inserted value in text (an XML body escapes <, & and quotes). */
  escape?: (text: string) => string;
}

/** A source returns the value for a key, or undefined when it has none. */
export type Source = (key: string, opts: ResolveOptions) => unknown;

const sources = new Map<string, Source>();
const secretProviders: ((name: string) => string | undefined)[] = [];
const knownSecrets = new Set<string>();
let warnedShort = false;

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
  if (typeof value === 'string' && value.length > 0 && value.length < 3 && !warnedShort) {
    // Code review C15: masking is unchanged, but say so once instead of staying silent.
    warnedShort = true;
    process.emitWarning(
      'a secret shorter than 3 characters is masked where it is used as a secret, but not inside free text (logs, page text); use a longer secret',
      { code: 'PLAYBLOCKS_SHORT_SECRET' },
    );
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
  // A file by its path from the data root (file:apps/crm.yaml#prod.url), read strictly.
  const [file, path = ''] = key.split('#');
  const cwd = o.cwd ?? process.cwd();
  if (!strictRoot(cwd)) {
    // Without a data/ folder the data root is the project, as before (any text file reads as text).
    const full = resolvePath(cwd, file);
    if (!existsSync(full)) return undefined;
    if (!/\.(ya?ml|json|[cm]?[jt]s)$/i.test(file)) return pathValue(readFileSync(full, 'utf8'), path);
  }
  return pathValue(resolveData(dataFile(file, cwd), o, file), path);
});
registerSource('key', (key, o) => {
  // A key a file declares for itself (key: createOrder), found anywhere in the project.
  const cwd = o.cwd ?? process.cwd();
  const [head, ...rest] = key.split('.');
  const e = [...catalog(cwd).values()].find((x) => x.key === head && x.kind === 'data');
  if (!e) return undefined;
  return pathValue(resolveData(structuredClone(entryValue(e, cwd)), o, head), rest.join('.'));
});

/** References being resolved right now, to find loops (a -> b -> a). */
const resolving: string[] = [];

/**
 * Data files store references, not values (Dan, 2026-12-02): a template in a data file resolves
 * when the data is used, recursively, and a loop is an error naming it. In a data file anything in
 * quotes is text, a template too; a one-property object {"$VALUE": "{{order.total}}"} keeps the
 * result's own type, and $TEXT, $NUMBER and $BOOLEAN convert to that type (or fail clearly).
 */
export function resolveData(v: unknown, o: ResolveOptions = {}, where = 'data'): unknown {
  if (typeof v === 'string') {
    if (!v.includes('{{')) return v;
    const r = resolve(v, o);
    return r === null || r === undefined ? r : toText(r);
  }
  if (Array.isArray(v)) return v.map((x) => resolveData(x, o, where));
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    if (keys.length === 1 && /^\$(VALUE|TEXT|NUMBER|BOOLEAN)$/.test(keys[0])) {
      const k = keys[0];
      const inner = (v as Record<string, unknown>)[k];
      const r =
        typeof inner === 'string' && inner.includes('{{') ? resolve(inner, o) : resolveData(inner, o, where);
      if (k === '$VALUE') return r;
      if (k === '$TEXT') return toText(r);
      if (k === '$NUMBER') {
        if (!isNum(r)) throw new PbError('E_TEMPLATE', `${JSON.stringify(r)} is not a number (${where})`);
        return Number(r);
      }
      if (typeof r === 'boolean') return r;
      if (r === 'true' || r === 'false') return r === 'true';
      throw new PbError('E_TEMPLATE', `${JSON.stringify(r)} is not true or false (${where})`);
    }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolveData(x, o, `${where}.${k}`)]));
  }
  return v;
}

/** The files layer: the data tree, and (only when the project has no data/ folder) file names. */
function filesLayer(head: string, cwd: string): unknown {
  const t = treeValue(head, cwd);
  if (t !== undefined) return t;
  return strictRoot(cwd) ? undefined : fileValue(head, cwd);
}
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
  /** What the reference found before its pipes ran (for the resolution trace). */
  found?: unknown;
  /** Each pipe function applied, with the value after it. */
  trace?: { fn: string; value: unknown }[];
}

const resolveListeners: ((e: ResolveEvent) => void)[] = [];

/** Be told about every resolved reference (run records keep them with their step). */
export function onResolve(fn: (e: ResolveEvent) => void): void {
  resolveListeners.push(fn);
}

const MISSING = Symbol('missing');

/** Look a reference up through the layers, or only the layers it names. */
function lookupRef(e: Extract<Expr, { t: 'ref' }>, o: ResolveOptions, raw = false): Found | typeof MISSING {
  const key = e.key;
  if (e.source) {
    const fn = sources.get(e.source);
    if (!fn)
      throw new PbError('E_TEMPLATE', `unknown source or layer "${e.source}:"`, {
        candidates: [...sources.keys(), ...LAYERS].map((x) => `${x}:`),
      });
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
  const want = (e.layers ?? ['override', 'step', 'test', 'run', 'steps', 'data']) as Layer[];
  for (const layer of want) {
    let base: unknown = MISSING;
    let entries: unknown[] | undefined;
    let indexable = true;
    if (layer === 'override') {
      const ov = overrideValues();
      if (head in ov) base = ov[head];
    } else if (layer === 'steps') {
      const f = finishedStep(head);
      // A named step on its own gives what it returned ($RETURN); a path reaches what it saved.
      if (f) base = clone(!rest.length && !raw && '$RETURN' in f ? f.$RETURN : f);
    } else if (layer === 'data') {
      const f = filesLayer(head, o.cwd ?? process.cwd());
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
      // The run store: saved "to the run" by any test in any worker (new call 5).
      if (base === MISSING && layer === 'run') {
        const d = readRunStore();
        if (Object.hasOwn(d.values, head)) {
          base = clone(d.values[head]);
          entries = clone(d.history[head]);
        }
      }
    }
    if (base === MISSING) continue;
    let v = walkPath(base, rest, indexable ? (entries ?? [base]) : [base], entries ?? [base]);
    // Data files hold references: only the part that is used resolves (so a file may refer to
    // its own other values without looping).
    if (layer === 'data' && v !== MISSING && !raw) v = resolveData(v, o, [head, ...rest].join('.'));
    return v === MISSING
      ? MISSING
      : { value: v, entries: rest.length ? undefined : (entries ?? [base]), layer };
  }
  if (want.length === 1 && want[0] === 'run')
    throw new PbError('E_TEMPLATE', `nothing has saved "${head}" to the run yet`, {
      fix: "tests in other workers run in no fixed order: make the step that saves it reusable (pb(sentence, { name, reuse: 'run' }))",
    });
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
// Nothing found is null (the pill's default), so functions see null rather than failing; a step
// that needs a value says so when it runs (Dan, 2026-12-02).
const need = (a: Val | undefined, _fn: string): unknown => (!a || a.missing !== undefined ? null : a.value);
const list = (a: Val) => a.entries ?? (Array.isArray(a.value) ? a.value : [a.value]);

/** Functions and modifiers (decisions 10 and 15). A pipe passes the left side as the first argument. */
/** One line of help for each pipe function (`{{name | first}}`), for the Workbench and agents. */
export const FUNCTION_HELP: Record<string, string> = {
  all: 'Every saved value of the name, oldest first (its history).',
  first: 'The first saved value.',
  last: 'The last saved value (what a plain read gives).',
  at: 'The value at a position in the history (at 0 is the first, at -1 the last).',
  lastNonEmpty: 'The last saved value that is not empty.',
  firstNonEmpty: 'The first saved value that is not empty.',
  firstNumber: 'The first saved value that is a number.',
  count: 'How many values are saved under the name.',
  default: 'A value to use when nothing is found or the value is null.',
  json: 'The value written as JSON text.',
  text: 'The value as text.',
  number: 'The value as a number (an error when it is not one).',
  list: 'The value as a list (one value becomes a list of one).',
  upper: 'The text in capitals.',
  lower: 'The text in small letters.',
  trim: 'The text without spaces at either end.',
  mask: 'Show the value masked in logs and records.',
  firstNonNull: 'The first of the values given that is not null.',
  firstNonBlank: 'The first of the values given that is not null or empty.',
  ifEmpty: 'A value to use when the value is empty (blank text, an empty list).',
  required: 'Fail the step when nothing is found.',
};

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
  default: ([a, d]) =>
    a.missing !== undefined || a.value === null || a.value === undefined ? { ...d, layers: ['default'] } : a,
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
  // The first argument that is not null (nor missing), in order; a literal at the end is the fallback.
  firstNonNull: (args) => {
    const hit = args.find((x) => x.missing === undefined && x.value !== null && x.value !== undefined);
    return hit ? one(hit.value, [hit]) : one(null, args);
  },
  // The first argument with text that is not only spaces.
  firstNonBlank: (args) => {
    const hit = args.find((x) => x.missing === undefined && !blank(x.value));
    return hit ? one(hit.value, [hit]) : one(null, args);
  },
  // The second default (Dan, 2026-12-02): a blank value (empty text, only spaces, an empty list).
  ifEmpty: ([a, d]) => (a.missing === undefined && !blank(a.value) ? a : { ...d, layers: ['default'] }),
  // A pill set to fail when nothing is found.
  required: ([a]) => {
    if (a.missing !== undefined || a.value === null || a.value === undefined)
      throw new PbError('E_TEMPLATE', `nothing found for "${a.missing ?? 'the value'}"`, {
        fix: 'save the value first, or give the pill a default',
      });
    return a;
  },
};

const blank = (v: unknown) =>
  v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);

// The same functions inside JSONata expressions, as $firstNonEmpty(a, b, "x") and so on.
{
  const asVal = (v: unknown): Val =>
    v === undefined
      ? { value: undefined, missing: '?', secret: false, layers: [] }
      : { value: v, secret: false, layers: [] };
  for (const name of [
    'firstNonEmpty',
    'firstNonNull',
    'firstNonBlank',
    'firstNumber',
    'default',
    'ifEmpty',
    'json',
    'text',
    'list',
  ]) {
    registerQueryFunction(name, {
      fn: (...args: unknown[]) => {
        const r = FUNCTIONS[name](args.map(asVal), { t: 'call', name, args: [] });
        return r.missing !== undefined ? undefined : r.value;
      },
    });
  }
}

/** Add a function for templates: registerFunction('slug', ([a]) => ...). */
export function registerFunction(fname: string, fn: (...values: unknown[]) => unknown): void {
  FUNCTIONS[fname] = (args) => one(fn(...args.map((a) => a.value)), args);
  registerQueryFunction(fname, { fn });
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

/** Old function names written without $ ({{firstNonEmpty(a, "x")}}): JSONata needs the $. */
const OLD_FUNCTIONS = new Map<string, string>([
  ['firstNonEmpty', 'firstNonEmpty'],
  ['firstNonNull', 'firstNonNull'],
  ['firstNonBlank', 'firstNonBlank'],
  ['firstNumber', 'firstNumber'],
  ['default', 'default'],
  ['ifEmpty', 'ifEmpty'],
  ['json', 'json'],
  ['text', 'text'],
  ['upper', 'uppercase'],
  ['lower', 'lowercase'],
  ['trim', 'trim'],
  ['number', 'number'],
  ['count', 'count'],
  ['list', 'list'],
]);

/** Text with its quoted parts blanked out (so characters inside strings are not read as syntax). */
const unquoted = (src: string) =>
  src.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`/g, (m) => '_'.repeat(m.length));

/** A reference the original grammar reads exactly as JSONata would (plain paths, literals, old calls). */
function plainRef(src: string): boolean {
  const u = unquoted(src).replace(/\[-?\d+\]|\[\]/g, '');
  if (/[-=<>!*/+%&?~$`]/.test(u.replace(/^-?\d+(\.\d+)?$/, ''))) return false;
  if (/\[/.test(u)) return false;
  return true;
}

/** Split off top-level pipes: {{orderId | all}} -> ["orderId", "all"]. */
export function splitTopPipes(src: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === '|' && depth === 0 && src[i + 1] !== '|' && src[i - 1] !== '|') {
      out.push(src.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(src.slice(start).trim());
  return out;
}

/** A source or a layer list at the start: env:, secret:, file:, key:, run,test: ... */
const PREFIX = /^([a-z][a-z0-9-]*(?:\s*,\s*[a-z][a-z0-9-]*)*)\s*:(?!\/)/;

function hasPrefix(src: string): boolean {
  const m = PREFIX.exec(src);
  if (!m) return false;
  const parts = m[1].split(',').map((p) => p.trim());
  return parts.length === 1
    ? sources.has(parts[0]) || (LAYERS as readonly string[]).includes(parts[0])
    : true;
}

/**
 * Nested references resolve first ({{users[{{i}}].name}}, {{users.{{who}}.email}}). Their value is
 * put in as a value, never as syntax: a name in a path is backticked, a number stays a number,
 * text inside quotes is escaped. So an odd value cannot change what the outer reference means.
 */
function substituteNested(raw: string, o: ResolveOptions): string {
  if (!raw.includes('{{')) return raw;
  let out = '';
  let quote = '';
  for (const p of scan(raw)) {
    if (p.kind === 'text') {
      for (let i = 0; i < p.text.length; i++) {
        const c = p.text[i];
        if (quote) {
          if (c === '\\') i++;
          else if (c === quote) quote = '';
        } else if (c === '"' || c === "'") quote = c;
      }
      out += p.text;
      continue;
    }
    const v = resolveRef(p.raw, { ...o, display: false }).value;
    if (quote) out += toText(v).replace(/[\\"']/g, '\\$&');
    else if (typeof v === 'number' || /\[\s*$/.test(out))
      out += typeof v === 'number' ? String(v) : JSON.stringify(v);
    else out += queryName(toText(v));
  }
  return out;
}

/** Evaluate a JSONata expression, its root names looked up through the layers. */
function evaluateQuery(src: string, o: ResolveOptions, layers?: string[]): Val {
  let text = src;
  // Old calls without $: firstNonEmpty(a, "x") -> $firstNonEmpty(a, "x").
  text = text.replace(/(^|[^\w$.`])([A-Za-z_]\w*)\s*\(/g, (m, pre: string, name: string) => {
    const to = OLD_FUNCTIONS.get(name);
    return to ? `${pre}$${to}(` : m;
  });
  // Reserved record fields ($RETURN, $status, $error, $parent, $children) are names, not JSONata
  // variables: createOrder.$status reads the field.
  text = text.replace(/\.\$(RETURN|VALUE|status|error|parent|children|key)\b/g, '.`$$$1`');
  const input: Record<string, unknown> = {};
  const used: string[] = [];
  let secret = false;
  let fromData = false;
  for (const { name, indexed } of rootNames(text)) {
    const f = lookupRef({ t: 'ref', key: name, path: [], ...(layers ? { layers } : {}) }, o, true);
    if (f === MISSING) continue;
    used.push(f.layer);
    if (f.layer === 'data') fromData = true;
    if (f.secret) secret = true;
    input[name] = indexed && f.entries && f.entries.length > 1 ? f.entries : f.value;
  }
  let v = runQuery(text, input);
  // What came from data files resolves now: only the part the query returned.
  if (fromData && v !== undefined) v = resolveData(v, o, src);
  return v === undefined
    ? { value: undefined, missing: src, secret, layers: used }
    : { value: v, secret, layers: used };
}

/**
 * What is wrong with a reference, without running it (the check command and the Workbench's red
 * pill): bad syntax, an unknown function, or a bare hyphenated name that exists as a name (JSONata
 * reads order-items as order minus items; the name needs backticks).
 */
export function templateProblem(raw: string, cwd: string = process.cwd()): string | undefined {
  if (raw.includes('{{')) return undefined; // nested: checked when the inner value is known
  const [head, ...pipes] = splitTopPipes(raw);
  try {
    const page = /^\s*page:([\s\S]*)$/.exec(head);
    if (page) {
      if (page[1].trim()) compileQuery(page[1].trim());
    } else if (hasPrefix(head) || (plainRef(head) && !head.includes('`'))) parseExpr(head);
    else {
      const text = head.replace(/(^|[^\w$.`])([A-Za-z_]\w*)\s*\(/g, (m, pre: string, name: string) => {
        const to = OLD_FUNCTIONS.get(name);
        return to ? `${pre}$${to}(` : m;
      });
      compileQuery(text);
      const names = new Set(treeNamesSafe(cwd));
      for (const m of unquoted(head).matchAll(/(?<![\w`$.])([A-Za-z_]\w*(?:-\w+)+)/g))
        if (names.has(m[1])) return `"${m[1]}" reads as a subtraction; write \`${m[1]}\` for the name`;
    }
  } catch (e) {
    return (e as Error).message;
  }
  for (const p of pipes) {
    const name = /^([A-Za-z_]\w*)/.exec(p.trim())?.[1];
    if (!name || !FUNCTIONS[name])
      return `unknown function "${name ?? p}" (known: ${Object.keys(FUNCTIONS).join(', ')})`;
  }
  return undefined;
}

function treeNamesSafe(cwd: string): string[] {
  try {
    return treeNames(cwd);
  } catch {
    return [];
  }
}

/** Apply a pipe function ({{x | default("a")}}) to a value. */
function applyPipe(val: Val, fnText: string, o: ResolveOptions, src: string): Val {
  const m = /^([A-Za-z_]\w*)\s*(?:\((.*)\))?$/s.exec(fnText.trim());
  if (!m) throw new PbError('E_TEMPLATE', `"${fnText}" is not a function in {{${src}}}`);
  const fn = FUNCTIONS[m[1]];
  if (!fn)
    throw new PbError('E_TEMPLATE', `unknown function "${m[1]}" in {{${src}}}`, {
      candidates: Object.keys(FUNCTIONS),
    });
  const args = m[2]?.trim() ? (parseExpr(`list(${m[2]})`) as Extract<Expr, { t: 'call' }>).args : [];
  return fn([val, ...args.map((a) => evaluate(a, o, src))], { t: 'call', name: m[1], args: [], piped: true });
}

function resolveRef(raw: string, o: ResolveOptions): Resolved {
  if (resolving.includes(raw))
    throw new PbError(
      'E_TEMPLATE',
      `reference loop: ${[...resolving.slice(resolving.indexOf(raw)), raw].join(' -> ')}`,
      {
        fix: 'one of these data values refers back to itself',
      },
    );
  resolving.push(raw);
  try {
    return resolveRefInner(raw, o);
  } finally {
    resolving.pop();
  }
}

function resolveRefInner(raw: string, o: ResolveOptions): Resolved {
  const inner = substituteNested(raw, o);
  const [head, ...pipes] = splitTopPipes(inner);
  let v: Val;
  if (hasPrefix(head) || plainRef(head)) {
    // Sources, layer lists and plain paths: the original grammar, which knows histories and
    // keys JSONata cannot write bare ({{2fa.code}}).
    let expr: Expr | undefined;
    try {
      expr = parseExpr(head);
    } catch (err) {
      if (hasPrefix(head)) {
        const pm = PREFIX.exec(head)!;
        const parts = pm[1].split(',').map((p) => p.trim());
        const isLayers =
          parts.every((p) => (LAYERS as readonly string[]).includes(p)) && !sources.has(parts[0]);
        if (!isLayers) throw err;
        v = evaluateQuery(head.slice(pm[0].length).trim(), o, parts);
        return finish(v, pipes, raw, inner, o);
      }
      const lp = legacyPath(head, o);
      if (lp !== MISSING) {
        for (const l of resolveListeners) l({ ref: inner, layers: ['path'], value: lp, secret: false });
        return { value: lp, secret: false };
      }
      expr = undefined;
    }
    v = expr ? evaluate(expr, o, head) : evaluateQuery(head, o);
    // A path through a list (people.status over a saved list of people) maps over it, as JSONata
    // does: when the plain reading finds nothing, the same path is read as a query.
    if (expr && v.missing !== undefined && !hasPrefix(head) && head.includes('.')) {
      try {
        const q = evaluateQuery(head, o);
        if (q.missing === undefined && q.value !== undefined && q.value !== null) v = q;
      } catch {
        // keep the plain reading's "nothing found"
      }
    }
  } else v = evaluateQuery(head, o);
  return finish(v, pipes, raw, inner, o);
}

/** Apply the pipes, then: nothing found is null (the pill's default), unless | required says fail. */
function finish(v0: Val, pipes: string[], raw: string, inner: string, o: ResolveOptions): Resolved {
  let v = v0;
  const trace: { fn: string; value: unknown }[] = [];
  for (const p of pipes) {
    v = applyPipe(v, p, o, inner);
    trace.push({ fn: p.trim(), value: v.missing !== undefined ? null : v.value });
  }
  const value = v.missing !== undefined ? null : v.value;
  const found = v0.missing !== undefined ? null : v0.value;
  for (const l of resolveListeners)
    l({ ref: inner, layers: v.layers, value, secret: v.secret, ...(pipes.length ? { found, trace } : {}) });
  void raw;
  return { value, secret: v.secret };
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
      const t = o.display && r.secret ? MASK : toText(r.value);
      out += o.escape ? o.escape(t) : t;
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
