import { defineOp, type OpDef } from '../registry/index.ts';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, extname, join, relative } from 'node:path';
import {
  catalogEntry,
  catalogKeys,
  dataFile,
  dataRoot,
  entryValue,
  IGNORED,
  parsePath,
  resetCatalog,
  selectTreePath,
  treeNameClashes,
  resetTree,
  treeNames,
  treeValue,
} from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { deltaOps } from './deltaops.ts';
import { rootNames } from './query.ts';
import { toQuery } from './reading.ts';
import { readHead, references, scan } from './reference.ts';
import { onResolve, resolve, templateProblem, unreadable } from './resolve.ts';
import { toPosix } from '../paths/index.ts';

/** Paths are shown with / on every OS. */

const READ = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

/** Problems in one template: bad syntax or unknown functions (for checks before a run). */
export function checkTemplate(text: string, known: string[] = []): string[] {
  const out: string[] = [];
  let parts: ReturnType<typeof scan>;
  try {
    parts = scan(text);
  } catch (e) {
    return [(e as Error).message];
  }
  for (const p of parts) {
    if (p.kind !== 'ref') continue;
    const problem = p.problem ?? templateProblem(p.raw, known);
    if (problem) out.push(problem);
  }
  return out;
}

/** The references of a text that cannot be read, each with why: its inside, as the text writes it. */
export function unreadReferences(text: string): { raw: string; why: string }[] {
  return references(text).flatMap((r) => {
    const why = r.problem ?? unreadable(r.raw);
    return why === undefined ? [] : [{ raw: r.raw, why }];
  });
}

