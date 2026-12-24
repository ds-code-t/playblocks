// Where the step sentences of a file are. A step sentence is the first argument of a call the
// library runs it with; this file is the only place that knows those calls by name. Every reader of
// a file's steps (the Workbench's spec model, the save check, the runner's failure line, the
// coverage map, the upgrade check, the leftover check) asks here. The file is read as TypeScript:
// a call in a comment or inside a string is not a step. Nothing is run and no sentence is read.
import { parse } from '@babel/parser';

/** How each call that holds a step sentence uses it, by the name the call is written with. */
const HOLDERS: Record<string, 'step' | 'test'> = { pb: 'step', 'pb.test': 'test' };
/** The option of a step that holds a sentence of its own: a named step's check, run when it is reused. */
const CHECK_OPTION = 'check';
/** The call that sets a profile for the statements after it, and the option that sets one on a block. */
const PROFILE = 'profile';
/** The hook that runs in each test's own scope, so what it sets holds for the test. */
const BEFORE_EACH = new Set(['test.beforeEach', 'beforeEach']);

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const HOLDER_HEAD = new RegExp(`^(?:${Object.keys(HOLDERS).map(escaped).join('|')})\\s*\\(`);
const mentionsHolder = (text: string) => Object.keys(HOLDERS).some((n) => text.includes(`${n}(`));

/** One step sentence of a file: what is written, where, and in what scope. */
export interface StepCall {
  /** `step`: the sentence is run. `test`: it is asked as a claim. `check`: a named step's check. */
  how: 'step' | 'test' | 'check';
  /** The sentence, when it is written whole (a string, or a template with nothing worked out in it). */
  sentence?: string;
  /** A sentence put together when the test runs (`${ }`, `+`): its written pieces, a gap between each two. */
  pieces?: string[];
  /** The step's shape is known only when it runs (`dynamic: true`): a template supplies its words. */
  dynamic: boolean;
  /** The line of the call, from 1. */
  line: number;
  /** The whole call in the text: from its name to its closing bracket. */
  start: number;
  end: number;
  /** The sentence as written, quotes included. */
  text: { start: number; end: number };
  /** How many arguments the call has. */
  args: number;
  /** The options object after the sentence, and the values in it that are written as plain data. */
  options?: { start: number; end: number; values: Record<string, unknown> };
  /** The steps nested under it: the inside of the callback's braces. */
  body?: { start: number; end: number };
  /** The grammar the blocks around it give, outermost first (a block's own profile, a profile set earlier in a body). */
  grammar: Record<string, unknown>[];
  /** The named profile in force around it, where the file switches one on (`profile('Pega')`, `{ profile: 'Pega' }`). */
  profile?: string;
  /** The call is written inside a string of the file (read only when asked for): its place is the string's. */
  quoted?: true;
}

interface Options {
  /** Also read the code quoted in the file's strings: a test file that holds spec files as text. */
  quoted?: boolean;
  /** Called when the text is not TypeScript: where the parser stopped and why. No call is returned then. */
  unread?: (at: { line: number; why: string }) => void;
  /** Called with the place of each comment of the file, which is then read whether or not it has a step. */
  comments?: (at: { start: number; end: number }) => void;
}

type Node = { type: string; start: number; end: number; loc: { start: { line: number } } } & Record<
  string,
  unknown
>;

const isNode = (v: unknown): v is Node =>
  !!v && typeof v === 'object' && typeof (v as { type?: unknown }).type === 'string';

const NOT_DATA = Symbol('not data');

