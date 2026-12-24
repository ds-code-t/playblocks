// Reading the project's own code for the Workbench: source text only, through the Babel parser, never
// running it. It finds the project's flows and plain functions, with their parameters and help, and
// lists with them the template functions its profiles define, so the Workbench can show them as blocks
// with argument pills and open their real TypeScript.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parse as parseBabel } from '@babel/parser';
import { catalogEntry, type Inputs, plainValue, treeValue } from '../data/index.ts';
import { editDistance, PbError } from '../registry/index.ts';
import { chainTo, type FlowDeclared, innermost, isPathRef, layersOf, profileChain } from '../steps/index.ts';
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

/** A flow as its file writes it: what it declares, each part where it is written out. */
interface FlowWritten extends Partial<FlowDeclared> {
  title: string;
  line: number;
}

/** Every `flow(…)` call of a file, with what it declares. */
export function flowsWritten(src: string): FlowWritten[] {
  const ast = src.includes('flow(') ? parse(src) : undefined;
  if (!ast) return [];
  const out: FlowWritten[] = [];
  const visit = (n: unknown): void => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (const x of n) visit(x);
      return;
    }
    const node = n as N;
    if (node.type === 'CallExpression' && (node.callee as N).name === 'flow') {
      const title = literal((node.arguments as N[])[0]);
      const line = node.loc?.start.line ?? 1;
      if (typeof title === 'string') out.push({ title, line, ...declared(node.arguments as N[]) });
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
  const part = <T>(name: string): Record<string, T> | undefined => {
    const props = (opts?.properties ?? []) as N[];
    if (props.some((p) => p.type !== 'ObjectProperty' && p.type !== 'ObjectMethod')) return undefined;
    const p = props.find((x) => ((x.key as N).name ?? (x.key as N).value) === name);
    // What only running the file tells stands as null: it is there, and no more is known of it.
    const v = p ? plainValue((p.value ?? p) as never, () => null) : {};
    // One input, or one set, that only the run tells leaves all of them to it.
    return v && typeof v === 'object' && !Object.values(v).includes(null)
      ? (v as Record<string, T>)
      : undefined;
  };
  const [inputs, sets] = [
    part<FlowDeclared['inputs'][string]>('inputs'),
    part<FlowDeclared['sets'][string]>('sets'),
  ];
  const known = inputs && Object.values(inputs).every((x) => (x.kind as unknown) !== null);
  return { ...(known ? { inputs } : {}), ...(sets ? { sets } : {}) };
}

/** The flows of a project, as its files say them. */
export interface FlowsDeclared {
  /**
   * Each by the name a line runs it by and by its path (`flows/pay.ts > Pay`, or the file alone where it
   * defines one), as its file declares it; none for a name that two files give, nor for one whose inputs or
   * sets are worked out when the file runs.
   */
  declared: Map<string, FlowDeclared>;
  /** Whether a file gives a flow of a name, or by a path, or (not `flowAlone`) a step, a call or data. */
  gives(name: string, flowAlone?: boolean): boolean;
  /** The flow a name was probably meant as that no file gives to a flow, a step, a call or data. */
  meant(name: string): string | undefined;
}

/** Whether a name is that of a value or a service call the project keeps as data. */
function keptAsData(name: string, cwd: string): boolean {
  if (catalogEntry(name, 'data', cwd) || catalogEntry(name, 'call', cwd)) return true;
  const calls = treeValue('calls', cwd);
  return !!calls && typeof calls === 'object' && name in calls;
}

