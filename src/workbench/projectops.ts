// The project view's operations, an editor for everything: the project's files and folders as one
// nested tree, and the value types (their regexes, checks, generators and parts), read, tried and
// written. The Workbench's Project view draws them; the CLI and the MCP server get them too, as every
// operation.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { DOMParser } from 'linkedom';
import YAML from 'yaml';
import { defineOp, type OpDef, type OpTags, type ParamSpec, PbError } from '../registry/index.ts';
import { VALUE_CODE_PARTS, VALUE_PARTS } from '../lexicon/index.ts';
import { fileDefines, needProfile } from '../steps/index.ts';
import { parkedLines } from './spec.ts';
import { relativePosix, toPosix } from '../paths/index.ts';

const READ: OpTags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' };
const WRITE: OpTags = { ...READ, effect: 'write' };

/** Folders the project tree never shows: tools' output and installed packages. */
const SKIP = new Set([
  'node_modules',
  '.git',
  '.playblocks',
  '.run-store',
  'dist',
  'test-results',
  'playblocks-results',
  'playwright-report',
  'blob-report',
  '.cache',
]);

interface FileNode {
  name: string;
  path: string;
  kind: 'folder' | 'test' | 'flow' | 'call' | 'data' | 'types' | 'profile' | 'code' | 'other';
  /** What a code file defines, by what it holds: tests, flows or both (the Tests and Flows tabs). */
  defines?: ('test' | 'flow')[];
  children?: FileNode[];
  size?: number;
}

function kindOf(rel: string, name: string, defines: ('test' | 'flow')[]): FileNode['kind'] {
  if (defines.includes('test')) return 'test';
  if (defines.includes('flow')) return 'flow';
  if (/\.selectors\.ya?ml$/.test(name)) return 'types';
  const top = rel.split('/')[0];
  if (top === 'calls') return 'call';
  if (top === 'profiles') return 'profile';
  if (/\.(ya?ml|json|csv|xml|txt)$/i.test(name)) return 'data';
  if (/\.[cm]?[jt]s$/.test(name)) return 'code';
  return 'other';
}

/** The project's folders and files, as one nested tree (folders first, then files, by name). */
function projectTree(root: string, dir = root, depth = 0): FileNode[] {
  if (depth > 12) return [];
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const out: FileNode[] = [];
  for (const name of names.sort((a, b) => a.localeCompare(b))) {
    if (SKIP.has(name) || (name.startsWith('.') && name !== '.github')) continue;
    const full = join(dir, name);
    const rel = relativePosix(root, full);
    let st: ReturnType<typeof statSync>;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory())
      out.push({ name, path: rel, kind: 'folder', children: projectTree(root, full, depth + 1) });
    else {
      let defines: ('test' | 'flow')[] = [];
      if (/\.[cm]?[jt]s$/.test(name) && st.size < 2_000_000)
        try {
          defines = fileDefines(name, readFileSync(full, 'utf8'));
        } catch {}
      out.push({
        name,
        path: rel,
        kind: kindOf(rel, name, defines),
        ...(defines.length ? { defines } : {}),
        size: st.size,
      });
    }
  }
  return [...out.filter((x) => x.kind === 'folder'), ...out.filter((x) => x.kind !== 'folder')];
}

export const projectFiles = defineOp({
  name: 'project.files',
  group: 'data',
  summary:
    "The project's folders and files as one nested tree, each file with its kind (test, flow, call, data, types, profile)",
  tags: READ,
  params: {},
  run(_i: Record<string, never>, ctx) {
    return { root: ctx.cwd, tree: projectTree(ctx.cwd) };
  },
});

export const projectFile = defineOp({
  name: 'project.file',
  group: 'data',
  summary: 'One project file: its text, and for YAML, JSON and XML what it holds as data',
  tags: READ,
  params: { path: { type: 'string', required: true, pos: 0, desc: 'the path from the project folder' } },
  run(i: { path: string }, ctx) {
    const full = join(ctx.cwd, i.path);
    if (!full.startsWith(ctx.cwd + sep) || !existsSync(full) || statSync(full).isDirectory())
      throw new PbError('E_NOT_FOUND', `no file ${i.path} in the project`);
    const text = readFileSync(full, 'utf8');
    let data: unknown;
    try {
      if (/\.ya?ml$/i.test(i.path)) data = YAML.parse(text);
      else if (/\.json$/i.test(i.path)) data = JSON.parse(text);
      else if (/\.xml$/i.test(i.path)) data = xmlData(text);
    } catch (e) {
      return { path: i.path, text, error: (e as Error).message };
    }
    return { path: i.path, text, ...(data !== undefined ? { data } : {}) };
  },
});

