import { defineOp, type OpDef } from '../registry/index.ts';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { catalogEntry, catalogKeys, entryValue, IGNORED, resetCatalog } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { type Expr, parseExpr } from './expr.ts';
import { scan } from './parse.ts';
import { FUNCTIONS, onResolve, resolve } from './resolve.ts';

/** Paths are shown with / on every OS. */
const posix = (p: string) => p.replaceAll('\\', '/');

const READ = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

/** Problems in one template: bad syntax or unknown functions (for checks before a run). */
export function checkTemplate(text: string): string[] {
  const out: string[] = [];
  let parts: ReturnType<typeof scan>;
  try {
    parts = scan(text);
  } catch (e) {
    return [(e as Error).message];
  }
  const walk = (e: Expr) => {
    if (e.t === 'call') {
      if (!FUNCTIONS[e.name])
        out.push(`unknown function "${e.name}" (known: ${Object.keys(FUNCTIONS).join(', ')})`);
      e.args.forEach(walk);
    } else if (e.t === 'list') e.items.forEach(walk);
    else if (e.t === 'obj') for (const [, v] of e.entries) walk(v);
  };
  for (const p of parts) {
    if (p.kind !== 'ref' || p.raw.includes('{{')) continue;
    try {
      walk(parseExpr(p.raw));
    } catch (e) {
      out.push((e as Error).message);
    }
  }
  return out;
}

/** The top-level keys a line's {{ }} references read. */
function refHeads(line: string): string[] {
  const out: string[] = [];
  const walk = (e: Expr) => {
    if (e.t === 'ref') out.push(e.source === 'file' ? e.key.split('.')[0] : e.source ? '' : e.key);
    else if (e.t === 'call') e.args.forEach(walk);
    else if (e.t === 'list') e.items.forEach(walk);
    else if (e.t === 'obj') for (const [, v] of e.entries) walk(v);
  };
  try {
    for (const p of scan(line)) {
      if (p.kind !== 'ref') continue;
      try {
        walk(parseExpr(p.raw));
      } catch {
        // a bad reference is reported by check, not here
      }
    }
  } catch {
    // an unclosed {{ in plain code
  }
  return out;
}

function sourceFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 8) return;
    for (const name of readdirSync(dir)) {
      if (IGNORED.has(name) || name.startsWith('.')) continue;
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full, depth + 1);
      else if (/\.(ts|js|mjs|ya?ml|json)$/.test(name)) out.push(full);
    }
  };
  walk(root, 0);
  return out;
}

export const resolveOp = defineOp({
  name: 'resolve',
  summary: 'Resolve a {{...}} template (secrets masked)',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    template: { type: 'string', required: true, pos: 0 },
    values: { type: 'json', desc: 'JSON object of values to resolve against' },
    config: { type: 'json', desc: 'JSON object for config: references' },
  },
  run(i: { template: string; values?: Record<string, unknown>; config?: Record<string, unknown> }, ctx) {
    const value = resolve(i.template, { values: i.values, config: i.config, cwd: ctx.cwd, display: true });
    return { value };
  },
});

export const keysList = defineOp({
  name: 'keys.list',
  summary:
    'Every key in the project: data files, calls, flows, and selectors, with their files (clashes shown)',
  tags: READ,
  run: (_i, ctx) => catalogKeys(ctx.cwd),
});

export const keysShow = defineOp({
  name: 'keys.show',
  summary: 'The value of a data key from the files layer',
  tags: READ,
  params: { key: { type: 'string', required: true, pos: 0 } },
  run(i: { key: string }, ctx) {
    const e = catalogEntry(i.key, 'data', ctx.cwd);
    if (!e)
      throw new PbError('E_NOT_FOUND', `no data key "${i.key}"`, {
        candidates: catalogKeys(ctx.cwd)
          .map((k) => k.key)
          .slice(0, 20),
      });
    return { key: i.key, file: posix(relative(ctx.cwd, e.file)), value: entryValue(e, ctx.cwd) };
  },
});

export const keysWhere = defineOp({
  name: 'keys.where',
  summary: 'Where a key is defined and where specs and data use it',
  tags: READ,
  params: { key: { type: 'string', required: true, pos: 0 } },
  run(i: { key: string }, ctx) {
    const def = catalogKeys(ctx.cwd).filter((k) => k.key === i.key);
    const used: { file: string; line: number; text: string }[] = [];
    for (const f of sourceFiles(ctx.cwd)) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((l, n) => {
          if (l.includes('{{') && refHeads(l).includes(i.key))
            used.push({ file: posix(relative(ctx.cwd, f)), line: n + 1, text: l.trim().slice(0, 160) });
        });
    }
    return { key: i.key, defined: def, used };
  },
});

