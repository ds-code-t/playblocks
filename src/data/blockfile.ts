// Blocks saved as plain TypeScript files, each one call the file exports by default, read without
// running the file (a CI job, the Workbench, an agent) and written back in place, keeping the rest of
// it and its comments. The Workbench shows each as a block; the text is editable without it. Two
// shapes, and nothing else reads or writes one:
//
// - A settings block, one map: a profile's (`profiles/<Name>/profile.ts`; the root profile, the
//   master block, is `profiles/default/profile.ts`), the upgrade check's (`pb_settings/upgrade.ts`)
//   and the profile builder's catalog map (`profiles/<App>/catalog-map.ts`). It holds plain values
//   only (text, numbers, true or false, lists and maps of them):
//
//     import { profile } from 'playblocks';
//     export default profile({ includes: ['Pega'], winners: { Field: 'Pega' } });
//
// - A definition, one to a file in its profile's folder: its kind, its name and its parts, plain
//   values but for a part that is code, whose text is given (a run imports the file for it), or
//   'off'. Loose parts are kept in parked({ … }), never in force:
//
//     import { define } from 'playblocks';
//     export default define('shortcut', 'Save all', { otherwise: 'Control+Shift+S' });
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseBabel, parseExpression } from '@babel/parser';
import { type CodeText, codeText, holdsCode, isCode, kindId, PbError } from '../registry/index.ts';
import { toPosix } from '../paths/index.ts';

type Node = { type: string; start?: number | null; end?: number | null; [k: string]: unknown };

const BLOCK = Symbol.for('playblocks.block');

/** A block as its file exports it: which kind, and its header. */
export interface SettingsBlock<K extends string = string> {
  readonly kind: K;
  readonly header: Record<string, unknown>;
  readonly [BLOCK]: true;
}

function block<K extends string>(kind: K, header: Record<string, unknown> = {}): SettingsBlock<K> {
  return { kind, header, [BLOCK]: true } as SettingsBlock<K>;
}

/** The profile builder's catalog map (`profiles/<App>/catalog-map.ts`). */
export const catalogMap = (header: Record<string, unknown> = {}) => block('catalogMap', header);

/** A file's top-level statements, and the call it exports by default. */
function parsed(text: string, file: string): { body: Node[]; call?: Node } {
  let ast: { program: { body: Node[] } };
  try {
    ast = parseBabel(text, { sourceType: 'module', plugins: ['typescript'] }) as never;
  } catch (e) {
    throw new PbError('E_CONFIG', `${file} cannot be read: ${(e as Error).message}`);
  }
  const { body } = ast.program;
  for (const st of body) {
    if (st.type !== 'ExportDefaultDeclaration') continue;
    const d = untyped(st.declaration as Node);
    if (d.type === 'CallExpression') return { body, call: d };
  }
  return { body };
}

/** The imports of a file, each name by what it is there: `define` of playblocks, called `d` here. */
function importsIn(body: Node[]): { local: string; imported?: string; from: string }[] {
  return body.flatMap((st) =>
    st.type === 'ImportDeclaration'
      ? (st.specifiers as Node[]).map((s) => {
          const said = s.imported as Node | undefined;
          return {
            local: (s.local as Node).name as string,
            // The whole module under one name has none of its own.
            ...(s.type === 'ImportNamespaceSpecifier'
              ? {}
              : { imported: String(said ? (said.name ?? said.value) : 'default') }),
            from: String((st.source as Node).value),
          };
        })
      : [],
  );
}

/** Whether a call is one of a function of playblocks: by its name, the name its import gives it, or as one of the module's (`pb.define`). */
function calls(call: Node | null | undefined, fn: string, body: Node[] = []): call is Node {
  const callee = call?.type === 'CallExpression' ? (call.callee as Node) : undefined;
  if (!callee) return false;
  const ours = importsIn(body).filter((i) => i.from === 'playblocks');
  if (callee.type === 'Identifier') {
    const named = ours.find((i) => i.local === callee.name);
    return (named?.imported ?? callee.name) === fn;
  }
  const [of, part] = [callee.object, callee.property] as (Node | undefined)[];
  return (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    part?.name === fn &&
    ours.some((i) => i.imported === undefined && i.local === of?.name)
  );
}

/** The `<fn>(...)` call that the file exports by default. */
export function blockCall(text: string, file: string, fn: string): { args: Node[] } {
  const { body, call } = parsed(text, file);
  if (calls(call, fn, body)) return { args: call.arguments as Node[] };
  throw new PbError('E_CONFIG', `${file} does not export a ${fn} block`, {
    possibleCause: `the file may have no export default ${fn}({ ... }) (import { ${fn} } from 'playblocks')`,
  });
}

/** An expression without what only says its type (`{ … } satisfies Parts`). */
const untyped = (n: Node): Node =>
  n.type === 'TSAsExpression' || n.type === 'TSSatisfiesExpression' ? untyped(n.expression as Node) : n;