/** A value written as plain data (text, a number, true or false, null, lists and objects of them), or NOT_DATA. */
function dataOf(n: Node | null | undefined): unknown {
  switch (n?.type) {
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return n.value;
    case 'NullLiteral':
      return null;
    case 'TemplateLiteral':
      return (n.expressions as Node[]).length ? NOT_DATA : (n.quasis as Quasi[])[0].value.cooked;
    case 'UnaryExpression': {
      const arg = n.argument as Node;
      return n.operator === '-' && arg.type === 'NumericLiteral' ? -(arg.value as number) : NOT_DATA;
    }
    case 'ArrayExpression': {
      const items = (n.elements as (Node | null)[]).map(dataOf);
      return items.includes(NOT_DATA) ? NOT_DATA : items;
    }
    case 'ObjectExpression': {
      const all = plainValues(n, true);
      return all ?? NOT_DATA;
    }
    default:
      return NOT_DATA;
  }
}

type Quasi = { value: { cooked: string } };

/** The properties of an object written in code whose values are plain data; `whole`: undefined unless every one is. */
function plainValues(n: Node, whole = false): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const p of n.properties as Node[]) {
    const k = p.key as Node | undefined;
    const key =
      p.type !== 'ObjectProperty' || p.computed
        ? undefined
        : k?.type === 'Identifier'
          ? (k.name as string)
          : k?.type === 'StringLiteral'
            ? (k.value as string)
            : undefined;
    const v = key === undefined ? NOT_DATA : dataOf(p.value as Node);
    if (v !== NOT_DATA) out[key!] = v;
    else if (whole) return undefined;
  }
  return out;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

/** A sentence as written: whole, or in pieces around what is worked out when the test runs; neither when nothing is written. */
function written(n: Node): { sentence?: string; pieces?: string[] } {
  // Written text and gaps (null) in order.
  const parts: (string | null)[] = [];
  const add = (x: Node) => {
    if (x.type === 'StringLiteral') parts.push(x.value as string);
    else if (x.type === 'TemplateLiteral')
      (x.quasis as Quasi[]).forEach((q, i) => {
        if (i) parts.push(null);
        parts.push(q.value.cooked);
      });
    else if (x.type === 'BinaryExpression' && x.operator === '+') {
      add(x.left as Node);
      add(x.right as Node);
    } else parts.push(null);
  };
  add(n);
  if (parts.every((p) => p === null)) return {};
  const pieces = [''];
  for (const p of parts) {
    if (p === null) pieces.push('');
    else pieces[pieces.length - 1] += p;
  }
  return pieces.length === 1 ? { sentence: pieces[0] } : { pieces };
}

function calleeName(n: Node): string | undefined {
  const c = n.callee as Node;
  if (c.type === 'Identifier') return c.name as string;
  if (c.type === 'MemberExpression' && !c.computed) {
    const o = c.object as Node;
    const p = c.property as Node;
    if (o.type === 'Identifier' && p.type === 'Identifier') return `${o.name}.${p.name}`;
  }
  return undefined;
}

/** What the blocks around a step give it: the grammar of their own profiles, and the named profile switched on. */
type Around = Pick<StepCall, 'grammar' | 'profile'>;

/** What a profile gives the steps under it: a name switches one on, a map may give a grammar. */
function under(around: Around, profile: unknown): Around {
  if (typeof profile === 'string') return { ...around, profile };
  if (!isObject(profile)) return around;
  const { grammar, profile: named } = profile;
  return {
    ...around,
    ...(typeof named === 'string' ? { profile: named } : {}),
    ...(isObject(grammar) ? { grammar: [...around.grammar, grammar] } : {}),
  };
}

/** The objects a file names, looked for once one is asked for. */
type Named = () => Map<string, Node>;

/** The objects a file gives a name to once (`const SHOP = { profile: 'Shop' }`), by that name. */
function objectsNamed(program: Node): Map<string, Node> {
  const found = new Map<string, Node | undefined>();
  const look = (n: Node): void => {
    if (n.type === 'VariableDeclarator') {
      const { id, init } = n as unknown as { id: Node; init?: Node };
      const made = /^TS(As|Satisfies)Expression$/.test(init?.type ?? '') ? (init!.expression as Node) : init;
      const name = id.type === 'Identifier' ? (id.name as string) : undefined;
      if (name !== undefined)
        found.set(name, found.has(name) || made?.type !== 'ObjectExpression' ? undefined : made);
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'loc' || k === 'extra' || k.endsWith('Comments')) continue;
      for (const x of Array.isArray(v) ? v : [v]) if (isNode(x)) look(x);
    }
  };
  look(program);
  return new Map([...found].flatMap(([name, n]) => (n ? [[name, n]] : [])));
}

