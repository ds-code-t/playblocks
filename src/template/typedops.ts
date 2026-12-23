// What an expression does with values that are more than their text. JSONata knows texts, numbers, true
// and false, lists and maps; a date, an amount of money, a kept element and a masked text are none of
// them. So the tree of an expression is changed once, before it first runs: each operator asks here,
// each of JSONata's own functions is given what such a value stands for, and a function no one defined is
// the value type of its name (`$zipCode(x)`). With nothing but plain values, JSONata's own rules hold.
import {
  compare,
  convert,
  Kept,
  membersOf,
  plus,
  readAsOf,
  standsFor,
  textOf,
  TypedValue,
  typeOf,
  valueTypeDef,
  valueTypeNames,
  valueTypeTags,
} from '../lexicon/index.ts';
import { PbError, withArticle } from '../registry/index.ts';
import { asMask, asRaw, taggedSpans, unwrapped } from './tagged.ts';

/** A node of JSONata's tree of an expression. */
export interface Node {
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
  terms?: { expression: Node }[];
  group?: { lhs: [Node, Node][] };
  update?: Node;
  delete?: Node;
  pattern?: Node;
}

/**
 * What a function is given of a value that is more than its text: the value as it is kept (`kept`), a
 * typed one, or that and a thing, with no mask round it (`typed`, `thing`), or what it stands for (`plain`).
 */
export type Takes = 'kept' | 'typed' | 'thing' | 'plain';

/** JSONata's own functions (version 1.8). */
export const JSONATA_FUNCTIONS: ReadonlySet<string> = new Set(
  (
    'sum count max min average string substring substringBefore substringAfter lowercase uppercase length trim pad ' +
    'match contains replace split join formatNumber formatBase formatInteger parseInteger number abs floor ceil round ' +
    'power sqrt random boolean not exists map zip filter single reduce sift keys lookup append spread merge reverse ' +
    'each error assert type sort shuffle distinct base64encode base64decode encodeUrlComponent encodeUrl ' +
    'decodeUrlComponent decodeUrl eval toMillis fromMillis now millis clone'
  ).split(' '),
);
/** Those that hand on the items they are given, or only count or look into them. */
const HANDS_ON = new Set(
  'count exists map zip filter single reduce sift keys lookup append spread merge reverse each sort shuffle distinct clone'.split(
    ' ',
  ),
);

/** Those that say something of a value and nothing of what it holds. */
const TELLS_OF = new Set(['type', 'exists', 'not', 'assert']);

const OPERATORS = new Set(['=', '!=', '<', '<=', '>', '>=', 'in', '+', '-', '*', '/', '%', '&']);

/** What a node becomes: a call of one of the functions below. */
function call(node: Node, name: string, args: Node[]): void {
  const { position } = node;
  for (const k of ['lhs', 'rhs', 'expression'] as const) delete node[k];
  Object.assign(node, {
    type: 'function',
    value: '(',
    procedure: { type: 'variable', value: name, position },
    arguments: args,
  });
}
const wrapped = (node: Node, name: string, ...first: (string | number)[]): Node => {
  const out: Node = { type: 'function', position: node.position };
  call(out, name, [
    ...first.map((value): Node => ({ type: typeof value === 'number' ? 'number' : 'string', value })),
    node,
  ]);
  return out;
};
/** A node that is a value as written, or a function: nothing of it is kept as more than its text. */
const isWritten = (n: Node): boolean => ['string', 'number', 'value', 'regex', 'lambda'].includes(n.type);
const plainly = (n: Node): Node => (isWritten(n) ? n : wrapped(n, '__pbuse', 0, 'plain'));

let calls = 0;

/**
 * Change the tree of an expression as said above. `takes` says what a function of ours is given
 * (undefined: it is none of ours), `parse` gives the tree of a piece of an expression. Gives the
 * names of the functions nobody defined, each a value type's or an error where it is reached.
 */