const projectFileSave = defineOp({
  name: 'project.save',
  group: 'data',
  summary: 'Write one project file that is not code (data, text, .cmd); YAML, JSON and XML must still read',
  tags: WRITE,
  params: {
    path: { type: 'string', required: true, pos: 0, desc: 'the path from the project folder' },
    text: { type: 'string', required: true, pos: 1, desc: 'the whole new text' },
  },
  run(i: { path: string; text: string }, ctx) {
    const full = join(ctx.cwd, i.path);
    if (!full.startsWith(ctx.cwd + sep) || !existsSync(full) || statSync(full).isDirectory())
      throw new PbError('E_NOT_FOUND', `no file ${i.path} in the project`);
    if (/\.(m?[jt]sx?|cjs|cts)$/i.test(i.path))
      throw new PbError('E_INPUT', `${i.path} is code: code.save writes it`, {
        possibleCause: 'this may be because code is checked before it is written (code.save)',
      });
    try {
      if (/\.ya?ml$/i.test(i.path)) YAML.parse(i.text);
      else if (/\.json$/i.test(i.path)) JSON.parse(i.text);
      else if (/\.xml$/i.test(i.path)) xmlData(i.text);
    } catch (e) {
      throw new PbError('E_INPUT', `${i.path} would not read: ${(e as Error).message}`);
    }
    writeFileSync(full, i.text);
    return { path: i.path, saved: true };
  },
});

// ---- XML as a tree: an element is a map of its attributes (@name), its child elements (by tag;
// tag[2] for the second of a tag that repeats) and its text (#text); an element with only text is
// that text. The file is written back from its document, with what stands before and after its
// root element (the declaration, comments) kept as it was. ----
type XNode = { nodeType: number; textContent: string | null; remove(): void };
type El = XNode & {
  tagName: string;
  attributes: ArrayLike<{ name: string; value: string }>;
  children: ArrayLike<El>;
  childNodes: ArrayLike<XNode>;
  getAttribute(n: string): string | null;
  setAttribute(n: string, v: string): void;
  removeAttribute(n: string): void;
  append(...n: unknown[]): void;
  replaceWith(n: unknown): void;
  cloneNode(deep: boolean): El;
  ownerDocument: { createElement(t: string): El; createTextNode(t: string): unknown };
  toString(): string;
};
function xmlRoot(text: string): El {
  const d = new DOMParser().parseFromString(text, 'text/xml') as unknown as { documentElement?: El };
  if (!d.documentElement) throw new PbError('E_INPUT', 'the file does not read as XML');
  return d.documentElement;
}
function keyedChildren(el: El): [string, El][] {
  const kids = Array.from(el.children);
  const count = new Map<string, number>();
  for (const k of kids) count.set(k.tagName, (count.get(k.tagName) ?? 0) + 1);
  const seen = new Map<string, number>();
  return kids.map((k) => {
    const n = (seen.get(k.tagName) ?? 0) + 1;
    seen.set(k.tagName, n);
    return [(count.get(k.tagName) ?? 0) > 1 ? `${k.tagName}[${n}]` : k.tagName, k];
  });
}
const ownText = (el: El) =>
  Array.from(el.childNodes)
    .filter((n) => n.nodeType === 3)
    .map((n) => n.textContent ?? '')
    .join('')
    .trim();