const keyOf = (p: Node): string => {
  const k = p.key as Node;
  return k.type === 'Identifier' ? (k.name as string) : String(k.value);
};

/**
 * A plain value written in a file: literals, and lists and maps of them. What is none is given to
 * `other` with its type, which says what stands for it.
 */
export function plainValue(n: Node, other: (n: Node) => unknown): unknown {
  switch (n.type) {
    case 'ObjectExpression': {
      const out: Record<string, unknown> = {};
      const props = n.properties as Node[];
      // A computed name, a spread, a getter: the map is no plain one.
      if (props.some((p) => p.computed || !['ObjectProperty', 'ObjectMethod'].includes(p.type)))
        return other(n);
      for (const p of props)
        out[keyOf(p)] = p.type === 'ObjectMethod' ? other(p) : plainValue(p.value as Node, other);
      return out;
    }
    case 'ArrayExpression':
      return (n.elements as (Node | null)[]).map((e) => (e ? plainValue(e, other) : null));
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return n.value;
    case 'NullLiteral':
      return null;
    case 'TemplateLiteral':
      if ((n.expressions as Node[]).length === 0)
        return ((n.quasis as Node[])[0].value as { cooked: string }).cooked;
      break;
    case 'UnaryExpression':
      if (n.operator === '-' && (n.argument as Node).type === 'NumericLiteral')
        return -((n.argument as Node).value as number);
      break;
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
      return plainValue(n.expression as Node, other);
  }
  return other(n);
}

/** A header's value: plain, or refused. */
function literal(n: Node, file: string): unknown {
  return plainValue(n, (x) => {
    throw new PbError('E_CONFIG', `${file}: the header holds plain values only (found ${x.type})`, {
      possibleCause:
        'the header is read without running it, so it may hold only plain values (text, numbers, true or false, lists and maps)',
    });
  });
}

const IDENT = /^[A-Za-z_$][\w$]*$/;

/** One entry of a map as source, on a line of its own. */
const propertyOf = (k: string, v: unknown, indent: string): string =>
  isCode(v) && v.method
    ? `${indent}${v.code},`
    : `${indent}${IDENT.test(k) ? k : sourceOf(k)}: ${sourceOf(v, indent)},`;

