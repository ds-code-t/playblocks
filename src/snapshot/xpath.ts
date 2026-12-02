// XPath subset over the canonical tree: absolute and relative paths, //, *, .,
// .., element names, predicates with positions, last(), position(), @attr,
// text(), ., =, !=, and, or, not(), contains(), starts-with(), normalize-space(),
// and unions with |. Results are elements in document order.
import { PbError } from '../registry/index.ts';

type Tok = { t: string; v?: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const re =
    /\s*(\/\/|\/|\(|\)|\[|\]|@|,|\||!=|=|\.\.|\.|\*|"[^"]*"|'[^']*'|\d+(?:\.\d+)?|[A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)/y;
  let i = 0;
  while (i < src.length) {
    if (/^\s+$/.test(src.slice(i))) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new PbError('E_INPUT', `XPath: cannot read "${src.slice(i)}"`);
    const s = m[1];
    if (/^["']/.test(s)) out.push({ t: 'str', v: s.slice(1, -1) });
    else if (/^\d/.test(s)) out.push({ t: 'num', v: s });
    else if (/^[A-Za-z_]/.test(s)) out.push({ t: 'name', v: s });
    else out.push({ t: s });
    i = re.lastIndex;
  }
  return out;
}

type Expr =
  | { k: 'path'; abs: boolean; steps: Step[]; group?: Expr; preds?: Expr[] }
  | { k: 'union'; parts: Expr[] }
  | { k: 'str'; v: string }
  | { k: 'num'; v: number }
  | { k: 'attr'; name: string }
  | { k: 'text' }
  | { k: 'self' }
  | { k: 'fn'; name: string; args: Expr[] }
  | { k: 'bin'; op: string; a: Expr; b: Expr };

type Step = { axis: 'child' | 'desc' | 'self' | 'parent'; test: string; preds: Expr[] };

class Parser {
  i = 0;
  readonly toks: Tok[];
  constructor(toks: Tok[]) {
    this.toks = toks;
  }
  peek(o = 0): Tok | undefined {
    return this.toks[this.i + o];
  }
  eat(t: string): boolean {
    if (this.peek()?.t === t) {
      this.i++;
      return true;
    }
    return false;
  }
  need(t: string): void {
    if (!this.eat(t)) throw new PbError('E_INPUT', `XPath: expected "${t}"`);
  }
  union(): Expr {
    const parts = [this.pathExpr()];
    while (this.eat('|')) parts.push(this.pathExpr());
    return parts.length === 1 ? parts[0] : { k: 'union', parts };
  }
  pathExpr(): Expr {
    if (this.peek()?.t === '(') {
      this.i++;
      const group = this.union();
      this.need(')');
      const preds: Expr[] = [];
      while (this.eat('[')) {
        preds.push(this.or());
        this.need(']');
      }
      const rest = this.peek()?.t === '/' || this.peek()?.t === '//' ? this.steps(false) : [];
      return { k: 'path', abs: false, steps: rest, group, preds };
    }
    const abs = this.peek()?.t === '/' || this.peek()?.t === '//';
    return { k: 'path', abs, steps: this.steps(abs) };
  }
  steps(abs: boolean): Step[] {
    const steps: Step[] = [];
    let axis: Step['axis'] = 'child';
    if (abs) axis = this.toks[this.i++].t === '//' ? 'desc' : 'child';
    for (;;) {
      steps.push(this.step(axis));
      const t = this.peek()?.t;
      if (t === '/' || t === '//') {
        this.i++;
        axis = t === '//' ? 'desc' : 'child';
      } else break;
    }
    return steps;
  }
  step(axis: Step['axis']): Step {
    if (this.eat('..')) return { axis: 'parent', test: '*', preds: [] };
    if (this.eat('.'))
      return { axis: axis === 'desc' ? 'desc' : 'self', test: axis === 'desc' ? '*' : '*', preds: [] };
    let test = '*';
    if (!this.eat('*')) {
      const n = this.peek();
      if (n?.t !== 'name') throw new PbError('E_INPUT', 'XPath: expected an element name');
      test = n.v!.toLowerCase();
      this.i++;
    }
    const preds: Expr[] = [];
    while (this.eat('[')) {
      preds.push(this.or());
      this.need(']');
    }
    return { axis, test, preds };
  }
  or(): Expr {
    let a = this.and();
    while (this.peek()?.t === 'name' && this.peek()?.v === 'or') {
      this.i++;
      a = { k: 'bin', op: 'or', a, b: this.and() };
    }
    return a;
  }
  and(): Expr {
    let a = this.cmp();
    while (this.peek()?.t === 'name' && this.peek()?.v === 'and') {
      this.i++;
      a = { k: 'bin', op: 'and', a, b: this.cmp() };
    }
    return a;
  }
  cmp(): Expr {
    const a = this.value();
    const t = this.peek()?.t;
    if (t === '=' || t === '!=') {
      this.i++;
      return { k: 'bin', op: t, a, b: this.value() };
    }
    return a;
  }
  value(): Expr {
    const tk = this.peek();
    if (!tk) throw new PbError('E_INPUT', 'XPath: unexpected end');
    if (tk.t === 'str') {
      this.i++;
      return { k: 'str', v: tk.v! };
    }
    if (tk.t === 'num') {
      this.i++;
      return { k: 'num', v: Number(tk.v) };
    }
    if (tk.t === '@') {
      this.i++;
      const n = this.peek();
      this.i++;
      return { k: 'attr', name: n?.t === '*' ? '*' : n!.v!.toLowerCase() };
    }
    if (tk.t === '.' && this.peek(1)?.t !== '/') {
      this.i++;
      return { k: 'self' };
    }
    if (tk.t === '(') {
      this.i++;
      const e = this.or();
      this.need(')');
      return e;
    }
    if (tk.t === 'name' && this.peek(1)?.t === '(') {
      this.i += 2;
      const args: Expr[] = [];
      if (!this.eat(')')) {
        do args.push(this.or());
        while (this.eat(','));
        this.need(')');
      }
      if (tk.v === 'text') return { k: 'text' };
      return { k: 'fn', name: tk.v!, args };
    }
    return this.pathExpr();
  }
}

export function parseXPath(src: string): Expr {
  const p = new Parser(tokenize(src));
  const e = p.union();
  if (p.i < p.toks.length) throw new PbError('E_INPUT', `XPath: unexpected "${p.peek()?.v ?? p.peek()?.t}"`);
  return e;
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const ownText = (el: Element) =>
  [...el.childNodes]
    .filter((n) => n.nodeType === 3)
    .map((n) => n.textContent)
    .join('');

type Val = string | number | boolean | Element[];

function str(v: Val): string {
  if (Array.isArray(v)) return v.length ? (v[0].textContent ?? '') : '';
  return String(v);
}

function truthy(v: Val): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'string') return v.length > 0;
  return !!v;
}

interface Ctx {
  el: Element;
  pos: number;
  size: number;
}

function evalExpr(e: Expr, c: Ctx, root: Document): Val {
  switch (e.k) {
    case 'str':
      return e.v;
    case 'num':
      return e.v;
    case 'self':
      return c.el.textContent ?? '';
    case 'text':
      return ownText(c.el);
    case 'attr':
      return c.el.getAttribute(e.name) ?? (c.el.hasAttribute(e.name) ? '' : false);
    case 'path':
      return selectPath(e, [c.el], root);
    case 'union':
      return evalNodes(e, [c.el], root);
    case 'bin': {
      if (e.op === 'and') return truthy(evalExpr(e.a, c, root)) && truthy(evalExpr(e.b, c, root));
      if (e.op === 'or') return truthy(evalExpr(e.a, c, root)) || truthy(evalExpr(e.b, c, root));
      const a = evalExpr(e.a, c, root);
      const b = evalExpr(e.b, c, root);
      if (a === false || b === false) return e.op === '!=';
      const eq =
        typeof a === 'number' || typeof b === 'number'
          ? Number(str(a)) === Number(str(b))
          : Array.isArray(a)
            ? a.some((x) => (x.textContent ?? '') === str(b))
            : str(a) === str(b);
      return e.op === '=' ? eq : !eq;
    }
    case 'fn': {
      const arg = (i: number) => (e.args[i] ? str(evalExpr(e.args[i], c, root)) : (c.el.textContent ?? ''));
      switch (e.name) {
        case 'last':
          return c.size;
        case 'position':
          return c.pos;
        case 'contains':
          return arg(0).includes(arg(1));
        case 'starts-with':
          return arg(0).startsWith(arg(1));
        case 'normalize-space':
          return norm(arg(0));
        case 'string-length':
          return arg(0).length;
        case 'not':
          return !truthy(evalExpr(e.args[0], c, root));
        case 'string':
          return arg(0);
        default:
          throw new PbError('E_INPUT', `XPath: function ${e.name}() is not supported`);
      }
    }
  }
}

function applyPreds(list: Element[], preds: Expr[], root: Document): Element[] {
  let cur = list;
  for (const p of preds) {
    cur = cur.filter((el, i) => {
      const v = evalExpr(p, { el, pos: i + 1, size: cur.length }, root);
      return typeof v === 'number' ? v === i + 1 : truthy(v);
    });
  }
  return cur;
}

function descendants(el: Element | Document, out: Element[] = []): Element[] {
  for (const c of (el as Element).children) {
    out.push(c);
    descendants(c, out);
  }
  return out;
}

function selectPath(e: Extract<Expr, { k: 'path' }>, ctx: Element[], root: Document): Element[] {
  let cur: (Element | Document)[] = e.group
    ? applyPreds(evalNodes(e.group, ctx as Element[], root), e.preds ?? [], root)
    : e.abs
      ? [root]
      : ctx;
  for (const s of e.steps) {
    const next = new Set<Element>();
    for (const n of cur) {
      let cands: Element[];
      if (s.axis === 'self') cands = n instanceof Object && 'tagName' in n ? [n as Element] : [];
      else if (s.axis === 'parent')
        cands = (n as Element).parentElement ? [(n as Element).parentElement!] : [];
      else if (s.axis === 'child') cands = [...(n as Element).children];
      else cands = descendants(n);
      cands = cands.filter((c) => s.test === '*' || c.tagName.toLowerCase() === s.test);
      // Predicates apply per context node (so //li[1] is each list's first item).
      for (const c of applyPreds(cands, s.preds, root)) next.add(c);
    }
    cur = [...next];
  }
  return cur as Element[];
}

function evalNodes(e: Expr, ctx: Element[], root: Document): Element[] {
  if (e.k === 'union') {
    const all = new Set<Element>();
    for (const p of e.parts) for (const el of evalNodes(p, ctx, root)) all.add(el);
    return [...all];
  }
  if (e.k !== 'path') throw new PbError('E_INPUT', 'XPath: the expression does not select elements');
  return selectPath(e, ctx, root);
}

/** Evaluate an XPath against a document; elements in document order. */
export function xpath(doc: Document, src: string, context?: Element): Element[] {
  const found = new Set(evalNodes(parseXPath(src), [context ?? doc.documentElement], doc));
  return descendants(doc).filter((el) => found.has(el));
}