function xmlValue(el: El): unknown {
  const attrs = Array.from(el.attributes);
  const kids = keyedChildren(el);
  if (!attrs.length && !kids.length) return ownText(el);
  const out: Record<string, unknown> = {};
  for (const a of attrs) out[`@${a.name}`] = a.value;
  for (const [k, c] of kids) out[k] = xmlValue(c);
  const t = ownText(el);
  if (t) out['#text'] = t;
  return out;
}
/** What an XML file holds, as the data editor's tree shows it. */
function xmlData(text: string): unknown {
  const root = xmlRoot(text);
  return { [root.tagName]: xmlValue(root) };
}
const xmlChild = (el: El, key: string) => keyedChildren(el).find(([k]) => k === key)?.[1];
function setText(el: El, v: unknown) {
  if (el.children.length)
    throw new PbError('E_INPUT', `<${el.tagName}> holds elements: change them one by one`);
  for (const n of Array.from(el.childNodes)) n.remove();
  el.append(el.ownerDocument.createTextNode(String(v ?? '')));
}
function editXml(text: string, edits: DataEdit[]): string {
  const root = xmlRoot(text);
  const tag = root.tagName;
  const start = text.search(/<(?![?!])/);
  const close = text.lastIndexOf(`</${tag}`);
  const end = close >= 0 ? text.indexOf('>', close) + 1 : text.length;
  const before = start >= 0 ? text.slice(0, start) : '';
  const after = text.slice(end);
  /** The element that holds the last step of a path (the root's tag comes first). */
  const holder = (r: El, at: (string | number)[]) => {
    if (String(at[0]) !== r.tagName) throw new PbError('E_NOT_FOUND', `the root element is <${r.tagName}>`);
    let el = r;
    for (const k of at.slice(1, -1)) {
      const next = xmlChild(el, String(k));
      if (!next) throw new PbError('E_NOT_FOUND', `nothing at ${at.join('.')}`);
      el = next;
    }
    return el;
  };
  for (const e of edits) {
    if (e.restore !== undefined && e.at.length <= 1) return e.restore;
    if (e.at.length < 2) throw new PbError('E_INPUT', 'an XML edit names something inside the root element');
    const parent = holder(root, e.at);
    const last = String(e.at.at(-1));
    if (e.restore !== undefined) {
      let was: El | undefined;
      try {
        was = holder(xmlRoot(e.restore), e.at);
      } catch {}
      if (last.startsWith('@')) {
        const v = was?.getAttribute(last.slice(1));
        if (v === null || v === undefined) parent.removeAttribute(last.slice(1));
        else parent.setAttribute(last.slice(1), v);
      } else if (last === '#text') setText(parent, was ? ownText(was) : '');
      else {
        const cur = xmlChild(parent, last);
        const old = was ? xmlChild(was, last) : undefined;
        if (old && cur) cur.replaceWith(old.cloneNode(true));
        else if (old) parent.append(old.cloneNode(true));
        else cur?.remove();
      }
      continue;
    }
    if (last.startsWith('@')) {
      const name = last.slice(1);
      if (e.remove) parent.removeAttribute(name);
      else if (e.rename !== undefined) {
        const v = parent.getAttribute(name) ?? '';
        parent.removeAttribute(name);
        parent.setAttribute(e.rename.replace(/^@/, ''), v);
      } else parent.setAttribute(name, String(e.set ?? ''));
      continue;
    }
    if (last === '#text') {
      setText(parent, e.remove ? '' : e.set);
      continue;
    }
    const cur = xmlChild(parent, last);
    if (e.remove) cur?.remove();
    else if (e.rename !== undefined) {
      if (!cur) throw new PbError('E_NOT_FOUND', `no <${last}>`);
      const n = parent.ownerDocument.createElement(e.rename.replace(/\[\d+\]$/, ''));
      for (const a of Array.from(cur.attributes)) n.setAttribute(a.name, a.value);
      n.append(...Array.from(cur.childNodes));
      cur.replaceWith(n);
    } else if (cur) setText(cur, e.set);
    else {
      const n = parent.ownerDocument.createElement(last.replace(/\[\d+\]$/, ''));
      n.append(parent.ownerDocument.createTextNode(String(e.set ?? '')));
      parent.append(n);
    }
  }
  return before + root.toString() + after;
}

/** One change the data editor makes: a value set, a key or item removed or renamed, a branch put back. */
interface DataEdit {
  at: (string | number)[];
  set?: unknown;
  remove?: boolean;
  rename?: string;
  /** The file as last saved: the branch at `at` goes back to what it holds there. */
  restore?: string;
}
const BAD_KEY = (k: string | number) => k === '__proto__' || k === 'constructor' || k === 'prototype';

/** Apply edits to YAML text through its document, so comments and layout stay. */
function editYaml(text: string, edits: DataEdit[]): string {
  const doc = YAML.parseDocument(text);
  if (doc.errors.length) throw new PbError('E_INPUT', `the file does not read: ${doc.errors[0].message}`);
  for (const e of edits) {
    if (e.restore !== undefined) {
      if (!e.at.length) return e.restore;
      const saved = YAML.parseDocument(e.restore);
      const node = saved.getIn(e.at, true) as { clone?: () => unknown } | undefined;
      if (node === undefined) doc.deleteIn(e.at);
      else doc.setIn(e.at, node.clone ? node.clone() : node);
    } else if (e.remove) doc.deleteIn(e.at);
    else if (e.rename !== undefined) {
      const parent = e.at.length > 1 ? doc.getIn(e.at.slice(0, -1), true) : doc.contents;
      const pair = YAML.isMap(parent)
        ? parent.items.find((p) => String(YAML.isScalar(p.key) ? p.key.value : p.key) === String(e.at.at(-1)))
        : undefined;
      if (!pair) throw new PbError('E_NOT_FOUND', `no key ${e.at.join('.')}`);
      if (
        YAML.isMap(parent) &&
        parent.items.some((p) => String(YAML.isScalar(p.key) ? p.key.value : p.key) === e.rename)
      )
        throw new PbError('E_INPUT', `${e.rename} is already a key there`);
      if (YAML.isScalar(pair.key)) pair.key.value = e.rename;
      else pair.key = doc.createNode(e.rename);
    } else {
      const cur = doc.getIn(e.at, true);
      const plain = e.set === null || typeof e.set !== 'object';
      if (YAML.isScalar(cur) && plain) cur.value = e.set;
      else doc.setIn(e.at, e.set);
    }
  }
  // Written as close to the file as it reads: flow lists stay [a, b], long text stays on its line.
  return doc.toString({ flowCollectionPadding: false, lineWidth: 0 });
}
/** Apply edits to JSON text (written back with two-space indents, as it reads). */
function editJson(text: string, edits: DataEdit[]): string {
  let v: unknown = JSON.parse(text);
  const end = text.endsWith('\n') ? '\n' : '';
  const parentOf = (root: unknown, at: (string | number)[]) => {
    let o = root as Record<string | number, unknown>;
    for (const k of at.slice(0, -1)) {
      if (o === null || typeof o !== 'object') throw new PbError('E_NOT_FOUND', `nothing at ${at.join('.')}`);
      o = o[k] as Record<string | number, unknown>;
    }
    return o;
  };
  for (const e of edits) {
    if (e.restore !== undefined) {
      if (!e.at.length) return e.restore;
      const saved = JSON.parse(e.restore);
      let x: unknown = saved;
      for (const k of e.at)
        x = x === null || typeof x !== 'object' ? undefined : (x as Record<string | number, unknown>)[k];
      const o = parentOf(v, e.at);
      if (x === undefined)
        Array.isArray(o) ? o.splice(Number(e.at.at(-1)), 1) : delete o[e.at.at(-1) as string];
      else o[e.at.at(-1) as string] = x;
      continue;
    }
    if (!e.at.length) {
      v = e.set;
      continue;
    }
    const o = parentOf(v, e.at);
    const k = e.at.at(-1) as string | number;
    if (e.remove) Array.isArray(o) ? o.splice(Number(k), 1) : delete o[k];
    else if (e.rename !== undefined) {
      if (Object.hasOwn(o, e.rename)) throw new PbError('E_INPUT', `${e.rename} is already a key there`);
      // Keep the key's place among the others.
      const entries = Object.entries(o).map(([key, x]) => [key === String(k) ? e.rename : key, x] as const);
      for (const key of Object.keys(o)) delete o[key];
      for (const [key, x] of entries) o[key as string] = x;
    } else o[k] = e.set;
  }
  return JSON.stringify(v, null, 2) + end;
}