export const keysExplain = defineOp({
  name: 'keys.explain',
  summary: 'Resolve a {{...}} template and name the layer that answered each reference',
  tags: { ...READ, input: ['control'], view: ['full'] },
  params: { template: { type: 'string', required: true, pos: 0 } },
  run(i: { template: string }, ctx) {
    const seen: { ref: string; layers: string[] }[] = [];
    capture = (e) => seen.push({ ref: e.ref, layers: e.layers });
    try {
      const value = resolve(i.template, { cwd: ctx.cwd, display: true });
      return { value, refs: seen };
    } finally {
      capture = undefined;
    }
  },
});

let capture: ((e: { ref: string; layers: string[] }) => void) | undefined;
onResolve((e) => capture?.(e));

export const keysWrite = defineOp({
  name: 'keys.write',
  summary:
    "Change a value in a data file by key path (users.admin.name), keeping the file's comments and layout; other files are untouched",
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    path: { type: 'string', required: true, pos: 0, desc: 'key path, e.g. users.admin.name' },
    value: { type: 'json', required: true, pos: 1 },
  },
  run(i: { path: string; value: unknown }, ctx) {
    const [head, ...rest] = i.path.split('.');
    if ([head, ...rest].some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype' || !k))
      throw new PbError('E_INPUT', `not a writable key path: ${i.path}`);
    const e = catalogEntry(head, 'data', ctx.cwd);
    if (!e) throw new PbError('E_NOT_FOUND', `no data key "${head}"`);
    const text = readFileSync(e.file, 'utf8');
    let out: string;
    if (/\.json$/i.test(e.file)) {
      const v = JSON.parse(text);
      if (!rest.length) {
        // A file that names its own key keeps that "key" field.
        const own =
          v && typeof v === 'object' && !Array.isArray(v) && typeof v.key === 'string' ? { key: v.key } : {};
        out = `${JSON.stringify(own.key !== undefined && i.value && typeof i.value === 'object' && !Array.isArray(i.value) ? { ...own, ...i.value } : i.value, null, 2)}\n`;
      } else {
        let o = v as Record<string, unknown>;
        for (const k of rest.slice(0, -1)) {
          if (!Object.hasOwn(o, k) || o[k] === null || typeof o[k] !== 'object') o[k] = {};
          o = o[k] as Record<string, unknown>;
        }
        o[rest.at(-1)!] = i.value;
        out = `${JSON.stringify(v, null, 2)}\n`;
      }
    } else {
      const Y = createRequire(import.meta.url)('yaml') as typeof import('yaml');
      const doc = Y.parseDocument(text);
      // Change only what differs, so comments and layout around unchanged values stay.
      const plain = (v: unknown) => v !== null && typeof v === 'object' && !Array.isArray(v);
      const js = (n: unknown) =>
        n && typeof (n as { toJSON?: () => unknown }).toJSON === 'function'
          ? (n as { toJSON: () => unknown }).toJSON()
          : n;
      const sync = (at: (string | number)[], want: unknown) => {
        const have = js(at.length ? doc.getIn(at, true) : doc.contents);
        if (plain(want) && plain(have)) {
          for (const k of Object.keys(have as object)) {
            // The file's own "key:" line is not part of its value; keep it.
            if (!at.length && k === 'key') continue;
            if (!Object.hasOwn(want as object, k)) doc.deleteIn([...at, k]);
          }
          for (const [k, v] of Object.entries(want as object)) sync([...at, k], v);
        } else if (JSON.stringify(have) !== JSON.stringify(want)) {
          if (at.length) doc.setIn(at, want);
          else doc.contents = doc.createNode(want) as never;
        }
      };
      sync(
        rest.map((k) => (/^\d+$/.test(k) ? Number(k) : k)),
        i.value,
      );
      out = doc.toString();
    }
    writeFileSync(e.file, out);
    resetCatalog();
    return { key: head, file: posix(relative(ctx.cwd, e.file)), changed: out !== text };
  },
});

export const ops: OpDef[] = [resolveOp, keysList, keysShow, keysWhere, keysExplain, keysWrite];
