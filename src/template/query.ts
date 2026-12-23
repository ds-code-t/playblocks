// JSONata inside {{ }} ("one engine for references"). A plain dotted path is
// already valid JSONata, so every reference without a prefix is a JSONata expression: a simple
// path is a normal lookup; filters, partial matches, $ functions and positions just work.
//
// JSONata 1.8 is used because it evaluates synchronously (2.x returns promises), and every
// template in PlayBlocks resolves synchronously.
//
// The names an expression starts from (its root names) are looked up through PlayBlocks' layers
// (override, step, test, run, the data tree) before JSONata runs, so JSONata sees one plain object.
// A saved name is its history: a plain read gives the latest entry, and an index right after the
// name ([0], [-1], []) reaches the entries, in the map of a step with a name too.
import { reservedValues } from './reserved.ts';
import { createRequire } from 'node:module';
import { writtenAlike } from '../lexicon/index.ts';
import { PbError, withArticle } from '../registry/index.ts';
import {
  apartFromOthers,
  byTypeName,
  type Node,
  readAsType,
  type Takes,
  typeFunctions,
  withTypes,
} from './typedops.ts';

type Jsonata = (src: string) => {
  evaluate(input: unknown, bindings?: Record<string, unknown>): unknown;
  registerFunction(name: string, fn: (...a: unknown[]) => unknown, sig?: string): void;
  ast(): Node;
};

let jsonata: Jsonata | undefined;
const lib = (): Jsonata => (jsonata ??= createRequire(import.meta.filename)('jsonata') as Jsonata);

/** A function usable inside {{ }} as $name(...). */
interface QueryFunction {
  fn: (...args: unknown[]) => unknown;
  /** JSONata signature, e.g. "<s:s>". */
  sig?: string;
  /** What it is given of a value that is more than its text; the value as it is kept unless it says. */
  takes?: Takes;
}

const functions = new Map<string, QueryFunction>();

/** Functions of a project's own by name, each as a template calls it. */
type OwnFunctions = Readonly<Record<string, QueryFunction['fn']>>;
const NONE: OwnFunctions = {};
let ofProject = (): OwnFunctions => NONE;
/** Who says which functions the project defines where a template is read (the step runner, by its profiles); one is over PlayBlocks' of its name. */
export function useProjectFunctions(f: typeof ofProject): void {
  ofProject = f;
}

type Compiled = Map<string, ReturnType<Jsonata>>;
/** The expressions compiled, apart for each set of functions they may call. */
let compiledWith = new WeakMap<OwnFunctions, Compiled>();

/** Make a function available inside templates as $name(...). */
export function registerQueryFunction(name: string, f: QueryFunction): void {
  if (!/^[A-Za-z_]\w*$/.test(name)) throw new PbError('E_INPUT', `bad function name "${name}"`);
  functions.set(name, f);
  compiledWith = new WeakMap();
}

export function queryFunctionNames(): string[] {
  // Those PlayBlocks writes into an expression itself are nobody's to call.
  return [...new Set([...functions.keys(), ...Object.keys(ofProject())])].filter(
    (n) => !n.startsWith('__pb'),
  );
}

/** Compile an expression (cached). Bad syntax is always an error with JSONata's message. */
export function compileQuery(src: string): ReturnType<Jsonata> {
  // One that calls no function is the same whatever the project defines.
  const own = /\$[A-Za-z_]/.test(src) ? ofProject() : NONE;
  let compiled = compiledWith.get(own);
  if (!compiled) compiledWith.set(own, (compiled = new Map()));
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
  const called = new Map(functions);
  for (const [name, fn] of Object.entries(own)) called.set(name, { fn, takes: 'thing' });
  const types = withTypes(
    e.ast(),
    (name) => (called.has(name) ? (called.get(name)!.takes ?? 'kept') : undefined),
    (piece) => lib()(piece).ast(),
  );
  for (const [name, f] of called) e.registerFunction(name, f.fn, f.sig);
  for (const name of types)
    e.registerFunction(name, (v: unknown, ...more: unknown[]) => byTypeName(name, v, more), ANY);
  compiled.set(src, e);
  // A bound: a template that splices a changing value into an
  // expression makes a new entry on every pass of a loop. The oldest go first.
  if (compiled.size > COMPILED_MAX) compiled.delete(compiled.keys().next().value as string);
  return e;
}

/**
 * A function of one value, or of the item it is asked of (`prices.$money()`). More are let through, so
 * that a function that is not there is told of as that, however many values it is called with.
 */
const ANY = `<j-${'j?'.repeat(9)}:j>`;