export const dataEdit = defineOp({
  name: 'data.edit',
  group: 'data',
  summary:
    "The data editor's change to a YAML, JSON or XML file's text, not written until saved: set, remove, rename, or restore a branch; comments and layout kept (XML: @name an attribute, #text the text, tag[2] the second tag)",
  example:
    'npx playblocks data.edit data/users.yaml --text "$(cat data/users.yaml)" --edits \'[{"at":["ada","name"],"set":"Ada"}]\'',
  tags: READ,
  params: {
    path: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'the file, from the project folder (its kind by its extension)',
    },
    text: { type: 'string', required: true, desc: 'the text as the editor holds it now' },
    edits: {
      type: 'json',
      required: true,
      desc: '[{"at": ["users", 0, "name"], "set": "Ada"} | {"at": […], "remove": true} | {"at": […], "rename": "key"} | {"at": […], "restore": "<the saved text>"}]',
    },
  },
  run(i: { path: string; text: string; edits: DataEdit[] }) {
    const edits = Array.isArray(i.edits) ? i.edits : [i.edits];
    for (const e of edits) {
      if (!e || !Array.isArray(e.at) || e.at.some(BAD_KEY) || (e.rename !== undefined && BAD_KEY(e.rename)))
        throw new PbError('E_INPUT', 'each edit needs "at", a list of keys and item numbers');
    }
    if (!/\.(ya?ml|json|xml)$/i.test(i.path))
      throw new PbError('E_INPUT', `${i.path} is not a YAML, JSON or XML file`);
    const json = /\.json$/i.test(i.path);
    const xml = /\.xml$/i.test(i.path);
    // No edits: the text as it is, read again (undo and redo bring back a text the editor kept).
    const text = !edits.length
      ? i.text
      : json
        ? editJson(i.text, edits)
        : xml
          ? editXml(i.text, edits)
          : editYaml(i.text, edits);
    const data = json ? JSON.parse(text) : xml ? xmlData(text) : YAML.parse(text);
    return { path: i.path, text, data };
  },
});

/** A value type's parts only code can give, as `valuetypes.list` names them. */
const CODE_ONLY = Object.keys(VALUE_CODE_PARTS).filter(
  (k) => !VALUE_PARTS.some((p) => p.key.split('.')[0] === k),
);

/** A profile and those it is in, outermost first (`Pega/Claims`: `Pega`, then itself). */
const profilesTo = (profile?: string): string[] => {
  const segs = (profile ?? '').split('/').filter(Boolean);
  return segs.map((_, k) => segs.slice(0, k + 1).join('/'));
};

/** The project's value types, read from its files: those refused where these profiles are in force, each with why. */
async function refusedTypes(cwd: string, chain: string[]) {
  const { loadTypes } = await import('../steps/index.ts');
  return (await loadTypes(cwd)).filter((r) => {
    const [top, ...rest] = relativePosix(cwd, r.file).split('/');
    const own = top === 'profiles' ? rest.slice(0, -1).join('/') : '';
    return r.kind === 'valuetype' && (!own || own === 'default' || chain.includes(own));
  });
}