/** What the options of a call say in plain data, whether they are written in it or are an object the file names. */
const optionsSaid = (n: Node | undefined, named: Named): Record<string, unknown> | undefined => {
  const o = n?.type === 'Identifier' ? named().get(n.name as string) : n;
  return o?.type === 'ObjectExpression' ? plainValues(o) : undefined;
};

/** The profile a call sets for what is in it: `profile` in an options object among its arguments. */
function ownProfile(call: Node, named: Named): unknown {
  for (const a of call.arguments as Node[]) {
    const profile = optionsSaid(a, named)?.[PROFILE];
    if (profile !== undefined) return profile;
  }
  return undefined;
}

/** The profile a call of `profile` sets for the statements after it: `profile('Pega')`, `profile({ grammar: { ... } })`. */
function statedBy(e: Node): unknown {
  if (e.type === 'AwaitExpression') return statedBy(e.argument as Node);
  if (e.type !== 'CallExpression' || calleeName(e) !== PROFILE) return undefined;
  const args = e.arguments as Node[];
  const v = args.length === 1 ? dataOf(args[0]) : NOT_DATA;
  return v === NOT_DATA ? undefined : v;
}
const statedProfile = (stmt: Node): unknown =>
  stmt.type === 'ExpressionStatement' ? statedBy(stmt.expression as Node) : undefined;

/** The profiles a hook sets for each test beside it: `test.beforeEach(() => { profile('Pega'); })`. */
function hookedProfiles(stmt: Node): unknown[] {
  const e = stmt.type === 'ExpressionStatement' ? (stmt.expression as Node) : undefined;
  if (e?.type !== 'CallExpression' || !BEFORE_EACH.has(calleeName(e) ?? '')) return [];
  const body = (e.arguments as Node[]).at(-1)?.body as Node | undefined;
  if (!body) return [];
  const stated = body.type === 'BlockStatement' ? (body.body as Node[]).map(statedProfile) : [statedBy(body)];
  return stated.filter((v) => v !== undefined);
}

const PARSER = {
  sourceType: 'module',
  plugins: ['typescript'],
  errorRecovery: true,
  allowAwaitOutsideFunction: true,
  allowReturnOutsideFunction: true,
  allowImportExportEverywhere: true,
  allowUndeclaredExports: true,
  allowNewTargetOutsideFunction: true,
  allowSuperOutsideMethod: true,
} as const;

/**
 * Every step sentence of a file, in the order written, each with its place and scope. A call nested
 * in another's callback lies inside that call's `start` and `end`.
 */
