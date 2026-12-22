// JSONata inside {{ }} ("one engine for references"). A plain dotted path is
// already valid JSONata, so every reference without a prefix is a JSONata expression: a simple
// path is a normal lookup; filters, partial matches, $ functions and positions just work.
//
// JSONata 1.8 is used because it evaluates synchronously (2.x returns promises), and every
// template in PlayBlocks resolves synchronously.
//
// The names an expression starts from (its root names) are looked up through PlayBlocks' layers
// (override, step, test, run, finished steps, the data tree) before JSONata runs, so JSONata sees
// one plain object. A saved top-level name is its history: a plain read gives the latest entry,
// and an index right after the name ([0], [-1], []) reaches the entries.
import { reservedValues } from './reserved.ts';
import { createRequire } from 'node:module';
import { PbError } from '../registry/index.ts';

type Jsonata = (src: string) => {
  evaluate(input: unknown, bindings?: Record<string, unknown>): unknown;
  registerFunction(name: string, fn: (...a: unknown[]) => unknown, sig?: string): void;
  ast(): Node;
};

interface Node {
  type: string;
  /** Where it ends in the text. */
  position?: number;
  keepArray?: boolean;
  value?: unknown;
  steps?: Node[];
  stages?: Node[];
  predicate?: Node[];
  expressions?: Node[];
  lhs?: Node | [Node, Node][];
  rhs?: Node;
  arguments?: Node[];
  procedure?: Node;
  condition?: Node;
  then?: Node;
  else?: Node;
  expression?: Node;
  group?: { lhs: [Node, Node][] };
  update?: Node;
  delete?: Node;
  pattern?: Node;
}

let jsonata: Jsonata | undefined;
const lib = (): Jsonata => (jsonata ??= createRequire(import.meta.filename)('jsonata') as Jsonata);

const compiled = new Map<string, ReturnType<Jsonata>>();

/** A function usable inside {{ }} as $name(...). */
interface QueryFunction {
  fn: (...args: unknown[]) => unknown;
  /** JSONata signature, e.g. "<s:s>". */
  sig?: string;
}

const functions = new Map<string, QueryFunction>();

/** Make a function available inside templates as $name(...) (defineFunction uses this). */
export function registerQueryFunction(name: string, f: QueryFunction): void {
  if (!/^[A-Za-z_]\w*$/.test(name)) throw new PbError('E_INPUT', `bad function name "${name}"`);
  functions.set(name, f);
  compiled.clear();
}

export function queryFunctionNames(): string[] {
  return [...functions.keys()];
}

/** Compile an expression (cached). Bad syntax is always an error with JSONata's message. */
export function compileQuery(src: string): ReturnType<Jsonata> {
  const have = compiled.get(src);
  if (have) {
    // Used again: it goes to the back of the line, so the cap below drops the ones not used lately.
    compiled.delete(src);
    compiled.set(src, have);
    return have;
  }
  let e: ReturnType<Jsonata>;
  try {
    e = lib()(src);
  } catch (err) {
    const x = err as { message?: string; position?: number };
    throw new PbError('E_TEMPLATE', `bad query {{${src}}}: ${x.message ?? String(err)}`, {
      possibleCause:
        x.position !== undefined ? `near character ${x.position}` : 'check the brackets and quotes',
    });
  }
  for (const [name, f] of functions) e.registerFunction(name, f.fn, f.sig);
  compiled.set(src, e);
  // A bound: a template that splices a changing value into an
  // expression makes a new entry on every pass of a loop. The oldest go first.
  if (compiled.size > COMPILED_MAX) compiled.delete(compiled.keys().next().value as string);
  return e;
}

/** How many compiled expressions are kept. */
export const COMPILED_MAX = 500;

/** How many compiled expressions are held now (for tests and health). */
export function compiledCount(): number {
  return compiled.size;
}

/**
 * The names an expression starts from at its top level (users in users[role="admin"].email,
 * a and b in a + b). Names inside filters and later path steps are relative to what came before.
 */