/** The names a file gives what a line may run beside a flow: a step, a line, a run in the background. */
const NAMES_GIVEN = /(?:\bname:\s*|\binBackground\(\s*|\bas\s+\\?)(["'`])((?:(?!\1)[^\\])+)/g;

/** What a file says of flows, and the names it gives what a line may run beside one. */
interface FileFlows {
  flows: FlowWritten[];
  others: string[];
}
/**
 * Read once for as long as the file stands as it is: the block of a line that runs a flow asks at each
 * change of the line.
 */
const filesRead = new Map<string, FileFlows & { stamp: string }>();
function flowsOf(file: string): FileFlows {
  const { mtimeMs, ctimeMs, size } = statSync(file);
  const stamp = `${mtimeMs} ${ctimeMs} ${size}`;
  const known = filesRead.get(file);
  if (known?.stamp === stamp) return known;
  const src = readFileSync(file, 'utf8');
  const read = {
    stamp,
    flows: flowsWritten(src),
    others: [...src.matchAll(NAMES_GIVEN)].map(([, , name]) => name),
  };
  filesRead.set(file, read);
  return read;
}

export function flowsDeclared(cwd: string): FlowsDeclared {
  const found = new Map<string, FlowWritten[]>();
  const titles = new Set<string>();
  const others = new Set<string>();
  for (const f of sourceFiles(cwd)) {
    const read = flowsOf(f);
    for (const name of read.others) others.add(name);
    const path = toPosix(relative(cwd, f));
    for (const flow of read.flows) {
      titles.add(flow.title);
      for (const ref of [flow.title, `${path} > ${flow.title}`, ...(read.flows.length === 1 ? [path] : [])])
        found.set(ref, [...(found.get(ref) ?? []), flow]);
    }
  }
  const declared = new Map(
    [...found].flatMap(([title, [{ inputs, sets }, ...more]]): [string, FlowDeclared][] =>
      more.length || !inputs || !sets ? [] : [[title, { inputs, sets }]],
    ),
  );
  const gives = (name: string, flowAlone = false): boolean => {
    if (found.has(name)) return true;
    if (isPathRef(name)) {
      const ref = toPosix(name);
      const file = ref.split(' > ')[0];
      // Of a file that writes its flows out, one it has not is none; what is in any other shows as it runs.
      const listed =
        !/\.(?:spec|test)\./.test(file) && [...found.keys()].some((k) => k.startsWith(`${file} > `));
      return found.has(ref) || (!listed && existsSync(resolve(cwd, file)));
    }
    const [head] = name.split('.');
    return !flowAlone && (titles.has(head) || others.has(head) || keptAsData(head, cwd));
  };
  return {
    declared,
    gives,
    meant(name) {
      const [head] = name.split('.');
      // A short name is near to many; a path says a file, which the run itself looks for.
      if (head.length < 4 || /[/\\>]/.test(name) || gives(name)) return undefined;
      const off = (t: string) => editDistance(t.toLowerCase(), head.toLowerCase(), 2);
      return [...titles].filter((t) => off(t) <= 2).sort((a, b) => off(a) - off(b))[0];
    },
  };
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
      if (fname === 'flow' && outer?.type === 'VariableDeclaration') {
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

/** A file of a script, by its ending. */
const SCRIPT = /\.(?:[cm]?[jt]s|[jt]sx)$/;
/** Every script of the project, wherever it is. */
export function sourceFiles(cwd: string): string[] {
  const out: string[] = [];
  const been = new Set<string>();
  const walk = (dir: string) => {
    let names: string[];
    try {
      // A link may lead back to a folder there has been.
      const at = realpathSync(dir);
      if (been.has(at)) return;
      been.add(at);
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (SKIP.has(name) || name.startsWith('.')) continue;
      const full = join(dir, name);
      const st = statSync(full, { throwIfNoEntry: false });
      if (st?.isDirectory()) walk(full);
      else if (st && SCRIPT.test(name) && !/\.d\.[cm]?ts$/.test(name) && st.size < 512_000) out.push(full);
    }
  };
  walk(cwd);
  return out;
}

/** The template functions of the profile in force (the one named, in place of it): each a definition of its own file. */
const templateFunctions = (cwd: string, profile?: string): Definition[] =>
  innermost(layersOf(cwd, profile === undefined ? profileChain() : chainTo(cwd, profile))).flatMap(
    ({ kind, key, parts, own }) => {
      if (kind !== 'template function' || !parts) return [];
      const { about, inputs = {}, gives } = parts as { about?: string; gives?: string; inputs?: Inputs };
      return [
        {
          kind: 'function' as const,
          name: key,
          ...(about ? { help: about } : {}),
          params: Object.entries(inputs).map(([name, i]) => ({
            name,
            kind: i.kind,
            ...(i.help ? { help: i.help } : {}),
          })),
          ...(gives ? { gives } : {}),
          title: about ?? key,
          file: own.file,
          line: own.line ?? 1,
          start: 0,
          end: readFileSync(own.path, 'utf8').length,
        },
      ];
    },
  );

/** Every function and flow the project defines (read, never run). */
export function projectDefinitions(cwd: string): Definition[] {
  const out: Definition[] = templateFunctions(cwd);
  for (const f of sourceFiles(cwd)) {
    const src = readFileSync(f, 'utf8');
    if (!/flow\(|function|=>/.test(src)) continue;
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
