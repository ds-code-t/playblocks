// Reading the project's own code for the Workbench: source text only, through the Babel parser, never
// running it. It finds the project's functions (defineFunction), flows and plain functions, with
// their parameters and help, so the Workbench can show them as blocks with argument pills and open
// their real TypeScript. The builder writes a new function as ordinary defineFunction code into
// blocks/.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse as parseBabel } from '@babel/parser';
import { plainValue } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import type { FlowDeclared } from '../steps/index.ts';
import { toPosix } from '../paths/index.ts';

const SKIP = new Set(['node_modules', 'dist', 'results', 'test-results', 'playwright-report', 'coverage']);

type N = { type: string; start: number; end: number; loc?: { start: { line: number } } } & Record<
  string,
  unknown
>;

interface Definition {
  kind: 'function' | 'flow' | 'code';
  /** The function's or the flow's name. */
  name: string;
  help?: string;
  /** Each with its kind, as a slot writes one, where it says one. */
  params: { name: string; kind?: string; help?: string }[];
  /** A flow takes one map of named values: its params are the inputs it declares. */
  map?: boolean;
  /** The kind of value it gives back. */
  gives?: string;
  /** A title for the block: its label, else the comment above it, else its name. */
  title: string;
  file: string;
  line: number;
  start: number;
  end: number;
}

function parse(src: string): N | undefined {
  try {
    return parseBabel(src, {
      sourceType: 'module',
      plugins: ['typescript'],
      allowAwaitOutsideFunction: true,
      allowReturnOutsideFunction: true,
      allowImportExportEverywhere: true,
      errorRecovery: true,
      attachComment: true,
    } as never) as unknown as N;
  } catch {
    return undefined;
  }
}

/** A literal AST node as a plain value; undefined for what is none. */
const literal = (n: N | undefined): unknown => n && plainValue(n as never, () => undefined);

function paramsOf(fn: N | undefined): { name: string }[] {
  if (!fn || !Array.isArray(fn.params)) return [];
  return (fn.params as N[]).map((p) => {
    const x =
      p.type === 'AssignmentPattern' ? (p.left as N) : p.type === 'RestElement' ? (p.argument as N) : p;
    return {
      name: x.type === 'Identifier' ? (x.name as string) : x.type === 'ObjectPattern' ? '{ … }' : '…',
    };
  });
}

/** Every `flow(…)` call in a tree, with what it declares. */
function flowCalls(ast: N): { title: string; declares: Partial<FlowDeclared> }[] {
  const out: { title: string; declares: Partial<FlowDeclared> }[] = [];
  const visit = (n: unknown): void => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (const x of n) visit(x);
      return;
    }
    const node = n as N;
    if (node.type === 'CallExpression' && (node.callee as N).name === 'flow') {
      const title = literal((node.arguments as N[])[0]);
      if (typeof title === 'string') out.push({ title, declares: declared(node.arguments as N[]) });
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && !/Comments$/.test(k)) visit(v);
  };
  visit(ast.program);
  return out;
}

/** What a flow declares, from the arguments of its call: its inputs and its sets, each where it is written out. */
function declared(args: N[]): Partial<FlowDeclared> {
  const opts = args.slice(1).find((x) => x.type === 'ObjectExpression');
  if (!opts && args.slice(1).some((x) => !/Function/.test(x.type))) return {};
  const part = (name: string): Record<string, never> | undefined => {
    const props = (opts?.properties ?? []) as N[];
    if (props.some((p) => p.type !== 'ObjectProperty' && p.type !== 'ObjectMethod')) return undefined;
    const p = props.find((x) => ((x.key as N).name ?? (x.key as N).value) === name);
    // What only running the file tells stands as null: it is there, and no more is known of it.
    const v = p ? plainValue((p.value ?? p) as never, () => null) : {};
    return v && typeof v === 'object' ? (v as Record<string, never>) : undefined;
  };
  const [inputs, sets] = [part('inputs'), part('sets')];
  return { ...(inputs ? { inputs } : {}), ...(sets ? { sets } : {}) };
}