/** A value type in force as a tool uses it: one a run would stop at is refused here with the same words. */
async function typeInForce(cwd: string, name: string, profile?: string) {
  const { profileChain } = await import('../steps/index.ts');
  const { valueTypeDef } = await import('../lexicon/index.ts');
  const chain = profile ? profilesTo(profile) : profileChain().filter((p) => p !== 'default');
  const refused = await refusedTypes(cwd, chain);
  const def = valueTypeDef(name, chain);
  // A variant is read by the types it is a variant of.
  const line = new Set<string>();
  for (let n: string | undefined = name; n && !line.has(n); n = valueTypeDef(n, chain)?.of) line.add(n);
  const why = refused.find((r) => line.has(r.name));
  if (why) throw why.error;
  if (!def)
    throw new PbError('E_NOT_FOUND', `no value type "${name}"${chain.length ? ` in ${chain.at(-1)}` : ''}`);
  return { def, chain };
}

/** The file a project's own value types are written to (a selectors file, read with the types). */
const VALUE_TYPES_FILE = 'valuetypes.selectors.yaml';

export const valueTypesList = defineOp({
  name: 'valuetypes.list',
  group: 'data',
  summary:
    'Every value type in force (in a profile with --profile): the ways it is written, its members, the type it is a variant of, what it reads and refuses, whether it can make one up, and where it was defined; one a file defines and a run would stop at says why (refused)',
  tags: READ,
  params: {
    profile: { type: 'string', desc: 'the value types in force in this profile (nested: Pega/Claims)' },
  },
  async run(i: { profile?: string }, ctx) {
    const chain = profilesTo(i.profile);
    const refused = await refusedTypes(ctx.cwd, chain);
    const { valueTypeDef, valueTypeNames, valueTypeProfiles } = await import('../lexicon/index.ts');
    // One that is refused stands in the list with why: a run stops at it.
    const none = refused
      .filter((r) => !valueTypeDef(r.name, chain))
      .map((r) => ({
        name: r.name,
        writings: [],
        reads: {},
        refuses: {},
        generates: false,
        code: [],
        from: relativePosix(ctx.cwd, r.file),
        refused: r.error.message,
      }));
    const known = valueTypeNames().flatMap((n) => {
      const d = valueTypeDef(n, chain);
      if (!d) return [];
      const by = valueTypeProfiles(n).filter((p) => chain.includes(p));
      return [
        {
          ...(by.length ? { profile: by.at(-1) } : {}),
          name: n,
          writings: (d.writings ?? []).map(String),
          ...(d.of ? { of: d.of } : {}),
          ...(d.about ? { about: d.about } : {}),
          ...(d.plural ? { plural: d.plural } : {}),
          ...(d.members
            ? { members: Object.fromEntries(Object.entries(d.members).map(([k, m]) => [k, m.kind])) }
            : {}),
          ...(d.tags ? { tags: d.tags } : {}),
          reads: d.reads ?? {},
          refuses: d.refuses ?? {},
          ...(d.currency ? { currency: d.currency } : {}),
          ...(d.tolerance !== undefined ? { tolerance: d.tolerance } : {}),
          ...(d.step !== undefined ? { step: d.step } : {}),
          ...(d.near ? { near: d.near } : {}),
          ...(d.unit ? { unit: d.unit } : {}),
          ...(d.units ? { units: d.units } : {}),
          generates: !!d.generate,
          // What only code says about it (how it reads, writes and compares values …): its names.
          code: CODE_ONLY.filter(
            (k) =>
              (d as unknown as Record<string, unknown>)[k] !== undefined &&
              // Made up from what it reads (a file's own way) is not code.
              !(k === 'generate' && d.from && d.reads),
          ),
          from: d.from ? relativePosix(ctx.cwd, d.from) : 'PlayBlocks',
          ...((why) => (why ? { refused: why } : {}))(
            refused.find((r) => r.name === n && r.file === d.from)?.error.message,
          ),
        },
      ];
    });
    return [...known, ...none];
  },
});

/** Where a value type is written: the project's file, or the profile's own. */
function valueTypesFile(cwd: string, profile?: string): string {
  return join(profile ? needProfile(cwd, profile) : cwd, VALUE_TYPES_FILE);
}

export const valueTypesTry = defineOp({
  name: 'valuetypes.try',
  group: 'data',
  summary:
    'Try a value type on some text: the values of it in the text (and what is only written like one), whether the whole text is one and why not, and each value’s members',
  example: 'npx playblocks valuetypes.try order-id "your order ORD-104233 is ready"',
  tags: READ,
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the value type' },
    text: { type: 'string', required: true, pos: 1, desc: 'the text to look in' },
    profile: { type: 'string', desc: 'as in this profile (default: the profile setting in force)' },
  },
  async run(i: { name: string; text: string; profile?: string }, ctx) {
    const { chain } = await typeInForce(ctx.cwd, i.name, i.profile);
    const { lookIn, membersOf, whyNot, withProfiles } = await import('../lexicon/index.ts');
    return withProfiles(chain, () => {
      const why = whyNot(i.text, i.name);
      const { kept, dropped } = lookIn(i.text, i.name);
      return {
        whole: !why,
        ...(why ? { why: why.message } : {}),
        found: kept.map(({ text }) => ({ value: text, members: membersOf(text, i.name) })),
        dropped: dropped.map(({ text }) => text),
      };
    });
  },
});