export function withTypes(
  tree: Node,
  takes: (name: string) => Takes | undefined,
  parse: (src: string) => Node,
): string[] {
  const bound = new Set<string>();
  const unknown = new Set<string>();
  const seen = new Set<object>();
  const eachNode = (x: unknown, visit: (n: Node) => void): void => {
    if (!x || typeof x !== 'object' || x instanceof RegExp || seen.has(x)) return;
    seen.add(x);
    if (Array.isArray(x)) for (const y of x) eachNode(y, visit);
    else {
      // `x ~> $f(a)` is `$f(x, a)`.
      const n = x as Node;
      if (n.type === 'apply') applied(n);
      for (const y of Object.values(n)) eachNode(y, visit);
      if (typeof n.type === 'string') visit(n);
    }
  };
  const isFunction = (n: Node): boolean =>
    n.type === 'variable' && (JSONATA_FUNCTIONS.has(String(n.value)) || !!takes(String(n.value)));
  const applied = (n: Node): void => {
    const [x, f] = [n.lhs as Node, n.rhs!];
    if (isFunction(x) || x.type === 'lambda' || (f.type !== 'function' && !isFunction(f))) return;
    const { position, ...rest } = f.type === 'function' ? f : { ...f, procedure: f, arguments: [] };
    delete n.lhs;
    delete n.rhs;
    Object.assign(n, rest, { type: 'function', value: '(', arguments: [x, ...(rest.arguments ?? [])] });
    n.position ??= position;
  };
  const names = (x: unknown, inside = new Set<object>()): void => {
    if (!x || typeof x !== 'object' || x instanceof RegExp || inside.has(x)) return;
    inside.add(x);
    const n = x as Node;
    if (n.type === 'bind') bound.add(String((n.lhs as Node).value));
    if (n.type === 'lambda') for (const a of n.arguments ?? []) bound.add(String(a.value));
    for (const y of Object.values(x)) names(y, inside);
  };
  names(tree);
  eachNode(tree, (n) => {
    switch (n.type) {
      case 'binary': {
        const op = String(n.value);
        const [l, r] = [n.lhs as Node, n.rhs!];
        if (OPERATORS.has(op)) call(n, '__pbop', [{ type: 'string', value: op }, l, r]);
        else if (op === 'and' || op === 'or') [n.lhs, n.rhs] = [plainly(l), plainly(r)];
        return;
      }
      case 'condition':
        n.condition = plainly(n.condition!);
        return;
      case 'sort':
        for (const t of n.terms ?? []) t.expression = wrapped(t.expression, '__pborder');
        return;
      case 'function': {
        const name = n.procedure?.type === 'variable' ? String(n.procedure.value) : undefined;
        if (!name || bound.has(name) || name.startsWith('__pb')) return;
        const ours = takes(name);
        if (!ours && name === 'sort' && n.arguments?.length === 1)
          n.arguments.push(parse('function($a, $b) { $__pbop(">", $a, $b) }'));
        if (!ours && HANDS_ON.has(name)) return;
        if (!ours && !JSONATA_FUNCTIONS.has(name)) unknown.add(name);
        const how = ours ?? (unknown.has(name) ? 'typed' : 'plain');
        if (how === 'kept' || !n.arguments?.some((a) => !isWritten(a))) return;
        // What a function makes of a masked text is masked too: the call asks what it was given.
        const id = TELLS_OF.has(name) ? 0 : ++calls;
        const { procedure, arguments: args, position } = n;
        const inner: Node = {
          type: 'function',
          value: '(',
          position,
          procedure,
          arguments: args.map((a) => (isWritten(a) ? a : wrapped(a, '__pbuse', id, how))),
        };
        if (id) call(n, '__pbsealed', [{ type: 'number', value: id }, inner]);
        else n.arguments = inner.arguments;
      }
    }
    // The keys of a map, and of a group, are texts.
    for (const pairs of [n.type === 'unary' && n.value === '{' ? n.lhs : undefined, n.group?.lhs])
      if (Array.isArray(pairs)) for (const pair of pairs) pair[0] = plainly(pair[0]);
  });
  return [...unknown];
}

/** The calls of the expression running that were given a masked text, and those given a raw one. */
let given = { masked: new Set<number>(), raw: new Set<number>() };

/** Run an expression, telling the calls in it that were given a masked text from those of any other. */
export function apartFromOthers<T>(run: () => T): T {
  const had = given;
  given = { masked: new Set(), raw: new Set() };
  try {
    return run();
  } finally {
    given = had;
  }
}

const isTagged = (v: unknown): v is string => typeof v === 'string' && v.includes('[~');
const isMore = (v: unknown): boolean => v instanceof Kept || isTagged(v);

/** A value as a function is given it: with nothing put round it, and where it knows no kinds, what it stands for. */
function used(id: number, how: Takes, v: unknown): unknown {
  if (Array.isArray(v)) return v.some(isMore) ? v.map((x) => used(id, how, x)) : v;
  if (isTagged(v)) {
    const tags = taggedSpans(v).map((s) => s.tag);
    if (tags.includes('mask')) given.masked.add(id);
    else if (tags.length) given.raw.add(id);
    return unwrapped(v);
  }
  const whole = how === 'thing' ? v instanceof Kept : how === 'typed' && v instanceof TypedValue;
  return whole ? v : standsFor(v);
}