/**
 * The flows of a project's files, each by the name a line runs it by, as its file declares it; none for a
 * name that two files give, nor for one whose inputs or sets are worked out when the file runs.
 */
export function flowsDeclared(cwd: string): Map<string, FlowDeclared> {
  const found = new Map<string, Partial<FlowDeclared>[]>();
  for (const f of sourceFiles(cwd)) {
    const src = readFileSync(f, 'utf8');
    const ast = src.includes('flow(') ? parse(src) : undefined;
    for (const { title, declares } of ast ? flowCalls(ast) : [])
      found.set(title, [...(found.get(title) ?? []), declares]);
  }
  return new Map(
    [...found].flatMap(([title, [{ inputs, sets }, ...more]]) =>
      more.length || !inputs || !sets ? [] : [[title, { inputs, sets }]],
    ),
  );
}

function commentAbove(n: N): string | undefined {
  const c = (n.leadingComments as { value: string }[] | undefined)?.at(-1);
  if (!c) return undefined;
  return c.value
    .split('\n')
    .map((l) => l.replace(/^\s*\*?\s?/, '').trim())
    .filter((l) => l && !l.startsWith('@'))[0];
}

/** Every definition in one file. */
export function definitionsIn(src: string, file: string): Definition[] {
  const ast = parse(src);
  if (!ast) return [];
  const out: Definition[] = [];
  const at = (n: N) => ({ file, line: n.loc?.start.line ?? 1, start: n.start, end: n.end });
  const visit = (n: unknown, outer?: N) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (const x of n) visit(x, outer);
      return;
    }
    const node = n as N;
    if (typeof node.type !== 'string') return;
    const stmt = /Statement$|Declaration$/.test(node.type) ? node : outer;
    if (node.type === 'CallExpression') {
      const callee = node.callee as N;
      const fname = callee.type === 'Identifier' ? (callee.name as string) : undefined;
      const args = node.arguments as N[];
      if (fname === 'defineFunction' && args[0]) {
        const name = literal(args[0]);
        const def = (args.length > 2 ? literal(args[1]) : {}) as {
          help?: string;
          params?: { name: string; kind?: string; help?: string }[];
          gives?: string;
        };
        if (typeof name === 'string')
          out.push({
            kind: 'function',
            name,
            help: def?.help,
            params: def?.params ?? paramsOf(args.at(-1)),
            gives: def?.gives,
            title: def?.help ?? name,
            ...at(stmt ?? node),
          });
      } else if (fname === 'flow' && outer?.type === 'VariableDeclaration') {
        const decl = (outer.declarations as N[])[0];
        const id = decl?.id as N;
        const title = literal(args[0]);
        if (id?.type === 'Identifier')
          out.push({
            kind: 'flow',
            name: id.name as string,
            params: Object.entries(declared(args).inputs ?? {}).map(([name, { kind, help }]) => ({
              name,
              kind,
              ...(help ? { help } : {}),
            })),
            map: true,
            title: typeof title === 'string' ? title : (id.name as string),
            ...at(outer),
          });
      }
    }
    if (node.type === 'FunctionDeclaration' && node.id) {
      const name = (node.id as N).name as string;
      out.push({
        kind: 'code',
        name,
        params: paramsOf(node),
        title: commentAbove(outer ?? node) ?? commentAbove(node) ?? name,
        ...at(outer?.type === 'ExportNamedDeclaration' ? outer : node),
      });
    }
    if (node.type === 'VariableDeclarator' && node.id && (node.id as N).type === 'Identifier') {
      const init = node.init as N | undefined;
      if (init && (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression')) {
        const name = (node.id as N).name as string;
        out.push({
          kind: 'code',
          name,
          params: paramsOf(init),
          title: (outer && commentAbove(outer)) ?? name,
          ...at(outer ?? node),
        });
      }
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'loc' || k === 'leadingComments' || k === 'trailingComments' || k === 'innerComments')
        continue;
      if (v && typeof v === 'object') visit(v, stmt);
    }
  };
  visit((ast.program as N).body);
  return out;
}