export const valueTypesGenerate = defineOp({
  name: 'valuetypes.generate',
  group: 'data',
  summary: 'Make up values of a value type (for test data), each with its members',
  tags: READ,
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the value type' },
    count: { type: 'number', desc: 'how many (default 3)' },
    profile: { type: 'string', desc: 'as in this profile (default: the profile setting in force)' },
  },
  async run(i: { name: string; count?: number; profile?: string }, ctx) {
    const { def, chain } = await typeInForce(ctx.cwd, i.name, i.profile);
    const { membersOf, withProfiles } = await import('../lexicon/index.ts');
    const make = def.generate;
    if (!make)
      throw new PbError('E_INPUT', `the value type "${i.name}" cannot make values up`, {
        possibleCause:
          'this may be because its definition has no generator (what it reads shows what one looks like)',
      });
    return withProfiles(chain, () =>
      Array.from({ length: Math.max(1, Math.min(i.count ?? 3, 50)) }, () => {
        const v = make();
        return { value: v, members: membersOf(v, i.name) };
      }),
    );
  },
});

/** The value type parts as parameters, by each part's kind. */
const VALUE_PART_PARAMS: Record<string, ParamSpec> = Object.fromEntries(
  VALUE_PARTS.filter((p) => p.key !== 'writings').reduce<[string, ParamSpec][]>((out, p) => {
    const [top, sub] = p.key.split('.');
    if (sub !== undefined) {
      const subs = VALUE_PARTS.filter((x) => x.key.startsWith(`${top}.`));
      if (!out.some(([k]) => k === top))
        out.push([
          top,
          {
            type: 'json',
            desc: `${subs.map((x) => `${x.key.slice(top.length + 1)}: ${x.about}`).join('; ')}`,
          },
        ]);
      return out;
    }
    const type = (
      {
        text: 'string',
        number: 'number',
        list: 'strings',
        csv: 'strings',
        'map-number': 'json',
        'map-text': 'json',
        'map-member': 'json',
      } as const
    )[p.kind];
    out.push([top, { type, desc: p.about }]);
    return out;
  }, []),
);

export const valueTypesSave = defineOp({
  name: 'valuetypes.save',
  group: 'data',
  summary: `Define or change one of the project's own value types (written to ${VALUE_TYPES_FILE}): a lowercase name, the ways it is written (each a regex of the whole value), the type it is a variant of, what it is (about), and what it reads and refuses`,
  example: `npx playblocks valuetypes.save order-id "ORD-[0-9]{6}" --reads '{"ORD-104233":"ORD-104233"}'`,
  tags: WRITE,
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'lowercase, words joined by dashes' },
    writings: {
      type: 'strings',
      pos: 1,
      desc: 'the ways it is written, each a regex of the whole value whose named groups are its members (none: a variant, written as its parent is)',
    },
    // Every other part of a value type, from the value type parts table (src/lexicon/valueparts.ts):
    // a nested part (near.fraction, near.by) is one json parameter of its own.
    ...VALUE_PART_PARAMS,
    profile: {
      type: 'string',
      desc: "the profile's own (profiles/<name>/valuetypes.selectors.yaml), in force where the profile is; may give a shipped type again",
    },
  },
  async run(i: { profile?: string; name: string } & Record<string, unknown>, ctx) {
    const { defineValueType, removeValueType, valueTypeDef, valueTypeProfiles, withProfiles, wrongExamples } =
      await import('../lexicon/index.ts');
    const was = valueTypeDef(i.name, []);
    if (was && !was.from && !i.profile)
      throw new PbError('E_INPUT', `"${i.name}" is one of PlayBlocks' own value types`, {
        possibleCause:
          'this may be because a shipped type is changed by a variant of it: give the new one its own name and "of"',
      });
    // One name, one meaning: a value type is never spelt like a word of another kind (a member, told by
    // the possessive before it, may be).
    const { stepEngine } = await import('../steps/index.ts');
    const clash = stepEngine(ctx.cwd).compiled.forms.find(
      (f) => f.text === i.name.toLowerCase() && f.kind !== 'valuetype' && f.kind !== 'member',
    );
    if (clash)
      throw new PbError(
        'E_INPUT',
        `the value type "${i.name}" is spelt like the ${clash.kind} "${clash.key}": one name, one meaning`,
        {
          possibleCause:
            'this may be because the name is taken by the grammar; give the value type another name',
        },
      );
    // Every part given, as the parts table names it (an empty text or list is no part).
    const def = Object.fromEntries(
      ['writings', ...Object.keys(VALUE_PART_PARAMS)].flatMap((k) => {
        const v = i[k];
        return v === undefined || v === '' || (Array.isArray(v) && !v.length) ? [] : [[k, v]];
      }),
    );
    const file = valueTypesFile(ctx.cwd, i.profile);
    const own = i.profile && i.profile !== 'default' ? i.profile : undefined;
    const scope = own ? { profile: own } : {};
    // Read as a file reads it, so what is saved is what loads (and a bad part is refused here).
    const { valueTypeFromFile } = await import('../steps/index.ts');
    const before =
      own && !valueTypeProfiles(i.name).includes(own) ? undefined : valueTypeDef(i.name, own ? [own] : []);
    defineValueType(valueTypeFromFile(file, i.name, def), scope);
    const wrong = withProfiles(own ? [own] : [], () => wrongExamples(i.name));
    if (wrong.length) {
      // What was in force before stays: nothing is saved that does not do what it says.
      if (before?.from) defineValueType(before, scope);
      else removeValueType(i.name, scope);
      throw new PbError('E_INPUT', `"${i.name}" does not do what its examples say: ${wrong.join('; ')}`, {
        possibleCause:
          'this may be because an example is not a value of the type, or because a writing is too narrow or too wide',
      });
    }
    const doc = existsSync(file)
      ? ((YAML.parse(readFileSync(file, 'utf8')) ?? {}) as Record<string, unknown>)
      : {};
    const types = { ...((doc.valueTypes ?? {}) as Record<string, unknown>), [i.name]: def };
    writeFileSync(file, YAML.stringify({ ...doc, valueTypes: types }));
    return {
      name: i.name,
      file: relativePosix(ctx.cwd, file),
      ...(i.profile ? { profile: i.profile } : {}),
    };
  },
});

