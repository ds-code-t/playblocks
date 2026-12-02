import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { test as base } from '@playwright/test';
import { currentScope, isMissing, parsePath, walk } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { type Filter, parseFilter, scan, splitPipes } from './parse.ts';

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

function lookupData(path: string, o: ResolveOptions): unknown {
  const parts = parsePath(path);
  if (o.values && String(parts[0]) in o.values) {
    const v = walk(o.values, parts);
    return isMissing(v) ? undefined : v;
  }
  const v = currentScope().lookup(path);
  return isMissing(v) ? undefined : v;
}

function candidates(o: ResolveOptions): string[] {
  return [...new Set([...Object.keys(o.values ?? {}), ...Object.keys(currentScope().all())])].slice(0, 20);
}

function toText(v: unknown): string {
  if (v === undefined || v === null) return '';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

function applyFilter(f: Filter, r: Resolved): Resolved {
  switch (f.name) {
    case 'json':
      return { ...r, value: JSON.stringify(r.value) };
    case 'text':
      return { ...r, value: toText(r.value) };
    case 'upper':
      return { ...r, value: toText(r.value).toUpperCase() };
    case 'lower':
      return { ...r, value: toText(r.value).toLowerCase() };
    case 'trim':
      return { ...r, value: toText(r.value).trim() };
    case 'mask':
      addSecret(r.value);
      return { ...r, secret: true };
    case 'default':
      return r;
    default:
      throw new PbError('E_TEMPLATE', `unknown filter "${f.name}"`, {
        candidates: ['json', 'text', 'default', 'mask', 'upper', 'lower', 'trim'],
      });
  }
}

function resolveRef(raw: string, o: ResolveOptions): Resolved {
  // Nested references resolve first: {{orders[{{index}}].id}}
  const inner = raw.includes('{{') ? String(resolveTemplate(raw, { ...o, display: false })) : raw;
  const [refSrc, ...filterSrc] = splitPipes(inner);
  const filters = filterSrc.map(parseFilter);
  const m = /^([a-z][a-z0-9-]*):(.*)$/s.exec(refSrc);
  let value: unknown;
  let secret = false;
  if (m && sources.has(m[1])) {
    value = sources.get(m[1])!(m[2].trim(), o);
    secret = m[1] === 'secret';
  } else {
    value = lookupData(refSrc, o);
  }
  if (value === undefined) {
    const dflt = filters.find((f) => f.name === 'default');
    if (!dflt) {
      throw new PbError('E_TEMPLATE', `missing reference "${refSrc}"`, {
        fix: "set the value first, or add | default('...')",
        candidates: m ? undefined : candidates(o),
      });
    }
    value = dflt.args[0] ?? '';
  }
  if (secret) addSecret(value);
  let r: Resolved = { value, secret };
  for (const f of filters) r = applyFilter(f, r);
  return r;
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