export function rootNames(src: string): { name: string; indexed: boolean; alone: number[] }[] {
  const out = new Map<string, boolean>();
  /** Where each name ends that no path goes on from (the first `level` in level = level.steps). */
  const alone = new Map<string, number[]>();
  const stands = (n: Node | undefined, root: boolean): void => {
    if (!root || n?.type !== 'name' || n.position === undefined) return;
    alone.set(String(n.value), [...(alone.get(String(n.value)) ?? []), n.position]);
  };
  const visit = (n: Node | undefined, root: boolean): void => {
    if (!n || typeof n !== 'object') return;
    switch (n.type) {
      case 'name':
        if (root) {
          const indexed = !!(n.stages?.length || n.predicate?.length || n.keepArray);
          out.set(String(n.value), (out.get(String(n.value)) ?? false) || indexed);
        }
        // Predicates are relative to the name; they may still use root names through
        // functions, but only their own context matters here.
        return;
      case 'path':
        visit(n.steps?.[0], root);
        if (n.steps?.length === 1) stands(n.steps[0], root);
        // Later steps are relative; their predicates too. A block or function in a later step
        // can still start from root names.
        for (const s of n.steps?.slice(1) ?? []) if (s.type !== 'name') visit(s, true);
        return;
      case 'variable':
        // $current and $loop (a repeat's item and place) are read as variables in expressions.
        if (root && (n.value === 'current' || n.value === 'loop')) out.set(`$${n.value}`, false);
        return;
      case 'binary':
        visit(n.lhs as Node, root);
        visit(n.rhs, root);
        return;
      case 'unary':
        if (n.value === '[' || n.value === '{') {
          for (const e of n.expressions ?? []) visit(e, root);
          for (const [k, v] of (n.lhs as [Node, Node][] | undefined) ?? []) {
            visit(k, root);
            visit(v, root);
          }
        } else visit(n.expression, root);
        return;
      case 'function':
      case 'partial':
        for (const a of n.arguments ?? []) visit(a, root);
        return;
      case 'condition':
        visit(n.condition, root);
        visit(n.then, root);
        visit(n.else, root);
        return;
      case 'block':
        for (const e of n.expressions ?? []) visit(e, root);
        return;
      case 'filter':
        visit(n.expression, root);
        return;
      case 'bind':
        visit(n.rhs, root);
        return;
      case 'apply':
        visit(n.lhs as Node, root);
        visit(n.rhs, root);
        return;
      default:
        return;
    }
  };
  visit(compileQuery(src).ast(), true);
  return [...out].map(([name, indexed]) => ({ name, indexed, alone: alone.get(name) ?? [] }));
}

/**
 * Evaluate a query over the values of its root names. JSONata's "nothing found" is undefined;
 * evaluation errors (a type error at run time) are template errors.
 */
export function runQuery(src: string, input: Record<string, unknown>): unknown {
  const e = compileQuery(src);
  try {
    const vars: Record<string, unknown> = {};
    for (const k of ['$current', '$loop']) if (k in input) vars[k.slice(1)] = input[k];
    if (/\$[A-Z]/.test(src)) Object.assign(vars, reservedValues(src));
    const v = Object.keys(vars).length ? e.evaluate(input, vars) : e.evaluate(input);
    return normalize(v);
  } catch (err) {
    // An async definition reached (resolveAsync settles it and reads again): passed on as it is.
    if (err instanceof PbError && 'definition' in err) throw err;
    const x = err as { message?: string };
    const why = err instanceof PbError ? err.possibleCause : undefined;
    throw new PbError(
      'E_TEMPLATE',
      `{{${src}}}: ${x.message ?? String(err)}`,
      why ? { possibleCause: why } : {},
    );
  }
}

/** JSONata marks result sequences with extra properties; give back plain values. */
function normalize(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(normalize);
  return v;
}

/** Write a name for JSONata, backticked when it is not a plain identifier (spaces, hyphens, ...). */
export function queryName(name: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(name) && !/^(?:and|or|in|true|false|null|i|m)$/.test(name)
    ? name
    : `\`${name.replace(/`/g, '\\`')}\``;
}

/** Turn stored text into a regular expression JSONata can use ($regex("Case (\\d+)")). */
registerQueryFunction('regex', {
  fn: (pattern: unknown, flags?: unknown) => {
    const p = String(pattern ?? '');
    const f = typeof flags === 'string' ? flags.replace(/[^im]/g, '') : '';
    return compileQuery(`/${p.replace(/\//g, '\\/')}/${f}`).evaluate({});
  },
  sig: '<s?s?:f>',
});

/**
 * A key looked up ignoring letter case ($key(users, "ALICE")): keys match exactly by default, and
 * this is the pill's "ignore case" option. Two keys that differ only by case are an error naming
 * both, never a guess.
 */
registerQueryFunction('key', {
  fn: (obj: unknown, name: unknown) => {
    if (!obj || typeof obj !== 'object' || typeof name !== 'string') return undefined;
    const hits = Object.keys(obj).filter((k) => k.toLowerCase() === name.toLowerCase());
    if (hits.length > 1)
      throw new PbError(
        'E_INPUT',
        `"${name}" matches ${hits.map((h) => `"${h}"`).join(' and ')}, which differ only by case`,
      );
    return hits.length ? (obj as Record<string, unknown>)[hits[0]] : undefined;
  },
});