export const valueTypesRemove = defineOp({
  name: 'valuetypes.remove',
  group: 'data',
  summary: `Remove one of the project's own value types (from ${VALUE_TYPES_FILE})`,
  tags: WRITE,
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the value type' },
    profile: { type: 'string', desc: "remove the profile's own (the one above it is in force again)" },
  },
  async run(i: { name: string; profile?: string }, ctx) {
    const file = valueTypesFile(ctx.cwd, i.profile);
    const doc = existsSync(file)
      ? ((YAML.parse(readFileSync(file, 'utf8')) ?? {}) as Record<string, unknown>)
      : {};
    const types = { ...((doc.valueTypes ?? {}) as Record<string, unknown>) };
    if (!(i.name in types))
      throw new PbError('E_NOT_FOUND', `"${i.name}" is not one of the project's own value types`);
    delete types[i.name];
    writeFileSync(file, YAML.stringify({ ...doc, valueTypes: types }));
    const { removeValueType } = await import('../lexicon/index.ts');
    removeValueType(i.name, i.profile && i.profile !== 'default' ? { profile: i.profile } : {});
    return { name: i.name, removed: true };
  },
});

/** One hit of the project search: what it is, where, and the line or key path it matched. */
interface SearchHit {
  kind: 'file' | 'test' | 'flow' | 'data';
  /** The project file. */
  file: string;
  /** What matched: the file name, a test's or flow's title, or a data key path. */
  label: string;
  line?: number;
  /** For data: a short preview of the value. */
  preview?: string;
}

