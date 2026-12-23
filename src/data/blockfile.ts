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
    let d = st.declaration as Node;
    while (d.type === 'TSAsExpression' || d.type === 'TSSatisfiesExpression') d = d.expression as Node;
    if (d.type === 'CallExpression' && (d.callee as Node).type === 'Identifier') return { body, call: d };
  }
  return { body };
}
const calls = (call: Node | undefined, fn: string): call is Node => (call?.callee as Node)?.name === fn;

/** The `<fn>(...)` call that the file exports by default. */
export function blockCall(text: string, file: string, fn: string): { args: Node[] } {
  const { call } = parsed(text, file);
  if (calls(call, fn)) return { args: call.arguments as Node[] };
  throw new PbError('E_CONFIG', `${file} does not export a ${fn} block`, {
    possibleCause: `the file may have no export default ${fn}({ ... }) (import { ${fn} } from 'playblocks')`,
  });
}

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
    : `${indent}${IDENT.test(k) ? k : `'${k.replace(/'/g, "\\'")}'`}: ${sourceOf(v, indent)},`;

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
  if (typeof v === 'string')
    return `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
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
const DEFINES = /\bdefine\s*\(/;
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

/** Code given as text, for a part that takes code: refused where it is no expression of its own. */
export function codeGiven(text: string): CodeText {
  try {
    parseExpression(text, { sourceType: 'module', plugins: ['typescript'] });
  } catch (e) {
    throw new PbError('E_INPUT', `this is no piece of code: ${text} (${(e as Error).message})`, {
      possibleCause:
        'this may be because it is more than one expression, such as (have, want) => have.startsWith(want)',
    });
  }
  return codeText(text.trim());
}

/**
 * The line of a definition that a file makes and does not export: `define(…)` standing alone or kept
 * under a name, where nothing is exported by default. No reader finds it.
 */
export function unexportedDefinition(file: string): number | undefined {
  const text = readFileSync(file, 'utf8');
  if (!DEFINES.test(text) || !/['"]playblocks['"]/.test(text)) return undefined;
  const { body, call } = parsed(text, file);
  if (calls(call, 'define')) return undefined;
  const made = body.find((st) => {
    const d = st.type === 'ExportNamedDeclaration' ? (st.declaration as Node | null) : st;
    const given =
      d?.type === 'VariableDeclaration'
        ? (d.declarations as Node[]).map((x) => x.init as Node | null)
        : [d?.type === 'ExpressionStatement' ? (d.expression as Node) : null];
    return given.some((x) => x?.type === 'CallExpression' && calls(x, 'define'));
  });
  return made && lineAt(text, made.start as number);
}

function definitionIn(text: string, shown: string): DefinitionText | undefined {
  if (!DEFINES.test(text)) return undefined;
  const { body, call } = parsed(text, shown);
  if (!calls(call, 'define')) return undefined;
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
    if (n.type !== 'ObjectExpression' || isCode(v)) wrong('the parts of a definition are a plain map');
    return v as Record<string, unknown>;
  };
  const parked: Record<string, unknown>[] = [];
  const outside: DefinitionText['outside'] = [];
  for (const st of body) {
    if (st.type === 'ImportDeclaration' || st.type === 'ExportDefaultDeclaration') continue;
    const x = st.type === 'ExpressionStatement' ? (st.expression as Node) : undefined;
    const loose = x?.type === 'CallExpression' && calls(x, 'parked') ? (x.arguments as Node[])[0] : undefined;
    if (loose?.type === 'ObjectExpression') parked.push(map(loose));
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

const sameValue = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Where the line a place stands on begins and ends, its line break with it. */
const lineOf = (text: string, start: number, end: number): [number, number] => {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const to = text.indexOf('\n', end);
  return [from, to < 0 ? text.length : to + 1];
};

/**
 * A map's source with other entries: each that says the same keeps its text and the comments around
 * it; one that says something else has its value put in place; one no longer given goes with its
 * line, and a new one comes last.
 */
function mapEdited(text: string, shown: string, now: Record<string, unknown>): string {
  const mapOf = (t: string) => (parsed(t, shown).call!.arguments as Node[])[2];
  const at = mapOf(text);
  const was = plainValue(at, codeOf(text)) as object;
  const cuts: [number, number, string][] = [];
  for (const p of at.properties as Node[]) {
    const k = keyOf(p);
    const [start, end] = [p.start as number, p.end as number];
    const [from] = lineOf(text, start, start);
    if (now[k] === undefined) {
      const past = end + (/^\s*,/.exec(text.slice(end))?.[0].length ?? 0);
      const [, to] = lineOf(text, start, past);
      const alone = !text.slice(from, start).trim() && !text.slice(past, to).trim();
      cuts.push(alone ? [from, to, ''] : [start, past, '']);
    } else if (!sameValue((was as Record<string, unknown>)[k], now[k])) {
      const pad = /^[ \t]*/.exec(text.slice(from))?.[0] ?? '';
      cuts.push([start, end, propertyOf(k, now[k], pad).slice(pad.length, -1)]);
    }
  }
  let out = text;
  for (const [from, to, s] of cuts.sort((x, y) => y[0] - x[0])) out = out.slice(0, from) + s + out.slice(to);
  const fresh = Object.entries(now).filter(([k, v]) => v !== undefined && !(k in was));
  if (!fresh.length) return out;
  const next = mapOf(out);
  const close = (next.end as number) - 1;
  const last = (next.properties as Node[]).at(-1);
  const begin = (last?.end as number) ?? (next.start as number) + 1;
  const pad = /^[ \t]*/.exec(out.slice(lineOf(out, close, close)[0]))?.[0] ?? '';
  const between = out.slice(begin, close).trimEnd();
  const comma = last && !/^\s*,/.test(between) ? ',' : '';
  const lines = fresh.map(([k, v]) => propertyOf(k, v, `${pad}  `)).join('\n');
  return `${out.slice(0, begin)}${comma}${between}\n${lines}\n${pad}${out.slice(close)}`;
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
  return imp ? text.replace(imp[0], line) : `${line}\n${text}`;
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
 * Switched off, the parts it had are parked beside it. `parked`: the loose parts kept beside it, a map
 * each, in place of the ones there; left out, those stay.
 */
export function writeDefinitionFile(
  file: string,
  d: {
    kind: string;
    name: string;
    parts: Record<string, unknown> | 'off';
    imports?: string;
    parked?: Record<string, unknown>[];
  },
  shown = file,
): void {
  const head = `define(${sourceOf(d.kind)}, ${sourceOf(d.name)}, `;
  const before = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  if (before === undefined) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      `${d.imports ?? "import { define } from 'playblocks';\n"}\nexport default ${head}${sourceOf(d.parts)});\n`,
    );
  } else {
    const text = before;
    const was = definitionIn(text, shown);
    const at = was && ((parsed(text, shown).call?.arguments ?? []) as Node[])[2];
    if (!was || !at) throw new PbError('E_CONFIG', `${shown} holds no definition`);
    const [start, end] = [at.start as number, at.end as number];
    let next: string;
    if (d.parts !== 'off' && !was.off) next = mapEdited(text, shown, d.parts);
    else {
      next = text.slice(0, start) + indented(sourceOf(d.parts), text, start) + text.slice(end);
      if (d.parts === 'off' && Object.keys(was.parts).length)
        next = importing(`${next.trimEnd()}\n\nparked(${text.slice(start, end)});\n`, 'parked');
    }
    writeFileSync(file, next);
  }
  const now = readFileSync(file, 'utf8');
  const missing = now !== before && holdsCode(d.parts) ? namesMissing(now, shown) : [];
  if (missing.length) writeFileSync(file, missing.reduce(importing, now));
  if (d.parked) writeFileSync(file, parkedAnew(readFileSync(file, 'utf8'), shown, d.parked));
  definitions.delete(file);
}

/** A definition's file with these loose parts beside it: one that says the same keeps its text. */
function parkedAnew(text: string, shown: string, now: Record<string, unknown>[]): string {
  const there = parsed(text, shown).body.flatMap((st) => {
    const x = st.type === 'ExpressionStatement' ? (st.expression as Node) : undefined;
    const [map] = x && calls(x, 'parked') ? (x.arguments as Node[]) : [];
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
    out = out.slice(0, from).replace(/\n\n$/, '\n') + out.slice(to);
  }
  if (!left.length) return out;
  return importing(`${out.trimEnd()}\n${left.map((p) => `\nparked(${sourceOf(p)});\n`).join('')}`, 'parked');
}

/**
 * The import lines of a definition's file as another file has them: what a copy that holds code needs
 * with it. A file named beside it is named from the new place.
 */
export function importsOf(file: string, to: string): string {
  const text = readFileSync(file, 'utf8');
  const lines = parsed(text, file)
    .body.filter((st) => st.type === 'ImportDeclaration')
    .map((st) => {
      const from = st.source as Node;
      const said = String(from.value);
      const whole = text.slice(st.start as number, st.end as number);
      if (!said.startsWith('.')) return whole;
      const next = toPosix(relative(dirname(to), join(dirname(file), said)));
      return whole.replace(
        text.slice(from.start as number, from.end as number),
        sourceOf(next.startsWith('.') ? next : `./${next}`),
      );
    });
  return `${lines.join('\n')}\n`;
}