/** JSONata's own operators, each as a small expression over its two sides. */
const operators = new Map<string, ReturnType<Jsonata>>();
function ownOperator(op: string, l: unknown, r: unknown): unknown {
  // Two numbers, and two texts, are asked at once: nearly every comparison is one of those.
  if (typeof l === 'number' && typeof r === 'number') {
    if (op === '=') return l === r;
    if (op === '!=') return l !== r;
    if (op === '<') return l < r;
    if (op === '<=') return l <= r;
    if (op === '>') return l > r;
    if (op === '>=') return l >= r;
    if (op === '+') return l + r;
    if (op === '-') return l - r;
  } else if (typeof l === 'string' && typeof r === 'string') {
    if (op === '=') return l === r;
    if (op === '!=') return l !== r;
    if (op === '&') return l + r;
  }
  let e = operators.get(op);
  if (!e) operators.set(op, (e = lib()(`$l ${op} $r`)));
  return e.evaluate({}, { l, r });
}
for (const [name, fn] of Object.entries(typeFunctions(ownOperator)))
  functions.set(name, { fn: fn as QueryFunction['fn'] });
// The value types' own readings of these two are stricter than JSONata's, and take their names.
for (const type of ['number', 'boolean'])
  functions.set(type, { fn: (v: unknown) => readAsType(v, type), sig: ANY, takes: 'typed' });
functions.set('as', { fn: (v: unknown, type: unknown) => readAsType(v, String(type)), takes: 'typed' });

/** How many compiled expressions are kept, for each set of functions they may call. */
export const COMPILED_MAX = 500;

/** How many compiled expressions that call no function of a project's are held now (for tests and health). */
export function compiledCount(): number {
  return compiledWith.get(NONE)?.size ?? 0;
}

/** Whether a place or a filter stands right after a name. */
const isIndexed = (n: Node): boolean => !!(n.stages?.length || n.predicate?.length || n.keepArray);

/**
 * The names an expression starts from at its top level (users in users[role="admin"].email,
 * a and b in a + b). Names inside filters and later path steps are relative to what came before;
 * `under` gives the paths of names after it that a place or a filter stands right after (total in
 * checkout.total[0]).
 */
export function rootNames(
  src: string,
): { name: string; indexed: boolean; every: boolean; under: string[][]; alone: number[] }[] {
  const out = new Map<string, boolean>();
  /** The names every one of whose entries is asked for (total[]). */
  const every = new Set<string>();
  const under = new Map<string, string[][]>();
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
          out.set(String(n.value), (out.get(String(n.value)) ?? false) || isIndexed(n));
          if (n.keepArray) every.add(String(n.value));
        }
        // Predicates are relative to the name; they may still use root names through
        // functions, but only their own context matters here.
        return;
      case 'path':
        visit(n.steps?.[0], root);
        if (n.steps?.length === 1) stands(n.steps[0], root);
        if (root) {
          const steps = n.steps ?? [];
          const end = steps.findIndex((x) => x.type !== 'name');
          const names = (end < 0 ? steps : steps.slice(0, end)).map((x) => String(x.value));
          const at = names.flatMap((_, i) => (i && isIndexed(steps[i]) ? [names.slice(1, i + 1)] : []));
          if (at.length) under.set(names[0], [...(under.get(names[0]) ?? []), ...at]);
        }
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
  return [...out].map(([name, indexed]) => ({
    name,
    indexed,
    every: every.has(name),
    under: under.get(name) ?? [],
    alone: alone.get(name) ?? [],
  }));
}

/** A text, a number or a yes or no, asked for what is in it. Its own words may be a secret, and are left out. */
function noList(v: unknown): PbError {
  const kind =
    typeof v === 'string' ? 'a text' : typeof v === 'boolean' ? 'true or false' : withArticle(typeof v);
  return new PbError('E_INPUT', `this is ${kind}, and no list or map to look in`, {
    possibleCause:
      'this may be because only the latest of several saves is read ({{$all(name)}} gives each of them), or because the text is JSON and nothing has read it as such',
  });
}

/**
 * Evaluate a query over the values of its root names. JSONata's "nothing found" is undefined;
 * evaluation errors (a type error at run time) are template errors.
 */
export function runQuery(src: string, input: Record<string, unknown>): unknown {
  const e = compileQuery(src);
  // Asked of what a step read, which may be anything.
  const of: unknown = input;
  if (of === undefined || of === null) return undefined;
  if (typeof of !== 'object') throw noList(of);
  try {
    const vars: Record<string, unknown> = {};
    for (const k of ['$current', '$loop']) if (k in input) vars[k.slice(1)] = input[k];
    if (/\$[A-Z]/.test(src)) Object.assign(vars, reservedValues(src));
    const v = apartFromOthers(() => (Object.keys(vars).length ? e.evaluate(input, vars) : e.evaluate(input)));
    return normalize(v);
  } catch (err) {
    // An async definition reached (resolveAsync settles it and reads again): passed on as it is.
    if (err instanceof PbError && 'definition' in err) throw err;
    const x = err as { message?: string };
    throw new PbError(
      'E_TEMPLATE',
      `{{${src}}}: ${x.message ?? String(err)}`,
      err instanceof PbError ? { possibleCause: err.possibleCause, candidates: err.candidates } : {},
    );
  }
}

/** JSONata marks result sequences with extra properties; give back plain values. */
function normalize(v: unknown): unknown {
  return Array.isArray(v) ? writtenAlike(v.map(normalize), v) : v;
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
