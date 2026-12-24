// Query evaluation over node sets. The module knows nothing about pages, snapshots or desktop
// trees: a backend supplies the nodes and runs each operand. Every part yields a node set;
// AND keeps the overlap, OR adds, NOT removes from the current scope, >> searches inside.
import { ofProfiles, PbError, type ProfileDefinition } from '../registry/index.ts';
import { formatQuery, type Node, parseQuery } from './parse.ts';

/** Cost classes, cheapest first. Inside an AND, cheaper operands run first. */
const COSTS = ['index', 'dom', 'style', 'box', 'pixels', 'ocr'] as const;
export type Cost = (typeof COSTS)[number];

export interface Backend<N> {
  /** Every node the query may see (the starting scope). */
  all(): N[];
  /** Nodes inside any of these nodes (not the nodes themselves). */
  inside(nodes: N[]): N[];
  /** Whether what an operand finds in a place may be the place itself (words, in the element that says them). */
  itself?(src: string, thing?: unknown): boolean;
  /** Document order, for sorting results. */
  order(n: N): number;
  /** Short label for explain output (ref, role, name). */
  label(n: N): string;
  /** Cost class of an operand, so AND can order them. */
  cost(src: string): Cost;
  /**
   * Run one operand against a scope and return the matching nodes from that scope. A reason
   * may be returned for nodes that were dropped (for explain).
   */
  operand(
    src: string,
    scope: N[],
    /** The threshold of a picture; what stands in the place the operand is looked for in (`a >> b`), when there is one. */
    hints?: { threshold?: number; place?: N[] },
    /** The thing itself, when the operand holds one rather than text (its `src` is then a label). */
    thing?: unknown,
  ): { nodes: N[]; reasons?: Map<N, string>; engine?: string; scores?: Map<N, number> };
}

interface Stage {
  /** The part of the query, as text. */
  part: string;
  op: Node['op'];
  engine?: string;
  in: number;
  out: number;
  ms: number;
  /** Up to 8 dropped nodes with a reason. */
  dropped?: { node: string; why: string }[];
  /** Picture scores, best first. */
  scores?: { node: string; score: number }[];
}

interface Result<N> {
  nodes: N[];
  query: string;
  /** The grouping the parser read, with every parenthesis written. */
  parsed: string;
  stages: Stage[];
  warnings: string[];
}

interface SelectOptions {
  /** Warn when NOT under OR adds more than this many nodes (default 50). */
  wideLimit?: number;
}

/** Fully parenthesized form, to show the grouping that was read. */
export function grouping(n: Node): string {
  switch (n.op) {
    case 'operand':
      return n.src;
    case 'not':
      return `(NOT ${grouping(n.arg)})`;
    case 'and':
    case 'or':
      return `(${n.args.map(grouping).join(n.op === 'and' ? ' AND ' : ' OR ')})`;
    case 'within':
      return `(${grouping(n.scope)} >> ${grouping(n.inner)})`;
  }
}

const rank = (c: Cost) => COSTS.indexOf(c);

/** The selectors a small flow gives (`selector`), and the threshold of the pictures in each. */
const flows = new Map<string, () => string>();
const flowThresholds = new Map<string, number>();
/**
 * The named selectors the profiles in force define, used in queries as @name (dots allowed:
 * @checkout.saveIcon); one of these is over a flow of its name. A threshold applies to image operands
 * inside one that do not give their own.
 */
const defined = ofProfiles(
  'named selector',
  (defs: readonly ProfileDefinition<{ query: string; threshold?: number }>[]) =>
    new Map(defs.flatMap(({ key, parts }) => (parts ? [[key, parts] as const] : []))),
);

/** Every name a query may write after `@`. */
const selectorNames = (): string[] => [...new Set([...flows.keys(), ...defined().keys()])];

/**
 * A named selector's query at this moment: a definition's, or what its small flow returns, free to
 * choose by app, browser or environment. Not cached: it runs each time it is used.
 */