function sourceFiles(cwd: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 6) return;
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (SKIP.has(name) || name.startsWith('.')) continue;
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full, depth + 1);
      else if (/\.(ts|mts|js|mjs)$/.test(name) && !/\.d\.ts$/.test(name) && st.size < 512_000) out.push(full);
    }
  };
  walk(cwd, 0);
  return out;
}

/** Every function and flow the project defines (read, never run). */
export function projectDefinitions(cwd: string): Definition[] {
  const out: Definition[] = [];
  for (const f of sourceFiles(cwd)) {
    const src = readFileSync(f, 'utf8');
    if (!/defineFunction|flow\(|function|=>/.test(src)) continue;
    for (const d of definitionsIn(src, toPosix(relative(cwd, f)))) out.push(d);
  }
  return out;
}

/** The text of one definition, by name, with the whole file for saving back. */
export function definitionSource(cwd: string, name: string): Definition & { text: string } {
  const defs = projectDefinitions(cwd).filter((d) => d.name === name);
  const d = defs.find((x) => x.kind !== 'code') ?? defs[0];
  if (!d) throw new PbError('E_NOT_FOUND', `no definition of ${name} in the project`);
  const src = readFileSync(join(cwd, d.file), 'utf8');
  return { ...d, text: src.slice(d.start, d.end) };
}

/** The builder's output: an ordinary defineFunction, written into blocks/. */
export interface BuiltDefinition {
  /** The function's name. */
  name: string;
  help?: string;
  /** Each with its kind, as a slot writes one (`number`, `Row`, `red/blue`). */
  params: { name: string; kind: string; help?: string }[];
  /** The function's body: its code. */
  body: string;
  /** The kind of value it gives back, written the same way. */
  gives?: string;
}

const js = (v: unknown) => JSON.stringify(v).replace(/'/g, "\\'").replace(/^"|"$/g, "'").replace(/\\"/g, '"');

/** The TypeScript the builder writes (exported for tests). */
export function writeDefinition(d: BuiltDefinition): string {
  const params = d.params.filter((p) => /^[A-Za-z_]\w*$/.test(p.name));
  const ind = (s: string, n: number) =>
    s
      .split('\n')
      .map((l) => (l.trim() ? ' '.repeat(n) + l.trimEnd() : ''))
      .join('\n');
  const help = d.help ? `\n  help: ${js(d.help)},` : '';
  const field = (p: BuiltDefinition['params'][number]) =>
    `kind: ${js(p.kind)}${p.help ? `, help: ${js(p.help)}` : ''} }`;
  const ps = params.length
    ? `\n  params: [\n${params.map((p) => `    { name: '${p.name}', ${field(p)},`).join('\n')}\n  ],`
    : '';
  const gives = d.gives ? `\n  gives: ${js(d.gives)},` : '';
  return `import { defineFunction } from 'playblocks';

defineFunction(
  ${js(d.name)},
  {${help}${ps}${gives}
  },
  (${params.map((p) => p.name).join(', ')}) => {
${ind(d.body.trim(), 4)}
  },
);
`;
}

/** Write a built definition into the blocks folder; an existing file is never overwritten silently. */
export function saveDefinition(
  cwd: string,
  dir: string,
  d: BuiltDefinition,
  overwrite = false,
): { file: string; text: string } {
  const base = d.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  if (!base) throw new PbError('E_INPUT', 'a function needs a name');
  if (!/^[A-Za-z_]\w*$/.test(d.name))
    throw new PbError('E_INPUT', `"${d.name}" is not a function name (letters, digits and _)`);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${base}.ts`);
  if (existsSync(file) && !overwrite)
    throw new PbError('E_STATE', `${toPosix(relative(cwd, file))} already exists`, {
      possibleCause: 'a file of that name may already be there from before (save with overwrite replaces it)',
    });
  const text = writeDefinition(d);
  writeFileSync(file, text);
  return { file: toPosix(relative(cwd, file)), text };
}
