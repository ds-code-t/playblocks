// Query evaluation over node sets. The module knows nothing about pages, snapshots or desktop
// trees: a backend supplies the nodes and runs each operand. Every part yields a node set;
// AND keeps the overlap, OR adds, NOT removes from the current scope, >> searches inside.
import { PbError } from '../registry/index.ts';
import { formatQuery, type Node, parseQuery } from './parse.ts';

/** Cost classes, cheapest first. Inside an AND, cheaper operands run first. */
const COSTS = ['index', 'dom', 'style', 'box', 'pixels', 'ocr'] as const;
export type Cost = (typeof COSTS)[number];

export interface Backend<N> {
  /** Every node the query may see (the starting scope). */
  all(): N[];
  /** Nodes inside any of these nodes (not the nodes themselves). */
  inside(nodes: N[]): N[];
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

const selectors = new Map<string, string | (() => string)>();

/**
 * A named selector's query at this moment: a fixed query, or a small flow that returns one, free to
 * choose by app, browser or environment. Not cached: it runs each time it is used.
 */
function selectorBody(name: string): string | undefined {
  const s = selectors.get(name);
  if (typeof s !== 'function') return s;
  const q = s();
  if (typeof q !== 'string' || !q.trim())
    throw new PbError('E_INPUT', `the selector flow "${name}" gave no query`, {
      possibleCause:
        "this may be because the flow returned nothing (it returns a query such as 'role=button')",
    });
  return q;
}
const selectorThresholds = new Map<string, number>();
let projectThreshold: number | undefined;

/** The project-wide image threshold (0..1); a query or a named selector can set its own. */
export function setImageThreshold(t: number | undefined): void {
  if (t !== undefined && !(t > 0 && t <= 1))
    throw new PbError('E_INPUT', 'an image threshold is between 0 and 1');
  projectThreshold = t;
}

/** The threshold an image operand uses when the query gives none. */
export function imageThreshold(fromSelector?: number): number {
  return fromSelector ?? projectThreshold ?? 0.9;
}

/**
 * Register a named selector, used in queries as @Name (dots allowed: @checkout.saveIcon).
 * A threshold applies to image operands inside it that do not give their own.
 */
export function registerSelector(name: string, query: string, opts: { threshold?: number } = {}): void {
  if (!/^[\w.-]+$/.test(name))
    throw new PbError('E_INPUT', `selector names use letters, digits, ., _ and -: ${name}`);
  parseQuery(query); // fail early on bad syntax
  selectors.set(name, query);
  if (opts.threshold !== undefined) selectorThresholds.set(name, opts.threshold);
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
  return Object.fromEntries([...selectors.keys()].map((k) => [k, body(k)]));
}

/**
 * A named selector as a small flow: selector('checkout.saveIcon', () => $APP is
 * "Shop" ? 'role=button[name="Save"]' : 'image=icons/save.png@0.8'). Used as @checkout.saveIcon.
 */
export function selector(name: string, fn: () => string, opts: { threshold?: number } = {}): () => string {
  if (!/^[\w.-]+$/.test(name))
    throw new PbError('E_INPUT', `selector names use letters, digits, ., _ and -: ${name}`);
  selectors.set(name, fn);
  if (opts.threshold !== undefined) selectorThresholds.set(name, opts.threshold);
  return fn;
}

/** Evaluate a query (text or tree) with a backend. */
export function select<N>(backend: Backend<N>, q: string | Node, opts: SelectOptions = {}): Result<N> {
  const tree = typeof q === 'string' ? parseQuery(q) : q;
  const stages: Stage[] = [];
  const warnings: string[] = [];
  const wide = opts.wideLimit ?? 50;
  const stack: string[] = [];
  const thresholds: number[] = [];
  let place: N[] | undefined;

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
              candidates: [...selectors.keys()].map((k) => `@${k}`),
            });
          if (stack.includes(named[1]))
            throw new PbError('E_INPUT', `named selector cycle: @${[...stack, named[1]].join(' -> @')}`);
          stack.push(named[1]);
          const t = selectorThresholds.get(named[1]);
          if (t !== undefined) thresholds.push(t);
          out = run(parseQuery(body), scope, underOr);
          if (t !== undefined) thresholds.pop();
          stack.pop();
          engine = `@${named[1]}`;
          break;
        }
        // A thing is read as it is: its label is for a message, and worked out for one.
        const src = n.thing === undefined ? n.src : '';
        const r = backend.operand(src, scope, { threshold: thresholds.at(-1), place }, n.thing);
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
        for (const p of n.args) for (const x of run(p, scope, true)) seen.add(x);
        out = [...seen];
        break;
      }
      case 'within': {
        const outer = run(n.scope, scope, false);
        const inner = backend.inside(outer);
        const allowed = new Set(scope);
        const around = place;
        place = inner;
        out = run(
          n.inner,
          inner.filter((x) => allowed.has(x)),
          false,
        );
        place = around;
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