/** The top-level keys a line's {{ }} references read. */
function refHeads(line: string): string[] {
  const out: string[] = [];
  try {
    for (const p of scan(line)) {
      if (p.kind !== 'ref' || p.raw.includes('{{')) continue;
      const raw = p.raw.trim();
      try {
        const h = readHead(raw);
        if (h.layers) out.push(...rootNames(toQuery(h.rest)).map((r) => r.name));
        else if (h.source === 'file') out.push(h.rest.split('.')[0]);
        else if (!h.source && !h.bad) out.push(...rootNames(toQuery(raw)).map((r) => r.name));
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

const resolveOp = defineOp({
  name: 'resolve',
  group: 'sentences',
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

const keysList = defineOp({
  name: 'keys.list',
  group: 'data',
  summary:
    'Every key in the project: data files, calls, flows, and selectors, with their files (clashes shown)',
  tags: READ,
  run: (_i, ctx) => catalogKeys(ctx.cwd),
});

const keysShow = defineOp({
  name: 'keys.show',
  group: 'data',
  summary: 'The value of a data key from the files layer',
  example: 'npx playblocks keys.show users.ada',
  tags: READ,
  params: { key: { type: 'string', required: true, pos: 0 } },
  run(i: { key: string }, ctx) {
    const e = catalogEntry(i.key, 'data', ctx.cwd);
    if (!e) {
      // A path of the data tree (a file or folder name) opens the same way.
      const t = treeFile(i.key, ctx.cwd);
      // The tree's one path selector: names matched as the tree matches them.
      let x = t ? selectTreePath(i.key, ctx.cwd) : undefined;
      if (t && x !== undefined) {
        let ownKey: string | undefined;
        if (x && typeof x === 'object' && !Array.isArray(x)) {
          const { $key: k, ...rest } = x as Record<string, unknown>;
          if (typeof k === 'string') ownKey = k;
          x = rest;
        }
        return { key: i.key, file: toPosix(relative(ctx.cwd, t.file)), value: x, ownKey };
      }
    }
    if (!e)
      throw new PbError('E_NOT_FOUND', `no data key "${i.key}"`, {
        candidates: catalogKeys(ctx.cwd)
          .map((k) => k.key)
          .slice(0, 20),
      });
    // A file that declares its own key ($key) names it here (a copy can't keep it).
    const ownKey = basename(e.file).replace(/\.[^.]+$/, '') !== e.key ? e.key : undefined;
    return { key: i.key, file: toPosix(relative(ctx.cwd, e.file)), value: entryValue(e, ctx.cwd), ownKey };
  },
});

const keysWhere = defineOp({
  name: 'keys.where',
  group: 'data',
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
            used.push({ file: toPosix(relative(ctx.cwd, f)), line: n + 1, text: l.trim().slice(0, 160) });
        });
    }
    return { key: i.key, defined: def, used };
  },
});

const keysExplain = defineOp({
  name: 'keys.explain',
  group: 'data',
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

const keysWrite = defineOp({
  name: 'keys.write',
  group: 'data',
  summary:
    "Change a value in a data file by key path (users.admin.name), keeping the file's comments and layout; other files are untouched",
  example: 'npx playblocks keys.write users.ada.name \'"Ada"\'',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    path: { type: 'string', required: true, pos: 0, desc: 'key path, e.g. users.admin.name' },
    value: { type: 'json', required: true, pos: 1 },
  },
  run(i: { path: string; value: unknown }, ctx) {
    const [head, ...rest] = parsePath(i.path).map(String);
    if ([head, ...rest].some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype' || !k))
      throw new PbError('E_INPUT', `not a writable key path: ${i.path}`);
    // A key names a data file by its own key, or (the data tree) by its folders and name.
    let e: { file: string } | undefined = catalogEntry(head, 'data', ctx.cwd);
    if (!e) {
      const segs = [head, ...rest];
      for (let k = segs.length; k >= 1 && !e; k--)
        for (const ext of ['.yaml', '.yml', '.json']) {
          const f = join(dataRoot(ctx.cwd), ...segs.slice(0, k)) + ext;
          if (existsSync(f)) {
            e = { file: f };
            rest.splice(0, rest.length, ...segs.slice(k));
            break;
          }
        }
    }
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
      // A changed value is patched in the text itself where it can be (a scalar replaced by a
      // scalar), so everything else in the file stays byte for byte; adding or removing keys
      // re-writes the file through the YAML library (comments kept).
      const edits: { start: number; end: number; text: string }[] = [];
      let structural = false;
      const scalarText = (want: unknown, node: { type?: string }): string => {
        if (typeof want !== 'string') return String(want);
        const plainOk =
          node.type === 'PLAIN' &&
          /^[\w .@/+-]+$/.test(want) &&
          !/^\s|\s$/.test(want) &&
          !/^(true|false|null|~|yes|no|on|off)$/i.test(want) &&
          Number.isNaN(Number(want));
        return plainOk ? want : JSON.stringify(want);
      };
      const sync = (at: (string | number)[], want: unknown) => {
        const have = js(at.length ? doc.getIn(at, true) : doc.contents);
        if (plain(want) && plain(have)) {
          for (const k of Object.keys(have as object)) {
            // The file's own `$key` line is not part of its value; keep it.
            if (!at.length && k === '$key') continue;
            if (!Object.hasOwn(want as object, k)) {
              doc.deleteIn([...at, k]);
              structural = true;
            }
          }
          for (const [k, v] of Object.entries(want as object)) sync([...at, k], v);
        } else if (Array.isArray(want) && Array.isArray(have) && want.length === have.length) {
          for (const [n, v] of want.entries()) sync([...at, n], v);
        } else if (JSON.stringify(have) !== JSON.stringify(want)) {
          const node = (at.length ? doc.getIn(at, true) : doc.contents) as
            | { range?: [number, number, number]; type?: string; value?: unknown }
            | undefined;
          const isScalar = (v: unknown) => v === null || typeof v !== 'object';
          if (node?.range && isScalar(want) && isScalar(have) && 'value' in node && have !== undefined)
            edits.push({ start: node.range[0], end: node.range[1], text: scalarText(want, node) });
          else structural = true;
          if (at.length) doc.setIn(at, want);
          else doc.contents = doc.createNode(want) as never;
        }
      };
      sync(
        rest.map((k) => (/^\d+$/.test(k) ? Number(k) : k)),
        i.value,
      );
      if (structural) out = doc.toString();
      else {
        out = text;
        for (const ed of edits.sort((a, b) => b.start - a.start))
          out = out.slice(0, ed.start) + ed.text + out.slice(ed.end);
      }
    }
    writeFileSync(e.file, out);
    resetCatalog();
    return { key: head, file: toPosix(relative(ctx.cwd, e.file)), changed: out !== text };
  },
});

export const templateCheck = defineOp({
  name: 'template.check',
  group: 'sentences',
  summary:
    'Problems in a {{ }} template (bad syntax, unknown functions, a name read as subtraction), for red pills',
  tags: READ,
  params: { text: { type: 'string', required: true, pos: 0 } },
  run: (i: { text: string }) => ({ problems: checkTemplate(i.text) }),
});

/** One level of a value, for the click-in tree: name, kind and a short preview of each part. */
function children(v: unknown): { name: string; kind: string; preview: string }[] {
  const prev = (x: unknown) => {
    const t = typeof x === 'string' ? JSON.stringify(x) : (JSON.stringify(x) ?? String(x));
    return t.length > 60 ? `${t.slice(0, 58)}…` : t;
  };
  const kind = (x: unknown) => (Array.isArray(x) ? 'list' : x && typeof x === 'object' ? 'object' : 'value');
  if (Array.isArray(v)) return v.map((x, n) => ({ name: String(n), kind: kind(x), preview: prev(x) }));
  if (v && typeof v === 'object')
    return Object.entries(v)
      .filter(([k]) => k !== '$key')
      .map(([k, x]) => ({ name: k, kind: kind(x), preview: prev(x) }));
  return [];
}

export const dataTree = defineOp({
  name: 'data.tree',
  group: 'data',
  summary:
    'One level of the data tree (or of a file) for the click-in reference picker: the parts under a path, each with its kind and a preview',
  tags: READ,
  params: {
    path: { type: 'string', pos: 0, desc: 'segments joined by "/" (names may hold dots); empty for the top' },
    file: { type: 'string', desc: 'a file path from the data root, to browse inside it instead' },
  },
  run(i: { path?: string; file?: string }, ctx) {
    resetTree();
    const segs = (i.path ?? '').split('/').filter(Boolean);
    let v: unknown;
    if (i.file) v = dataFile(i.file, ctx.cwd);
    else if (!segs.length)
      return {
        root: toPosix(relative(ctx.cwd, dataRoot(ctx.cwd)) || '.'),
        parts: treeNames(ctx.cwd).map((n) => {
          const x = treeValue(n, ctx.cwd);
          return {
            name: n,
            kind: Array.isArray(x) ? 'list' : x && typeof x === 'object' ? 'object' : 'value',
            preview: '',
          };
        }),
      };
    else v = treeValue(segs[0], ctx.cwd);
    for (const s of i.file ? segs : segs.slice(1)) {
      if (v === null || typeof v !== 'object')
        throw new PbError('E_NOT_FOUND', `nothing under ${segs.join('.')}`);
      v = (v as Record<string, unknown>)[s];
    }
    return { path: segs, parts: children(v), value: v !== null && typeof v === 'object' ? undefined : v };
  },
});

export const dataFiles = defineOp({
  name: 'data.files',
  group: 'data',
  summary: 'Files under the data root (searchable), for the file selector; files are only read, never run',
  tags: READ,
  params: { query: { type: 'string', pos: 0, desc: 'part of the path, any case' } },
  run(i: { query?: string }, ctx) {
    const root = dataRoot(ctx.cwd);
    const q = (i.query ?? '').toLowerCase();
    const files = sourceFiles(root)
      .map((f) => toPosix(relative(root, f)))
      .filter((f) => !q || f.toLowerCase().includes(q))
      .sort()
      .slice(0, 500);
    return { root: toPosix(relative(ctx.cwd, root) || '.'), files };
  },
});

/** Every {{ }} reference to `from` (a key or a dotted path) in the project's source and data. */
function renamePlaces(from: string, to: string, cwd: string) {
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // The name as a whole path step: after {{ or a layer pin or a prefix, before . [ | } space or (.
  const re = new RegExp(`(\\{\\{\\s*(?:[a-z][a-z0-9,\\s-]*:\\s*)?)${esc}(?=[\\s.[|}()])`, 'g');
  const out: { file: string; line: number; before: string; after: string }[] = [];
  for (const f of sourceFiles(cwd)) {
    const lines = readFileSync(f, 'utf8').split('\n');
    lines.forEach((l, n) => {
      if (!l.includes('{{')) return;
      const after = l.replace(re, `$1${to}`);
      if (after !== l)
        out.push({ file: toPosix(relative(cwd, f)), line: n + 1, before: l.trim(), after: after.trim() });
    });
  }
  return { re, places: out };
}

/** The data-tree file a dotted path lands in (users.alice.role -> data/users/alice.yaml, ["role"]). */
function treeFile(path: string, cwd: string): { file: string; inner: string[] } | undefined {
  const segs = path.split('.');
  let dir = dataRoot(cwd);
  for (let k = 0; k < segs.length; k++) {
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return undefined;
    }
    const lower = segs[k].toLowerCase();
    const sub = names.find((n) => n.toLowerCase() === lower && statSync(join(dir, n)).isDirectory());
    if (sub) {
      dir = join(dir, sub);
      continue;
    }
    const file = names.find(
      (n) => /\.(ya?ml|json)$/i.test(n) && n.replace(/\.[^.]+$/, '').toLowerCase() === lower,
    );
    return file ? { file: join(dir, file), inner: segs.slice(k + 1) } : undefined;
  }
  // The whole path is a folder.
  return { file: dir, inner: [] };
}

export const keysRename = defineOp({
  name: 'keys.rename',
  group: 'data',
  summary:
    'Rename a key or a data path everywhere: lists every place first (dry run by default); with --apply changes each reference and the data entry',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    from: { type: 'string', required: true, pos: 0 },
    to: { type: 'string', required: true, pos: 1 },
    apply: { type: 'boolean', desc: 'make the changes (otherwise only list them)' },
  },
  run(i: { from: string; to: string; apply?: boolean }, ctx) {
    if (!/^[\w$`-]+(\.[\w$`-]+)*$/.test(i.to)) throw new PbError('E_INPUT', `"${i.to}" is not a key or path`);
    const { re, places } = renamePlaces(i.from, i.to, ctx.cwd);
    const head = i.from.split('.')[0];
    const declared = catalogEntry(head, 'data', ctx.cwd);
    const isDeclared = !!declared && basename(declared.file).replace(/\.[^.]+$/, '') !== head;
    const entry = (i.from.includes('.') || !isDeclared ? treeFile(i.from, ctx.cwd) : undefined) ?? declared;
    const last = i.from.split('.').at(-1)!;
    const newLast = i.to.split('.').at(-1)!;
    const sameParent = i.from.split('.').slice(0, -1).join('.') === i.to.split('.').slice(0, -1).join('.');
    if (!i.apply)
      return {
        from: i.from,
        to: i.to,
        places,
        entry: entry ? toPosix(relative(ctx.cwd, entry.file)) : undefined,
      };
    for (const f of new Set(places.map((p) => p.file))) {
      const full = join(ctx.cwd, f);
      writeFileSync(full, readFileSync(full, 'utf8').replace(re, `$1${i.to}`));
    }
    // The entry itself: a tree file or folder is renamed on disk; a nested key is renamed in its
    // file (same parent only); a file's own $key line is changed in place.
    let renamed: string | undefined;
    const tree = entry && 'inner' in entry ? (entry as { file: string; inner: string[] }) : undefined;
    if (tree && !tree.inner.length && sameParent) {
      // A whole file or folder of the tree: rename it on disk (same folder, same extension).
      const target = join(dirname(tree.file), newLast + extname(tree.file));
      if (existsSync(target))
        throw new PbError('E_STATE', `${toPosix(relative(ctx.cwd, target))} already exists`);
      renameSync(tree.file, target);
      renamed = toPosix(relative(ctx.cwd, target));
    } else if (entry && sameParent) {
      const text = readFileSync(entry.file, 'utf8');
      // Path segments inside the file, with the file's own name first (as for catalog keys).
      const segs = 'inner' in entry ? [head, ...(entry.inner as string[])] : i.from.split('.');
      const own = new RegExp(
        `^(\\s*["']?\\$key["']?:\\s*['"]?)${head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(['"]?,?\\s*)$`,
        'm',
      );
      if (segs.length === 1 && own.test(text)) {
        writeFileSync(entry.file, text.replace(own, `$1${i.to}$2`));
        renamed = toPosix(relative(ctx.cwd, entry.file));
      } else if (segs.length > 1 && !/\.json$/i.test(entry.file)) {
        const Y = createRequire(import.meta.url)('yaml') as typeof import('yaml');
        const doc = Y.parseDocument(text);
        const parentPath = segs.slice(1, -1);
        const parent = parentPath.length ? doc.getIn(parentPath, true) : doc.contents;
        const pair = (parent as { items?: { key: { value?: unknown } }[] })?.items?.find(
          (x) => x.key?.value === last,
        );
        if (pair) {
          (pair.key as { value: unknown }).value = newLast;
          writeFileSync(entry.file, doc.toString());
          renamed = toPosix(relative(ctx.cwd, entry.file));
        }
      } else if (segs.length > 1) {
        const v = JSON.parse(text);
        let o = v;
        for (const k of segs.slice(1, -1)) o = o?.[k];
        if (o && Object.hasOwn(o, last)) {
          const next = Object.fromEntries(Object.entries(o).map(([k, x]) => [k === last ? newLast : k, x]));
          for (const k of Object.keys(o)) delete o[k];
          Object.assign(o, next);
          writeFileSync(entry.file, `${JSON.stringify(v, null, 2)}\n`);
          renamed = toPosix(relative(ctx.cwd, entry.file));
        }
      }
    }
    resetCatalog();
    resetTree();
    return { from: i.from, to: i.to, changed: places.length, entry: renamed };
  },
});