function selectorBody(name: string): string | undefined {
  const own = defined().get(name);
  const s = flows.get(name);
  if (own || !s) return own?.query;
  const q = s();
  if (typeof q !== 'string' || !q.trim())
    throw new PbError('E_INPUT', `the selector flow "${name}" gave no query`, {
      possibleCause:
        "this may be because the flow returned nothing (it returns a query such as 'role=button')",
    });
  return q;
}
/** What a named selector may be called, as a query writes it after `@`. */
export const SELECTOR_NAME = /^[\w.-]+$/;

/** The threshold an image operand uses when the query gives none. */
export function imageThreshold(fromSelector?: number): number {
  return fromSelector ?? 0.9;
}

export function namedSelectors(): Record<string, string> {
  // A selector flow that fails says so where it is used; the list still lists it.
  const body = (k: string) => {
    try {
      return selectorBody(k) ?? '';
    } catch {
      return '';
    }
  };
  return Object.fromEntries(selectorNames().map((k) => [k, body(k)]));
}

/**
 * A named selector as a small flow: selector('checkout.saveIcon', () => $APP is
 * "Shop" ? 'role=button[name="Save"]' : 'image=icons/save.png@0.8'). Used as @checkout.saveIcon.
 */
export function selector(name: string, fn: () => string, opts: { threshold?: number } = {}): () => string {
  if (!SELECTOR_NAME.test(name))
    throw new PbError('E_INPUT', `selector names use letters, digits, ., _ and -: ${name}`);
  flows.set(name, fn);
  if (opts.threshold !== undefined) flowThresholds.set(name, opts.threshold);
  return fn;
}

/** What an operand says. A thing is read as it is: its label is for a message, and worked out for one. */
const srcOf = (n: Extract<Node, { op: 'operand' }>): string => (n.thing === undefined ? n.src : '');