export function stepCalls(text: string, opts: Options = {}): StepCall[] {
  if (!opts.comments && !mentionsHolder(text)) return [];
  let program: Node;
  try {
    const file = parse(text, PARSER as unknown as Parameters<typeof parse>[1]);
    program = file.program as unknown as Node;
    for (const c of file.comments ?? []) opts.comments?.({ start: c.start!, end: c.end! });
  } catch (e) {
    const at = (e as { loc?: { line?: number } }).loc?.line ?? 1;
    opts.unread?.({ line: at, why: (e as Error).message.replace(/\s*\(\d+:\d+\)$/, '') });
    return [];
  }
  const out: StepCall[] = [];
  const lineOf = (n: Node) => n.loc.start.line;
  let objects: Map<string, Node> | undefined;
  const named: Named = () => (objects ??= objectsNamed(program));

  const sentenceAt = (how: StepCall['how'], holder: Node, at: Node, around: Around): StepCall | undefined => {
    const w = written(at);
    if (w.sentence === undefined && !w.pieces && how === 'check') return undefined;
    return {
      how,
      ...w,
      dynamic: false,
      line: lineOf(holder),
      start: holder.start,
      end: holder.end,
      text: { start: at.start, end: at.end },
      args: 0,
      ...around,
    };
  };

  const call = (n: Node, around: Around) => {
    const name = calleeName(n);
    const how = name !== undefined && Object.hasOwn(HOLDERS, name) ? HOLDERS[name] : undefined;
    const args = n.arguments as Node[];
    if (!how || !args.length) return;
    const step = sentenceAt(how, n, args[0], around)!;
    step.args = args.length;
    const o = args[1];
    if (o?.type === 'ObjectExpression') {
      step.options = { start: o.start, end: o.end, values: plainValues(o) ?? {} };
    }
    step.dynamic = optionsSaid(o, named)?.dynamic === true;
    const fn = args[args.length - 1];
    const block = fn.body as Node | undefined;
    if (/^(Arrow)?FunctionExpression$/.test(fn.type) && block?.type === 'BlockStatement')
      step.body = { start: block.start + 1, end: block.end - 1 };
    out.push(step);
    if (o?.type === 'ObjectExpression')
      for (const p of o.properties as Node[]) {
        const k = p.key as Node | undefined;
        if (p.type !== 'ObjectProperty' || p.computed || k?.type !== 'Identifier' || k.name !== CHECK_OPTION)
          continue;
        const check = sentenceAt('check', p.value as Node, p.value as Node, around);
        if (check) out.push(check);
      }
  };

  const quoted = (n: Node, around: Around) => {
    // The string's own text; what a template works out stays as it is written (`${name}`).
    const holes = n.type === 'TemplateLiteral' ? (n.expressions as Node[]) : [];
    const inner =
      n.type === 'StringLiteral'
        ? (n.value as string)
        : (n.quasis as Quasi[])
            .map(
              (q, i) => q.value.cooked + (holes[i] ? `\${${text.slice(holes[i].start, holes[i].end)}}` : ''),
            )
            .join('');
    for (const c of stepCalls(inner, { quoted: true })) {
      const { options: _o, body: _b, ...rest } = c;
      out.push({
        ...around,
        ...rest,
        line: lineOf(n) + c.line - 1,
        start: n.start,
        end: n.end,
        text: { start: n.start, end: n.end },
        grammar: [...around.grammar, ...c.grammar],
        quoted: true,
      });
    }
  };

  const visit = (n: Node, around: Around) => {
    let inner = around;
    if (n.type === 'CallExpression') {
      inner = under(around, ownProfile(n, named));
      call(n, inner);
    } else if (opts.quoted && (n.type === 'StringLiteral' || n.type === 'TemplateLiteral')) {
      quoted(n, around);
    }
    // A body's statements in order: a profile set by one holds for the ones after it.
    const statements = n.type === 'Program' || n.type === 'BlockStatement' ? (n.body as Node[]) : undefined;
    if (statements) {
      for (const p of statements.flatMap(hookedProfiles)) inner = under(inner, p);
      for (const s of statements) {
        const stated = statedProfile(s);
        if (stated === undefined) visit(s, inner);
        else inner = under(inner, stated);
      }
      return;
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'loc' || k === 'extra' || k.endsWith('Comments')) continue;
      if (Array.isArray(v)) {
        for (const x of v) if (isNode(x)) visit(x, inner);
      } else if (isNode(v)) visit(v, inner);
    }
  };
  visit(program, { grammar: [] });
  return out.sort((a, b) => a.start - b.start || a.text.start - b.text.start);
}

/** The step call that starts at a place in the text (a statement's own call), if one does. */
export function stepCallAt(text: string, at: number): StepCall | undefined {
  if (!HOLDER_HEAD.test(text.slice(at, at + 40))) return undefined;
  return stepCalls(text).find((c) => c.start === at && c.how !== 'check');
}