/** The pre-push hook `data.names --install` writes (a POSIX shell script; Git for Windows runs it too). */
const PRE_PUSH_HOOK = `#!/bin/sh
# PlayBlocks: names in one folder of the data tree must not clash.
npx --no-install playblocks data.names || {
  echo "PlayBlocks: rename the clashing names above before pushing (or push with --no-verify)." >&2
  exit 1
}
`;

const dataNames = defineOp({
  name: 'data.names',
  group: 'data',
  summary:
    'Check the data tree for names that clash in one folder ignoring extension, case, spaces and punctuation (a file and a folder too); fails when any do. --install adds it as a Git pre-push hook',
  tags: { ...READ, effect: 'write' },
  params: { install: { type: 'boolean', desc: 'write .git/hooks/pre-push that runs this check' } },
  run(i: { install?: boolean }, ctx) {
    resetTree();
    if (i.install) {
      const git = join(ctx.cwd, '.git');
      if (!existsSync(git) || !statSync(git).isDirectory())
        throw new PbError('E_NOT_FOUND', 'no .git folder here', {
          possibleCause: 'the command may be running outside the repository root',
        });
      const hooks = join(git, 'hooks');
      mkdirSync(hooks, { recursive: true });
      const file = join(hooks, 'pre-push');
      if (existsSync(file) && !readFileSync(file, 'utf8').includes('playblocks data.names'))
        throw new PbError('E_STATE', ".git/hooks/pre-push exists and is not PlayBlocks' own", {
          possibleCause:
            'the hook may be another tool\'s (the line "npx --no-install playblocks data.names || exit 1" can be added to it by hand)',
        });
      writeFileSync(file, PRE_PUSH_HOOK);
      chmodSync(file, 0o755);
    }
    const clashes = treeNameClashes(ctx.cwd);
    if (clashes.length)
      throw new PbError(
        'E_INPUT',
        `names clash in the data tree: ${clashes.map((c) => `${c.folder}: ${c.names.join(' and ')}`).join('; ')}`,
        {
          possibleCause:
            'two names may be the same once the file extension, letter case, spaces and punctuation are ignored (renaming one of each pair settles it)',
        },
      );
    return {
      ok: true,
      root: toPosix(relative(ctx.cwd, dataRoot(ctx.cwd)) || '.'),
      ...(i.install ? { hook: '.git/hooks/pre-push' } : {}),
    };
  },
});

export const ops: OpDef[] = [
  dataNames,
  resolveOp,
  keysList,
  keysShow,
  keysWhere,
  keysExplain,
  keysWrite,
  keysRename,
  templateCheck,
  dataTree,
  dataFiles,
  ...deltaOps,
];