const TITLE = /^\s*(?:test|it|flow|test\.describe|describe)(?:\.(?:only|skip|fixme))?\(\s*(['"`])(.+?)\1/;

function walkFiles(nodes: FileNode[], out: FileNode[] = []): FileNode[] {
  for (const n of nodes) n.kind === 'folder' ? walkFiles(n.children ?? [], out) : out.push(n);
  return out;
}

function dataHits(v: unknown, path: string[], file: string, has: (s: string) => boolean, out: SearchHit[]) {
  if (out.length > 400 || path.length > 6 || v === null || typeof v !== 'object') return;
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    const p = [...path, k];
    const leaf = x === null || typeof x !== 'object';
    if (has(k) || (leaf && has(String(x))))
      out.push({ kind: 'data', file, label: p.join('.'), preview: JSON.stringify(x).slice(0, 60) });
    dataHits(x, p, file, has, out);
  }
}

/** The one search across the project: file names, test and flow titles, data keys and values. */
function searchProject(root: string, query: string, kinds?: string[], limit = 50): SearchHit[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  const has = (s: string) => s.toLowerCase().includes(q);
  const want = (k: string) => !kinds?.length || kinds.includes(k);
  const out: SearchHit[] = [];
  for (const f of walkFiles(projectTree(root))) {
    if (want('file') && has(f.path)) out.push({ kind: 'file', file: f.path, label: f.name });
    if ((f.size ?? 0) > 2_000_000) continue;
    if ((f.kind === 'test' || f.kind === 'flow') && want(f.kind === 'test' ? 'test' : 'flow')) {
      let text: string;
      try {
        text = readFileSync(join(root, f.path), 'utf8');
      } catch {
        continue;
      }
      const parked = text.includes('parked(') ? parkedLines(text) : undefined;
      text.split('\n').forEach((line, k) => {
        const m = TITLE.exec(line);
        if (m && has(m[2]) && !parked?.has(k + 1))
          out.push({ kind: f.kind === 'test' ? 'test' : 'flow', file: f.path, label: m[2], line: k + 1 });
      });
    } else if (f.kind === 'data' && want('data') && /\.(ya?ml|json|xml)$/i.test(f.name)) {
      try {
        const text = readFileSync(join(root, f.path), 'utf8');
        const data = /\.json$/i.test(f.name)
          ? JSON.parse(text)
          : /\.xml$/i.test(f.name)
            ? xmlData(text)
            : YAML.parse(text);
        dataHits(data, [], f.path, has, out);
      } catch {}
    }
  }
  // Exact and starting matches first, then by kind, file and line: the same order every time.
  const rank = (h: SearchHit) =>
    h.label.toLowerCase() === q ? 0 : h.label.toLowerCase().startsWith(q) ? 1 : 2;
  const order = ['test', 'flow', 'data', 'file'];
  return out
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        order.indexOf(a.kind) - order.indexOf(b.kind) ||
        a.file.localeCompare(b.file) ||
        (a.line ?? 0) - (b.line ?? 0),
    )
    .slice(0, limit);
}

const projectSearch = defineOp({
  name: 'project.search',
  group: 'data',
  summary:
    'Search the whole project at once: file names, test and flow titles, data keys and values; one ranked list with where each hit is',
  tags: READ,
  params: {
    query: { type: 'string', required: true, pos: 0, desc: 'the text to find, any case' },
    kind: { type: 'string', desc: 'only these kinds, comma separated: test, flow, data, file' },
    limit: { type: 'number', desc: 'at most this many hits (default 50)' },
  },
  run(i: { query: string; kind?: string; limit?: number }, ctx) {
    const kinds = i.kind
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const bad = kinds?.filter((k) => !['test', 'flow', 'data', 'file'].includes(k));
    if (bad?.length)
      throw new PbError('E_INPUT', `no search kind ${bad.join(', ')}`, {
        candidates: ['test', 'flow', 'data', 'file'],
      });
    return searchProject(ctx.cwd, i.query, kinds, i.limit ?? 50);
  },
});

/**
 * Whether the project can run its tests: a project that names PlayBlocks as a dependency needs it
 * installed (node_modules/playblocks); without it every test file's `import … from 'playblocks'`
 * fails before PlayBlocks can say why.
 */
const projectReady = defineOp({
  name: 'project.ready',
  group: 'data',
  summary:
    'Whether the project can run its tests: PlayBlocks installed where its package.json names it (node_modules/playblocks), and what to do when it is not',
  tags: READ,
  params: {},
  run(_i: Record<string, never>, ctx) {
    let pkg: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } = {};
    try {
      pkg = JSON.parse(readFileSync(join(ctx.cwd, 'package.json'), 'utf8'));
    } catch {}
    const named = !!(pkg.dependencies?.playblocks ?? pkg.devDependencies?.playblocks);
    const installed = existsSync(join(ctx.cwd, 'node_modules', 'playblocks', 'package.json'));
    if (!named || installed) return { ready: true };
    return {
      ready: false,
      why: 'PlayBlocks is not installed in this project (no node_modules/playblocks), so its test files cannot import it',
      fix: 'run `npm install` in the project folder (in the sample project, double-click build.cmd)',
    };
  },
});

/** A new file or folder of the project (New file…, New folder…, a new data file). */
const projectNew = defineOp({
  name: 'project.new',
  group: 'data',
  summary: 'A new file (--text, or empty) or --folder in the project',
  example: 'npx playblocks project.new data/users/carol.yaml --text "{}"',
  tags: { ...READ, effect: 'write' },
  params: {
    path: { type: 'string', required: true, pos: 0 },
    folder: { type: 'boolean' },
    text: { type: 'string', desc: 'what a new file holds' },
  },
  run(i: { path: string; folder?: boolean; text?: string }, ctx) {
    const rel = toPosix(i.path).replace(/^\/+|\/+$/g, '');
    const full = join(ctx.cwd, rel);
    if (!rel || !full.startsWith(ctx.cwd + sep) || rel.split('/').includes('..'))
      throw new PbError('E_INPUT', `${i.path} is not a path inside the project`);
    if (existsSync(full)) throw new PbError('E_INPUT', `${rel} exists already`);
    if (i.folder) mkdirSync(full, { recursive: true });
    else {
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, i.text ?? '');
    }
    return { path: rel, ...(i.folder ? { folder: true } : {}) };
  },
});

export const projectOps: OpDef[] = [
  projectNew,
  projectReady,
  projectFiles,
  projectFile,
  projectFileSave,
  dataEdit,
  projectSearch,
  valueTypesList,
  valueTypesTry,
  valueTypesGenerate,
  valueTypesSave,
  valueTypesRemove,
];