/** A plain value as TypeScript source, in the project's style (single quotes, trailing commas). */
export function sourceOf(v: unknown, indent = ''): string {
  const inner = `${indent}  `;
  if (v === null) return 'null';
  if (isCode(v)) return v.code;
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    const one = `[${v.map((x) => sourceOf(x, indent)).join(', ')}]`;
    if (!one.includes('\n') && one.length < 90) return one;
    return `[\n${v.map((x) => `${inner}${sourceOf(x, inner)},`).join('\n')}\n${indent}]`;
  }
  if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    if (!entries.length) return '{}';
    return `{\n${entries.map(([k, x]) => propertyOf(k, x, inner)).join('\n')}\n${indent}}`;
  }
  // A text with both quote marks (a line that writes a custom step) stands in backticks, with nothing to escape.
  if (typeof v === 'string' && v.includes("'") && v.includes('"') && !/[`\\\n]|\$\{/.test(v))
    return `\`${v}\``;
  if (typeof v === 'string')
    return `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
  return String(v);
}

const cache = new Map<
  string,
  { mtime: number; size: number; header: Record<string, unknown>; args: number }
>();

/** A block file's header and how many arguments its call has; undefined without the file. */
export function readBlockFile(
  file: string,
  fn: string,
  shown = file,
): { header: Record<string, unknown>; args: number } | undefined {
  if (!existsSync(file)) return undefined;
  // Time and size: a quick second write on Windows can keep the same time.
  const { mtimeMs: mtime, size } = statSync(file);
  const c = cache.get(file);
  if (c && c.mtime === mtime && c.size === size) return { header: c.header, args: c.args };
  const { args } = blockCall(readFileSync(file, 'utf8'), shown, fn);
  const header = args[0] ? (literal(args[0], shown) as Record<string, unknown>) : {};
  if (header === null || typeof header !== 'object' || Array.isArray(header))
    throw new PbError('E_CONFIG', `${shown}: the header is a map of settings`);
  cache.set(file, { mtime, size, header, args: args.length });
  return { header, args: args.length };
}

/**
 * Write a block file's header, keeping the rest of the file (comments, a body) as it is; a new
 * file gets `intro` (comment lines) and the import.
 */
/** A value's source put where another stood: its later lines indented as the line it starts on. */
function indented(src: string, text: string, start: number): string {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const pad = /^[ \t]*/.exec(text.slice(lineStart, start))?.[0] ?? '';
  return src.replaceAll('\n', `\n${pad}`);
}

export function writeBlockFile(
  file: string,
  fn: string,
  header: Record<string, unknown>,
  intro = '',
  shown = file,
): void {
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      `${intro}import { ${fn} } from 'playblocks';\n\nexport default ${fn}(${sourceOf(header)});\n`,
    );
  } else {
    const text = readFileSync(file, 'utf8');
    const { args } = blockCall(text, shown, fn);
    const at = args[0];
    const next =
      at && at.start != null && at.end != null
        ? text.slice(0, at.start) + indented(sourceOf(header), text, at.start) + text.slice(at.end)
        : text.replace(new RegExp(`${fn}\\(\\s*\\)`), `${fn}(${sourceOf(header)})`);
    writeFileSync(file, next);
  }
  cache.delete(file);
}

// ---------- a definition's file ----------

/** What a definition's file says, read without running it. */
export interface DefinitionText {
  /** Its kind's id (`type` for `element type`). */
  kind: string;
  name: string;
  /** Its parts: plain values, and code as its text. */
  parts: Record<string, unknown>;
  /** It switches the definition of this name off. */
  off?: true;
  /** Loose parts, kept and never in force. */
  parked: Record<string, unknown>[];
  /** What stands outside the shape, by its line: it is kept, and no tool reads it. */
  outside: { line: number; text: string }[];
  /** The line it stands on; none for one that is in no file of its own. */
  line?: number;
}

const lineAt = (text: string, at: number): number => text.slice(0, at).split('\n').length;
/** What a file that defines something holds, whatever its import calls it. */
const DEFINES = /\bdefine\b/;
const definitions = new Map<string, { mtime: number; size: number; said: DefinitionText | undefined }>();

/** The definition a file holds; undefined for a file that exports none. */
export function readDefinitionFile(file: string, shown = file): DefinitionText | undefined {
  const { mtimeMs: mtime, size } = statSync(file);
  const had = definitions.get(file);
  if (had && had.mtime === mtime && had.size === size) return had.said;
  const said = definitionIn(readFileSync(file, 'utf8'), shown);
  definitions.set(file, { mtime, size, said });
  return said;
}

/** A piece of a file that is no plain value, as its code. */
const codeOf =
  (text: string) =>
  (n: Node): CodeText =>
    codeText(text.slice(n.start as number, n.end as number), n.type === 'ObjectMethod');

const expressionOf = (code: string): Node =>
  parseExpression(code, { sourceType: 'module', plugins: ['typescript'] }) as unknown as Node;

/**
 * Code given as text for the part of a name: an expression, or that part written as a method
 * (`read(v) { … }`), as a file may have it. Refused where it is neither.
 */
export function codeGiven(text: string, name: string): CodeText {
  const code = text.trim();
  try {
    expressionOf(code);
    return codeText(code);
  } catch (e) {
    const method = methodIn(code);
    if (method === name) return codeText(code, true);
    throw new PbError(
      'E_INPUT',
      method
        ? `this is the code of "${method}", and "${name}" is asked for: ${code}`
        : `this is no piece of code: ${code} (${(e as Error).message})`,
      {
        possibleCause:
          'this may be because it is more than one expression, such as (have, want) => have.startsWith(want)',
      },
    );
  }
}

/** The name of the method a text is, as one of a map's own; undefined for any other text. */
function methodIn(code: string): string | undefined {
  try {
    const map = expressionOf(`({ ${code} })`);
    const [one, ...more] = map.properties as Node[];
    return !more.length && one?.type === 'ObjectMethod' && one.kind === 'method' && !one.computed
      ? keyOf(one)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The line of a definition that a file makes and does not export: `define(…)` standing alone or kept
 * under a name, where nothing is exported by default. No reader finds it.
 */
export function unexportedDefinition(file: string): number | undefined {
  const text = readFileSync(file, 'utf8');
  if (!DEFINES.test(text) || !/['"]playblocks['"]/.test(text)) return undefined;
  const { body, call } = parsed(text, file);
  if (calls(call, 'define', body)) return undefined;
  const made = body.find((st) => {
    const d = st.type === 'ExportNamedDeclaration' ? (st.declaration as Node | null) : st;
    const given =
      d?.type === 'VariableDeclaration'
        ? (d.declarations as Node[]).map((x) => x.init as Node | null)
        : [d?.type === 'ExpressionStatement' ? (d.expression as Node) : null];
    return given.some((x) => calls(x, 'define', body));
  });
  return made && lineAt(text, made.start as number);
}

/** The loose map of parts a statement parks (`parked({ … })`); undefined for any other, a test's parked code included. */
function parkedMap(st: Node, body: Node[]): Node | undefined {
  const x = st.type === 'ExpressionStatement' ? (st.expression as Node) : undefined;
  const [map] = calls(x, 'parked', body) ? (x.arguments as Node[]) : [];
  return map?.type === 'ObjectExpression' ? map : undefined;
}

function definitionIn(text: string, shown: string): DefinitionText | undefined {
  if (!DEFINES.test(text)) return undefined;
  const { body, call } = parsed(text, shown);
  if (!calls(call, 'define', body)) return undefined;
  const [kind, name, parts, ...more] = call.arguments as Node[];
  const wrong = (why: string): never => {
    throw new PbError('E_CONFIG', `${shown}: ${why}`, {
      possibleCause:
        "this may be because a definition is written another way: define(<kind>, <name>, { <its parts> }), or 'off' in place of the parts",
    });
  };
  for (const [n, what] of [
    [kind, 'its kind'],
    [name, 'its name'],
  ] as const)
    if (n?.type !== 'StringLiteral' || !String(n.value).trim()) wrong(`a definition says ${what} as text`);
  if (!parts || more.length) wrong('a definition is its kind, its name and its parts');
  const off = parts.type === 'StringLiteral' && parts.value === 'off';
  const map = (n: Node): Record<string, unknown> => {
    const v = plainValue(n, codeOf(text));
    if (untyped(n).type !== 'ObjectExpression' || isCode(v))
      wrong('the parts of a definition are a plain map');
    return v as Record<string, unknown>;
  };
  const parked: Record<string, unknown>[] = [];
  const outside: DefinitionText['outside'] = [];
  for (const st of body) {
    if (st.type === 'ImportDeclaration' || st.type === 'ExportDefaultDeclaration') continue;
    const loose = parkedMap(st, body);
    if (loose) parked.push(map(loose));
    else
      outside.push({
        line: lineAt(text, st.start as number),
        text: text.slice(st.start as number, st.end as number),
      });
  }
  return {
    kind: kindId(String(kind.value)),
    name: String(name.value).trim(),
    parts: off ? {} : map(parts),
    ...(off ? { off: true as const } : {}),
    parked,
    outside,
    line: lineAt(text, call.start as number),
  };
}

const isMap = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v) && !isCode(v);
/** The entries a map gives, those with no value left out. */
const entriesOf = (map: Record<string, unknown>): [string, unknown][] =>
  Object.entries(map).filter(([, v]) => v !== undefined);

/** Whether two values say the same. Of a map that holds code nothing says the order its entries came in. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  if (!isMap(a) || !isMap(b)) return JSON.stringify(a) === JSON.stringify(b);
  const [had, has] = [entriesOf(a), entriesOf(b)];
  const anyOrder = holdsCode(a) && holdsCode(b);
  return (
    had.length === has.length &&
    had.every(([k, v], i) => (anyOrder ? k in b : has[i][0] === k) && sameValue(v, b[k]))
  );
}
/** Where the line a place stands on begins and ends, its line break with it. */
const lineOf = (text: string, start: number, end: number): [number, number] => {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const to = text.indexOf('\n', end);
  return [from, to < 0 ? text.length : to + 1];
};

/** Lines to put into a file, each ending as the lines of that file do. */
const linedAs = (text: string, lines: string): string =>
  /\r\n/.test(text) ? lines.replace(/\r?\n/g, '\r\n') : lines;

/**
 * Whether a map written in a file is edited entry by entry, and not written anew: it is a plain one with
 * something in it before and after, its entries stand in the order they did, any new one after them, and
 * one on a single line takes no more of them. Of one that holds code nothing says the order: who gives such
 * a map gives the code beside its plain values.
 */
function editedInside(node: Node | undefined, text: string, was: unknown, now: unknown): boolean {
  if (node?.type !== 'ObjectExpression' || !isMap(was) || !isMap(now)) return false;
  const [had, has] = [entriesOf(was).map(([k]) => k), entriesOf(now).map(([k]) => k)];
  if (!had.length || !has.length) return false;
  const kept = had.filter((k) => has.includes(k));
  const src = text.slice(node.start as number, node.end as number);
  if (has.length > kept.length && !/\n|\/\*/.test(src)) return false;
  return holdsCode(now) || kept.every((k, i) => has[i] === k);
}

/**
 * A map's source with other entries: each that says the same keeps its text and the comments around
 * it; one that says something else has its value put in place, or, where it is a map itself, what
 * changed in it; one no longer given goes with its line, and a new one comes last. `path`: the way to the
 * map from the definition's parts.
 */
function mapEdited(text: string, shown: string, now: Record<string, unknown>, path: string[] = []): string {
  const givenBy = (map: Node, k: string) => {
    const p = (map.properties as Node[]).find((x) => keyOf(x) === k);
    return p?.type === 'ObjectProperty' ? untyped(p.value as Node) : undefined;
  };
  const mapOf = (t: string) =>
    path.reduce((map, k) => givenBy(map, k)!, untyped((parsed(t, shown).call!.arguments as Node[])[2]));
  const at = mapOf(text);
  const was = plainValue(at, codeOf(text)) as Record<string, unknown>;
  const cuts: [number, number, string][] = [];
  const inner: string[] = [];
  for (const p of at.properties as Node[]) {
    const k = keyOf(p);
    const [start, end] = [p.start as number, p.end as number];
    const [from] = lineOf(text, start, start);
    if (now[k] === undefined) {
      const past = end + (/^\s*,/.exec(text.slice(end))?.[0].length ?? 0);
      const [, to] = lineOf(text, start, past);
      const alone = !text.slice(from, start).trim() && !text.slice(past, to).trim();
      cuts.push(alone ? [from, to, ''] : [start, past, '']);
    } else if (!sameValue(was[k], now[k])) {
      if (editedInside(givenBy(at, k), text, was[k], now[k])) {
        inner.push(k);
        continue;
      }
      const pad = /^[ \t]*/.exec(text.slice(from))?.[0] ?? '';
      cuts.push([start, end, linedAs(text, propertyOf(k, now[k], pad).slice(pad.length, -1))]);
    }
  }
  let out = text;
  for (const [from, to, s] of cuts.sort((x, y) => y[0] - x[0])) out = out.slice(0, from) + s + out.slice(to);
  for (const k of inner) out = mapEdited(out, shown, now[k] as Record<string, unknown>, [...path, k]);
  const fresh = entriesOf(now).filter(([k]) => !(k in was));
  if (!fresh.length) return out;
  const next = mapOf(out);
  const close = (next.end as number) - 1;
  const last = (next.properties as Node[]).at(-1);
  const begin = (last?.end as number) ?? (next.start as number) + 1;
  const padAt = (at: number) => /^[ \t]*/.exec(out.slice(lineOf(out, at, at)[0]))![0];
  const pad = padAt(close);
  // Beside the entries there, as far in as the last of them, where that one begins its line.
  const by = last ? padAt(last.start as number) : pad;
  const beside = by.length > pad.length && by.startsWith(pad) ? by : `${pad}  `;
  const between = out.slice(begin, close).trimEnd();
  const comma = last && !/^\s*,/.test(between) ? ',' : '';
  const lines = fresh.map(([k, v]) => propertyOf(k, v, beside)).join('\n');
  return `${out.slice(0, begin)}${comma}${between}${linedAs(out, `\n${lines}\n${pad}`)}${out.slice(close)}`;
}

/** A file's text, taking one more name from playblocks. */
function importing(text: string, name: string): string {
  const imp = /import\s*\{([^}]*)\}\s*from\s*'playblocks';/.exec(text);
  const names = (imp?.[1] ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (names.includes(name)) return text;
  const line = `import { ${[...names, name].sort().join(', ')} } from 'playblocks';`;
  return imp ? text.replace(imp[0], line) : `${linedAs(text, `${line}\n`)}${text}`;
}

const isNode = (v: unknown): v is Node =>
  !!v && typeof v === 'object' && typeof (v as Node).type === 'string';
/** The nodes right inside one. */
const inside = (n: Node): Node[] =>
  Object.entries(n).flatMap(([k, v]) =>
    k === 'loc' || k.endsWith('Comments') ? [] : [v].flat().filter(isNode),
  );

let library: Set<string> | undefined;
/** The names playblocks gives code: what its index lets out, types left out. */
function libraryNames(): Set<string> {
  if (library) return library;
  const index = fileURLToPath(new URL(`../index${extname(import.meta.url)}`, import.meta.url));
  const names = new Set<string>();
  for (const st of parsed(readFileSync(index, 'utf8'), index).body)
    if (st.type === 'ExportNamedDeclaration' && st.exportKind !== 'type')
      for (const x of st.specifiers as Node[])
        if (x.exportKind !== 'type') names.add((x.exported as Node).name as string);
  library = names;
  return names;
}

/** The names a definition's code uses that playblocks gives and its file, whatever part of it, does not. */
function namesMissing(text: string, shown: string): string[] {
  const used = new Set<string>();
  const made = new Set<string>(['undefined', 'arguments']);
  const makes = (n: Node | null | undefined): void => {
    if (n?.type === 'Identifier') made.add(n.name as string);
    else if (n?.type === 'AssignmentPattern') makes(n.left as Node);
    else if (n?.type === 'RestElement') makes(n.argument as Node);
    else if (n?.type === 'ObjectProperty') makes(n.value as Node);
    else if (n) for (const x of inside(n)) makes(x);
  };
  const walk = (n: Node): void => {
    // A type is no value; what a cast is of is one.
    if (n.type.startsWith('TS')) {
      if (isNode(n.expression)) walk(n.expression);
      return;
    }
    if (n.type === 'Identifier') {
      used.add(n.name as string);
      return;
    }
    if (n.type === 'ImportDeclaration') {
      for (const s of n.specifiers as Node[]) makes(s.local as Node);
      return;
    }
    for (const p of (n.params as Node[] | undefined) ?? []) makes(p);
    if (/^(VariableDeclarator|Function|Class)/.test(n.type)) makes(n.id as Node | null);
    if (n.type === 'CatchClause') makes(n.param as Node | null);
    // The name of a member, of a property and of a method is no name of a value.
    const named = n.computed ? undefined : (n.property ?? n.key);
    for (const x of inside(n)) if (x !== named) walk(x);
  };
  const { body, call } = parsed(text, shown);
  for (const st of body) walk(st);
  // What stands beside the definition is not asked for: only what it makes counts.
  used.clear();
  if (call) walk(call);
  return [...used].filter((name) => !made.has(name) && libraryNames().has(name));
}

/**
 * Write a definition into its file: a new file is the import and the call; in one that is there, only
 * what changed is put in place. What its code names of playblocks' own (`cache`, `call`) is imported.
 * Switched off, the parts it had are parked beside it, and switched on again with them they are parked no
 * more. `parked`: the loose parts kept beside it, a map each, in place of the ones there; left out, those
 * stay. `code`: the code among its parts that is from another file, which brings what it needs from there.
 */
export function writeDefinitionFile(
  file: string,
  d: {
    kind: string;
    name: string;
    parts: Record<string, unknown> | 'off';
    parked?: Record<string, unknown>[];
    code?: CodeFrom[];
  },
  shown = file,
): void {
  const before = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  let next: string;
  let { parked } = d;
  if (before === undefined) {
    const call = `define(${sourceOf(d.kind)}, ${sourceOf(d.name)}, ${sourceOf(d.parts)})`;
    next = `import { define } from 'playblocks';\n\nexport default ${call};\n`;
  } else {
    const text = renamed(before, shown, d.name);
    const was = definitionIn(text, shown);
    const at = was && ((parsed(text, shown).call?.arguments ?? []) as Node[])[2];
    if (!was || !at) throw new PbError('E_CONFIG', `${shown} holds no definition`);
    if (d.parts !== 'off' && !was.off) next = mapEdited(text, shown, d.parts);
    else {
      const [start, end] = [at.start as number, at.end as number];
      next = `${text.slice(0, start)}${linedAs(text, indented(sourceOf(d.parts), text, start))}${text.slice(end)}`;
      if (d.parts !== 'off') parked ??= was.parked.filter((p) => !sameValue(p, d.parts));
      else if (Object.keys(was.parts).length) {
        const { start: from, end: to } = untyped(at);
        const loose = `parked(${text.slice(from as number, to as number)});`;
        next = importing(`${next.trimEnd()}${linedAs(text, '\n\n')}${loose}${linedAs(text, '\n')}`, 'parked');
      }
    }
  }
  if (d.code?.length) next = withNeeded(next, file, shown, d.code);
  if (next !== before && holdsCode(d.parts)) next = namesMissing(next, shown).reduce(importing, next);
  if (parked) next = parkedAnew(next, shown, parked);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, next);
  definitions.delete(file);
}

/** A definition's file with its name written anew, where it is given another (the words of a custom step, with other slots). */
function renamed(text: string, shown: string, name: string): string {
  const at = ((parsed(text, shown).call?.arguments ?? []) as Node[])[1];
  return !at || definitionIn(text, shown)?.name === name
    ? text
    : `${text.slice(0, at.start as number)}${sourceOf(name)}${text.slice(at.end as number)}`;
}

/** A definition's file with these loose parts beside it: one that says the same keeps its text. */
function parkedAnew(text: string, shown: string, now: Record<string, unknown>[]): string {
  const { body } = parsed(text, shown);
  const there = body.flatMap((st) => {
    const map = parkedMap(st, body);
    return map ? [{ st, says: plainValue(map, codeOf(text)) }] : [];
  });
  const left = [...now];
  let out = text;
  const gone = there.filter(({ says }) => {
    const at = left.findIndex((p) => sameValue(p, says));
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  for (const { st } of gone.reverse()) {
    const [from, to] = lineOf(out, st.start as number, st.end as number);
    out = out.slice(0, from).replace(/(\r?\n)\r?\n$/, '$1') + out.slice(to);
  }
  if (!left.length) return out;
  const more = left.map((p) => `\nparked(${sourceOf(p)});\n`).join('');
  return importing(`${out.trimEnd()}${linedAs(out, `\n${more}`)}`, 'parked');
}

/** The text a file is named by from where the code that names it stands: an import, or `new URL('…', import.meta.url)`. */
function fileNamed(n: Node): Node | undefined {
  const text = (x: unknown, here: RegExp) =>
    isNode(x) && x.type === 'StringLiteral' && here.test(String(x.value)) ? x : undefined;
  if (n.type === 'ImportDeclaration' || n.type === 'ImportExpression') return text(n.source, /^\.\.?\//);
  const [first, base] = (n.arguments ?? []) as Node[];
  if (n.type === 'CallExpression' && (n.callee as Node).type === 'Import') return text(first, /^\.\.?\//);
  const ofFile =
    base?.type === 'MemberExpression' &&
    (base.object as Node).type === 'MetaProperty' &&
    (base.property as Node).name === 'url';
  return n.type === 'NewExpression' && (n.callee as Node).name === 'URL' && ofFile
    ? text(first, /^(?!\/|[\w+.-]+:)/)
    : undefined;
}

/** The files a definition's file names from where it stands that are not there, each with its line: code that was copied says them as it is written. */
export function filesLost(file: string): { name: string; line: number }[] {
  const text = readFileSync(file, 'utf8');
  if (!/\bimport\b[^;]*['"`]\.|\bimport\.meta\b/.test(text)) return [];
  const out: { name: string; line: number }[] = [];
  const walk = (n: Node): void => {
    const named = fileNamed(n);
    if (named) {
      const at = join(dirname(file), String(named.value));
      const bare = at.replace(/\.[cm]?jsx?$/, '');
      const maybe = [
        at,
        ...['.ts', '.tsx', '.mts', '.js', '.mjs', '.json'].flatMap((x) => [at + x, bare + x]),
      ];
      if (![...maybe, join(at, 'index.ts'), join(at, 'index.js')].some((f) => existsSync(f)))
        out.push({ name: String(named.value), line: lineAt(text, named.start as number) });
    }
    for (const x of inside(n)) walk(x);
  };
  for (const st of parsed(text, file).body) walk(st);
  return out;
}