/** Evaluate a query (text or tree) with a backend. */
export function select<N>(backend: Backend<N>, q: string | Node, opts: SelectOptions = {}): Result<N> {
  const tree = typeof q === 'string' ? parseQuery(q) : q;
  const stages: Stage[] = [];
  const warnings: string[] = [];
  const wide = opts.wideLimit ?? 50;
  const stack: string[] = [];
  const thresholds: number[] = [];
  let place: N[] | undefined;
  /** The nodes that are the place, where a part of what is looked for in it may be one of them. */
  let round = new Set<N>();
  const mayBe = (n: Node): boolean =>
    n.op === 'operand'
      ? !!backend.itself?.(srcOf(n), n.thing)
      : (n.op === 'and' || n.op === 'or') && n.args.some(mayBe);

  const costOf = (n: Node): number => {
    if (n.op === 'operand') {
      if (n.thing !== undefined) return rank('dom');
      const named = /^@([\w.-]+)$/.exec(n.src);
      const body = named && selectorBody(named[1]);
      return body ? costOf(parseQuery(body)) : rank(backend.cost(n.src));
    }
    if (n.op === 'not') return costOf(n.arg);
    if (n.op === 'within') return Math.max(costOf(n.scope), costOf(n.inner));
    return Math.max(...n.args.map(costOf));
  };

  const run = (n: Node, scope: N[], underOr: boolean): N[] => {
    const t0 = performance.now();
    let out: N[];
    let engine: string | undefined;
    let dropped: Stage['dropped'];
    let scores: Stage['scores'];
    switch (n.op) {
      case 'operand': {
        const named = n.thing === undefined ? /^@([\w.-]+)$/.exec(n.src) : null;
        if (named) {
          const body = selectorBody(named[1]);
          if (!body)
            throw new PbError('E_INPUT', `unknown named selector @${named[1]}`, {
              candidates: selectorNames().map((k) => `@${k}`),
            });
          if (stack.includes(named[1]))
            throw new PbError('E_INPUT', `named selector cycle: @${[...stack, named[1]].join(' -> @')}`);
          stack.push(named[1]);
          const own = defined().get(named[1]);
          const t = own ? own.threshold : flowThresholds.get(named[1]);
          if (t !== undefined) thresholds.push(t);
          out = run(parseQuery(body), scope, underOr);
          if (t !== undefined) thresholds.pop();
          stack.pop();
          engine = `@${named[1]}`;
          break;
        }
        const r = backend.operand(srcOf(n), scope, { threshold: thresholds.at(-1), place }, n.thing);
        out = r.nodes;
        engine = r.engine;
        if (r.scores?.size)
          scores = [...r.scores]
            .sort((x, y) => y[1] - x[1])
            .slice(0, 8)
            .map(([node, score]) => ({ node: backend.label(node), score: Math.round(score * 1000) / 1000 }));
        if (r.reasons?.size)
          dropped = [...r.reasons].slice(0, 8).map(([node, why]) => ({ node: backend.label(node), why }));
        break;
      }
      case 'not': {
        const minus = new Set(run(n.arg, scope, false));
        out = scope.filter((x) => !minus.has(x));
        if (underOr && out.length > wide)
          warnings.push(
            `"${formatQuery(n)}" under OR adds ${out.length} elements (everything in scope except a few); did you mean AND NOT?`,
          );
        break;
      }
      case 'and': {
        // Cheapest first; each later part only narrows what is left.
        const parts = [...n.args].sort((a, b) => costOf(a) - costOf(b));
        out = scope;
        for (const p of parts) {
          if (!out.length) break;
          out = run(p, out, false);
        }
        break;
      }
      case 'or': {
        const seen = new Set<N>();
        // The place itself answers to the parts that may be it, and to no other.
        const inner = round.size ? scope.filter((x) => !round.has(x)) : scope;
        for (const p of n.args) for (const x of run(p, mayBe(p) ? scope : inner, true)) seen.add(x);
        out = [...seen];
        break;
      }
      case 'within': {
        const outer = run(n.scope, scope, false);
        const inner = backend.inside(outer);
        const allowed = new Set(scope);
        const around = { place, round };
        place = inner;
        round = new Set(mayBe(n.inner) ? outer : []);
        out = run(
          n.inner,
          [...new Set([...round, ...inner])].filter((x) => allowed.has(x)),
          false,
        );
        ({ place, round } = around);
        break;
      }
    }
    out = [...new Set(out)].sort((a, b) => backend.order(a) - backend.order(b));
    const ms = performance.now() - t0;
    if (n.op === 'operand' && ms > 2000)
      warnings.push(
        `"${n.src}" took ${Math.round(ms)} ms; picture operands are slow, so narrow the scope first`,
      );
    stages.push({
      get part() {
        return formatQuery(n);
      },
      op: n.op,
      ...(engine ? { engine } : {}),
      in: scope.length,
      out: out.length,
      ms: Math.round((performance.now() - t0) * 10) / 10,
      ...(dropped?.length ? { dropped } : {}),
      ...(scores?.length ? { scores } : {}),
    });
    return out;
  };

  const nodes = run(tree, backend.all(), false);
  return {
    nodes,
    // What was asked, in words, for who explains it.
    get query() {
      return typeof q === 'string' ? q : formatQuery(tree);
    },
    get parsed() {
      return grouping(tree);
    },
    stages,
    warnings,
  };
}

/** Exactly one node, or a clear error naming the count and the first candidates. */
export function selectOne<N>(backend: Backend<N>, q: string, opts: SelectOptions = {}): N {
  const r = select(backend, q, opts);
  if (r.nodes.length === 1) return r.nodes[0];
  if (!r.nodes.length) throw new PbError('E_NOT_FOUND', `nothing matches ${q}`);
  throw new PbError('E_AMBIGUOUS', `${r.nodes.length} elements match ${q}`, {
    possibleCause: 'this may be because nothing in the query tells them apart (AND, an ordinal or >> would)',
    candidates: r.nodes.slice(0, 8).map((n) => backend.label(n)),
  });
}

/** Text explanation, one line per stage, innermost first. */
export function explainText<N>(r: Result<N>): string {
  const lines = [`query: ${r.query}`, `read as: ${r.parsed}`];
  for (const s of r.stages) {
    lines.push(
      `${s.in} -> ${s.out}  ${s.part}${s.engine ? `  [${s.engine}]` : ''}  ${s.ms}ms`,
      ...(s.scores ?? []).map((d) => `    score ${d.score} ${d.node}`),
      ...(s.dropped ?? []).map((d) => `    dropped ${d.node}: ${d.why}`),
    );
  }
  for (const w of r.warnings) lines.push(`warning: ${w}`);
  return lines.join('\n');
}