/** What a function made of what it was given: masked, or kept raw, where one of those was. */
function sealed(id: number, v: unknown): unknown {
  const seal = given.masked.has(id) ? asMask : given.raw.has(id) ? asRaw : undefined;
  if (!seal) return v;
  const walk = (x: unknown): unknown => {
    if (typeof x === 'string') return x && (seal === asMask || x.includes('{{')) ? seal(x) : x;
    if (Array.isArray(x)) return x.map(walk);
    if (x === null || typeof x !== 'object' || x instanceof Kept) return x;
    return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y)]));
  };
  return walk(v);
}

/** What a sort compares a value by: an amount and a date by their place on their scale. */
function placed(v: unknown): unknown {
  const p = readAsOf(v)?.plain;
  return typeof p === 'number' ? p : standsFor(unwrapped(v));
}

/** The refusal of arithmetic a value has no part in, naming what of it is a number. */
function noNumber(op: string, v: unknown): PbError {
  const facts = readAsOf(v)!;
  const parts = Object.entries(membersOf(v, facts.type));
  const of = typeof facts.plain === 'number' ? 'plain' : parts.find(([, x]) => typeof x === 'number')?.[0];
  return new PbError(
    'E_TEMPLATE',
    `"${op}" works on numbers, and ${JSON.stringify(textOf(v))} is ${withArticle(facts.type)}`,
    {
      possibleCause: of
        ? `this may be because a number of it is meant (its ${of}: {{(x.${of} ${op} 2)}})`
        : 'this may be because another value is meant',
    },
  );
}

/** An operator with a side that is more than its text; `own` is JSONata's own way with two plain ones. */
function operate(
  op: string,
  left: unknown,
  right: unknown,
  own: (l: unknown, r: unknown) => unknown,
): unknown {
  // Joined into a text, a masked one stays masked where it stands.
  if (op === '&') return own(standsFor(left), standsFor(right));
  const [l, r] = [left, right].map((v) => {
    const x = Array.isArray(v) ? v : unwrapped(v);
    return x instanceof TypedValue ? x : standsFor(x);
  });
  const same = (a: unknown, b: unknown): boolean =>
    a === undefined || a === null || b === undefined || b === null ? false : compare('equals', a, b);
  if (op === 'in') {
    const all = Array.isArray(r) ? r : [r];
    return all.some((x) => (isMore(x) || isMore(l) ? same(l, unwrapped(x)) : own(l, [x])));
  }
  const typed = [l, r].find((x) => x instanceof TypedValue);
  if (!typed || l === undefined || r === undefined) return own(standsFor(l), standsFor(r));
  switch (op) {
    case '=':
      return same(l, r);
    case '!=':
      return !same(l, r);
    case '+':
    case '-':
      return plus(l, r, op === '+' ? 1 : -1);
    case '*':
    case '/':
    case '%':
      throw noNumber(op, typed);
  }
  const dated = valueTypeTags(typeOf(typed)!).includes('dated');
  const [more, less] = dated ? ['after', 'before'] : ['greater than', 'less than'];
  if (op === '>') return compare(more, l, r);
  if (op === '<') return compare(less, l, r);
  return !compare(op === '>=' ? less : more, l, r);
}

const camel = (name: string): string => name.replace(/-(.)/g, (_, c: string) => c.toUpperCase());

/** A value read as a value type; nothing found stays nothing. */
export function readAsType(v: unknown, type: string): unknown {
  return v === undefined ? undefined : convert(v, type);
}

/** The value type in force a function is named after (`zipCode` is `zip-code`). */
export const typeOfFunction = (name: string): string | undefined =>
  valueTypeNames().find((n) => camel(n) === name && valueTypeDef(n));

/** A value read by the function of a value type's name, or the refusal of one nobody defined. */
export function byTypeName(name: string, v: unknown, more: unknown[] = []): unknown {
  const type = typeOfFunction(name);
  if (!type)
    throw new PbError(
      'E_TEMPLATE',
      `unknown function "${name}" ($${name}(...)): not JSONata's, PlayBlocks' or the project's, and no value type`,
    );
  if (more.some((x) => x !== undefined))
    throw new PbError(
      'E_TEMPLATE',
      `$${name} takes one value, the ${type} to read, and this call gives more`,
    );
  return readAsType(v, type);
}

/** The functions an expression's tree calls, by name; `own` runs JSONata's own operator. */
export const typeFunctions = (
  own: (op: string, l: unknown, r: unknown) => unknown,
): Record<string, (...args: never[]) => unknown> => ({
  __pbop: (op: string, l: unknown, r: unknown) =>
    isMore(l) || isMore(r) || (op === 'in' && Array.isArray(r) && r.some(isMore))
      ? operate(op, l, r, (a, b) => own(op, a, b))
      : own(op, l, r),
  __pbuse: used,
  __pbsealed: sealed,
  __pborder: placed,
});