// ---------- what the code of a definition needs beside it ----------

/** A piece of code of a definition, and the file that writes it: its path, and as a message names it. */
export interface CodeFrom {
  code: CodeText;
  path: string;
  file: string;
}

/** The names a statement gives where it stands: what it declares, and those of a pattern. */
function namesGiven(n: Node | null | undefined): string[] {
  switch (n?.type) {
    case undefined:
      return [];
    case 'Identifier':
      return [n!.name as string];
    case 'VariableDeclaration':
      return (n!.declarations as Node[]).flatMap((d) => namesGiven(d.id as Node));
    case 'ObjectPattern':
      return (n!.properties as Node[]).flatMap((p) => namesGiven((p.value ?? p.argument) as Node));
    case 'ArrayPattern':
      return (n!.elements as (Node | null)[]).flatMap(namesGiven);
    case 'AssignmentPattern':
      return namesGiven(n!.left as Node);
    case 'RestElement':
      return namesGiven(n!.argument as Node);
    case 'ExportNamedDeclaration':
      return namesGiven(n!.declaration as Node | null);
  }
  return /Declaration$/.test(n!.type) ? namesGiven(n!.id as Node | null) : [];
}

/** The names a piece of a file says, but for those of a part of something (`a.name`, `{ name: 1 }`). */
function namesSaid(n: Node, out = new Set<string>()): Set<string> {
  if (n.type === 'Identifier') out.add(n.name as string);
  const named = n.computed ? undefined : (n.property ?? n.key);
  for (const x of inside(n)) if (x !== named) namesSaid(x, out);
  return out;
}

/** What stands in a file that code of it needs. */
interface Needed {
  /** Its imports: the module, the names taken of it, and the import with those alone. */
  imports: { from: string; names: Imported[]; line: number; saying: (names: Imported[]) => string }[];
  /** The statements beside the definition, in their order: each by itself, and with the comments over it. */
  beside: { says: string; text: string; names: string[]; line: number }[];
}
interface Imported {
  local: string;
  /** What it is in the module; none for the whole of it. */
  imported?: string;
  text: string;
}

/**
 * What some code of a file needs there: the imports it names something of, and what is declared beside
 * the definition, with what that needs in its turn and the statements that work on either
 * (`rates.set('US', 5)`, `registry.extend(plugin)`). An import for its own sake is taken too: the code
 * may rest on what it does.
 */
function neededBy(code: CodeText[], text: string, shown: string): Needed {
  const { body } = parsed(text, shown);
  const said = new Set<string>();
  for (const { code: c, method } of code) namesSaid(expressionOf(method ? `({ ${c} })` : c), said);
  const beside = body.filter(
    (st) => !/^(Import|ExportDefault)Declaration$/.test(st.type) && !parkedMap(st, body),
  );
  const taken = new Set<Node>();
  const imported = importsIn(body).map((i) => i.local);
  const needed = (st: Node): boolean => {
    if (taken.has(st)) return false;
    const gives = namesGiven(st);
    if (gives.length) return gives.some((n) => said.has(n));
    const says = namesSaid(st);
    return [...[...taken].flatMap(namesGiven), ...imported.filter((n) => said.has(n))].some((n) =>
      says.has(n),
    );
  };
  for (let next = beside.find(needed); next; next = beside.find(needed)) {
    taken.add(next);
    namesSaid(next, said);
  }
  const lineOfNode = (n: Node) => lineAt(text, n.start as number);
  const src = (n: Node) => text.slice(n.start as number, n.end as number);
  const commented = (st: Node) => {
    const before = body[body.indexOf(st) - 1];
    const past = before ? text.slice(0, before.end as number).split('\n').length : 0;
    const over = (st.leadingComments as Node[] | undefined)?.find((c) => lineOfNode(c) > past);
    return text.slice((over ?? st).start as number, st.end as number);
  };
  return {
    imports: body.flatMap((st) => {
      if (st.type !== 'ImportDeclaration') return [];
      const all = st.specifiers as Node[];
      const module = st.source as Node;
      const names = importsIn([st])
        .map(({ local, imported }, i) => ({ local, imported, text: src(all[i]) }))
        .filter((n) => said.has(n.local));
      if (all.length && !names.length) return [];
      const isNamed = (n: Imported) => all.some((s) => s.type === 'ImportSpecifier' && src(s) === n.text);
      return {
        from: String(module.value),
        names,
        line: lineOfNode(st),
        saying: (some: Imported[]) => {
          const named = some.filter(isNamed).map((n) => n.text);
          const list = [
            ...some.filter((n) => !isNamed(n)).map((n) => n.text),
            ...(named.length ? [`{ ${named.join(', ')} }`] : []),
          ];
          const type = st.importKind === 'type' ? 'type ' : '';
          return `import ${type}${list.length ? `${list.join(', ')} from ` : ''}${text.slice(module.start as number, st.end as number)}`;
        },
      };
    }),
    beside: beside
      .filter((st) => taken.has(st))
      .map((st) => ({
        says: src(st),
        text: commented(st),
        names: namesGiven(st),
        line: lineOfNode(st),
      })),
  };
}

/**
 * A definition's file with what the code written into it needs from the files it is from: their
 * imports, named from the new place, and what stands beside the definition there. What the file has
 * already is not taken twice; a name it uses for something else refuses the copy.
 */
function withNeeded(text: string, file: string, shown: string, all: CodeFrom[]): string {
  const sources = new Map<string, CodeFrom[]>();
  for (const c of all) if (c.path !== file) sources.set(c.path, [...(sources.get(c.path) ?? []), c]);
  let out = text;
  for (const [path, some] of sources) {
    const { imports, beside } = neededBy(
      some.map((c) => c.code),
      readFileSync(path, 'utf8'),
      some[0].file,
    );
    const plain = (s: string) => s.replace(/\s+/g, ' ');
    const moduleOf = (from: string, at: string) => (from.startsWith('.') ? join(dirname(at), from) : from);
    const free = (names: string[], line: number) => {
      const other = (now: string) =>
        parsed(now, shown).body.find((st) =>
          [...namesGiven(st), ...importsIn([st]).map((i) => i.local)].some((n) => names.includes(n)),
        );
      const own = other(text);
      if (!own && !other(out)) return;
      const at = own ? ` (line ${lineAt(text, own.start as number)})` : '';
      throw new PbError(
        'E_INPUT',
        `${shown} says something else by "${names.join('", "')}"${at} than ${some[0].file} (line ${line}), which the code copied from there needs`,
        {
          possibleCause:
            'this may be because the file holds what an earlier definition needed: once that one is taken back (defs.change --action inherit), the copy brings its own',
        },
      );
    };
    const put = (line: string, isImport: boolean) => {
      const { body } = parsed(out, shown);
      const main = body.findIndex((st) => st.type === 'ExportDefaultDeclaration');
      const after = isImport
        ? body.findLast((st) => st.type === 'ImportDeclaration')
        : body[(main < 0 ? body.length : main) - 1];
      const end = (after?.end as number | undefined) ?? 0;
      const apart = !isImport && after?.type === 'ImportDeclaration' ? '\n\n' : '\n';
      out = after
        ? `${out.slice(0, end)}${linedAs(out, apart + line)}${out.slice(end)}`
        : `${linedAs(out, `${line}\n${isImport ? '' : '\n'}`)}${out}`;
    };
    for (const { from, names, line, saying } of imports) {
      const { body } = parsed(out, shown);
      const module = moduleOf(from, path);
      const there = importsIn(body).filter((i) => moduleOf(i.from, file) === module);
      const left = names.filter((n) => !there.some((i) => i.local === n.local && i.imported === n.imported));
      const known = body.some(
        (st) =>
          st.type === 'ImportDeclaration' && moduleOf(String((st.source as Node).value), file) === module,
      );
      if (names.length ? !left.length : known) continue;
      free(
        left.map((n) => n.local),
        line,
      );
      if (from === 'playblocks' && left.length && left.every((n) => n.text === n.imported)) {
        for (const n of left) out = importing(out, n.local);
        continue;
      }
      const next = from.startsWith('.') ? toPosix(relative(dirname(file), module)) : from;
      const named = !from.startsWith('.') || next.startsWith('.') ? next : `./${next}`;
      const said = saying(left);
      const at = said.lastIndexOf(from);
      put(said.slice(0, at) + named + said.slice(at + from.length), true);
    }
    for (const { says, text: said, names, line } of beside) {
      const { body } = parsed(out, shown);
      if (body.some((st) => plain(out.slice(st.start as number, st.end as number)) === plain(says))) continue;
      free(names, line);
      put(said, false);
    }
  }
  return out;
}
