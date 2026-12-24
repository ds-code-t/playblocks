// XPath subset over the canonical tree: absolute and relative paths, //, *, .,
// .., element names, predicates with positions, last(), position(), @attr,
// text(), ., =, !=, and, or, not(), contains(), starts-with(), normalize-space(),
// and unions with |. Results are elements in document order. What it reads means what a browser means by
// it: `//` is the children of each thing inside, so a place is counted in each parent, over the elements the
// page wrote there (`written.ts`), and a set of attributes, texts or elements compares by any of its members,
// so one with none compares with nothing. A path from the root starts at the tab's page and at each frame's.
import { PbError } from '../registry/index.ts';
import { Begun, tagOf, type Written, writtenOf } from './written.ts';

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

/** One step of a path; `inside`: it stands after `//`, so it is taken from everything inside too. */
type Step = { axis: 'child' | 'self' | 'parent'; inside: boolean; test: string; preds: Expr[] };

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
      const rest = this.peek()?.t === '/' || this.peek()?.t === '//' ? this.steps(true) : [];
      return { k: 'path', abs: false, steps: rest, group, preds };
    }
    const abs = this.peek()?.t === '/' || this.peek()?.t === '//';
    return { k: 'path', abs, steps: this.steps(abs) };
  }
  /** The steps of a path; `led`: a slash stands in front of the first. */
  steps(led: boolean): Step[] {
    const steps: Step[] = [];
    let inside = led && this.toks[this.i++].t === '//';
    for (;;) {
      steps.push(this.step(inside));
      const t = this.peek()?.t;
      if (t !== '/' && t !== '//') return steps;
      this.i++;
      inside = t === '//';
    }
  }
  step(inside: boolean): Step {
    if (this.eat('..')) return { axis: 'parent', inside, test: '*', preds: [] };
    if (this.eat('.')) return { axis: 'self', inside, test: '*', preds: [] };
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
    return { axis: 'child', inside, test, preds };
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
      return { k: 'attr', name: n?.t === '*' ? '*' : n!.v! };
    }
    if (tk.t === '.' && !this.peek(1)?.t.startsWith('/')) {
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
      if (!Object.hasOwn(FUNCTIONS, tk.v!)) throw new PbError('E_INPUT', `XPath: there is no ${tk.v}() here`);
      return { k: 'fn', name: tk.v!, args };
    }
    return this.pathExpr();
  }
}

function parseXPath(src: string): Expr {
  try {
    const p = new Parser(tokenize(src));
    const e = p.union();
    if (p.i < p.toks.length)
      throw new PbError('E_INPUT', `XPath: unexpected "${p.peek()?.v ?? p.peek()?.t}"`);
    return e;
  } catch (e) {
    if (!(e instanceof PbError)) throw e;
    throw new PbError('E_INPUT', e.message, {
      possibleCause: `it may be written with more of XPath than is read by itself, such as an axis (following-sibling::) or a function (count()): xpath3=${src} reads all of it`,
    });
  }
}

/** Whether an expression names a place among the things it is asked of. */
const namesPlace = (e: Expr): boolean =>
  e.k === 'bin'
    ? namesPlace(e.a) || namesPlace(e.b)
    : e.k === 'fn' && (/^(?:last|position)$/.test(e.name) || e.args.some(namesPlace));
/** The same of a predicate, where a number alone is a place. */
const asksPlace = (e: Expr): boolean =>
  e.k === 'num' || (e.k === 'fn' && e.name === 'string-length') || namesPlace(e);

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
/** A member of a set: an element, or the text of an attribute or of a piece of text; of a long one how it begins, on a page that was kept. */
type Member = Element | string | Begun;
type Val = string | number | boolean | Member[];

const textOf = (m: Member): string =>
  typeof m === 'string' ? m : m instanceof Begun ? m.whole() : (m.textContent ?? '');

function str(v: Val): string {
  if (Array.isArray(v)) return v.length ? textOf(v[0]) : '';
  return String(v);
}

function truthy(v: Val): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'string') return v.length > 0;
  return !!v;
}

/** Whether two values are the same, or not the same, as `=` and `!=` ask it. */
function compares(op: string, a: Val, b: Val): boolean {
  const holds = (same: boolean) => same === (op === '=');
  if (typeof a === 'boolean' || typeof b === 'boolean') return holds(truthy(a) === truthy(b));
  const asNumber = typeof a === 'number' || typeof b === 'number';
  // An empty text is no number, where JavaScript makes it 0.
  const plain = (v: string | number) =>
    asNumber && String(v).trim() ? Number(v) : asNumber ? Number.NaN : v;
  const each = (v: Val) =>
    Array.isArray(v) ? v.map((m) => (m instanceof Begun ? m : textOf(m))) : [v as string | number];
  let untold: Begun | undefined;
  for (const x of each(a))
    for (const y of each(b)) {
      const [begun, with_] = x instanceof Begun ? [x, y] : y instanceof Begun ? [y, x] : [];
      const same = !begun
        ? plain(x as string | number) === plain(y as string | number)
        : typeof with_ === 'string' && !asNumber
          ? begun.tells('=', with_)
          : undefined;
      if (same === undefined) untold ??= begun;
      else if (holds(same)) return true;
    }
  // Any of them would do, so what is not told of one matters where no other does.
  return untold ? untold.untold() : false;
}

/** Whether a text has some words in it (`*=`), or in front (`^=`), which the beginning of a long one may tell. */
function says(v: Val, how: '*=' | '^=', words: string): boolean {
  const first = Array.isArray(v) ? v[0] : v;
  if (first instanceof Begun) return !words || first.is(how, words);
  return how === '^=' ? str(v).startsWith(words) : str(v).includes(words);
}

/** The attributes of an element the page wrote. */
const written = (el: Element, page: Written): Member[] =>
  [...el.attributes].filter((a) => !a.name.startsWith('data-pb-')).map((a) => page.asked(el, a.name) ?? '');

/** A kept page, and how it was written. */
interface Page {
  doc: Document;
  page: Written;
}

interface Ctx {
  el: Element;
  pos: number;
  size: number;
}

/** Elements whose finding is no matter to who asks for them. */
type Spare = (el: Element) => boolean;
/** Those the markup leaves out: no line ever finds one. */
const leftOut =
  ({ page }: Page): Spare =>
  (el) =>
    page.isLeftOut(el);

/** The functions it reads, each given what its arguments come to, and whether they hold: the words of the element where it has none. */
const FUNCTIONS: Record<string, (c: Ctx, arg: (i: number) => Val, holds: (i: number) => boolean) => Val> = {
  last: (c) => c.size,
  position: (c) => c.pos,
  contains: (_c, arg) => says(arg(0), '*=', str(arg(1))),
  'starts-with': (_c, arg) => says(arg(0), '^=', str(arg(1))),
  'normalize-space': (_c, arg) => norm(str(arg(0))),
  'string-length': (_c, arg) => str(arg(0)).length,
  not: (_c, _arg, holds) => !holds(0),
  string: (_c, arg) => str(arg(0)),
};

function evalExpr(e: Expr, c: Ctx, root: Page): Val {
  switch (e.k) {
    case 'str':
      return e.v;
    case 'num':
      return e.v;
    case 'self':
      return c.el.textContent ?? '';
    case 'text':
      return [...c.el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '');
    case 'attr': {
      if (e.name === '*') return written(c.el, root.page);
      // A drawing's names are asked as they are written (`viewBox`), any other's in small letters.
      const has = root.page.asked(c.el, c.el.hasAttribute(e.name) ? e.name : e.name.toLowerCase());
      return has === null ? [] : [has];
    }
    case 'path':
    case 'union':
      return evalNodes(e, [c.el], root);
    case 'bin': {
      if (e.op === 'and') return holds(e.a, c, root) && holds(e.b, c, root);
      if (e.op === 'or') return holds(e.a, c, root) || holds(e.b, c, root);
      return compares(e.op, evalExpr(e.a, c, root), evalExpr(e.b, c, root));
    }
    case 'fn': {
      const at = (i: number): Expr => e.args[i] ?? { k: 'self' };
      return FUNCTIONS[e.name](
        c,
        (i) => evalExpr(at(i), c, root),
        (i) => holds(at(i), c, root),
      );
    }
  }
}

/**
 * Whether an expression holds. A path does by any element it finds, so what is not told of one the markup leaves
 * out stops the line only where it finds no other.
 */
function holds(e: Expr, c: Ctx, root: Page): boolean {
  if (e.k !== 'path' && e.k !== 'union') return truthy(evalExpr(e, c, root));
  try {
    return evalNodes(e, [c.el], root).length > 0;
  } catch (untold) {
    if (evalNodes(e, [c.el], root, leftOut(root)).length) return true;
    throw untold;
  }
}

/** Those that each predicate in its turn holds for; a `spare` one is asked nothing once no place hangs on it. */
function applyPreds(list: Element[], preds: Expr[], root: Page, spare?: Spare): Element[] {
  let cur = list;
  const placed = spare ? preds.findLastIndex(asksPlace) : preds.length;
  for (const [k, p] of preds.entries()) {
    if (spare && k === placed + 1) cur = cur.filter((el) => !spare(el));
    const { length: size } = cur;
    cur = cur.filter((el, i) => {
      const c = { el, pos: i + 1, size };
      const v = asksPlace(p) ? evalExpr(p, c, root) : holds(p, c, root);
      return typeof v === 'number' ? v === c.pos : truthy(v);
    });
  }
  return cur;
}

/** All that stands in a thing, in the order it was written in. */
const insideOf = (n: Element | Document, { page }: Page): Element[] =>
  n.nodeType === 9
    ? [...(n as Document).children].flatMap((c) => [c, ...page.inside(c)])
    : [...page.inside(n as Element)];

/** The place of each element of a page, in its order; worked out once, when it is first asked for. */
const orders = new WeakMap<Document, Map<Element, number>>();
function inOrder(found: Set<Element>, root: Page): Element[] {
  if (found.size < 2) return [...found];
  let order = orders.get(root.doc);
  if (!order || [...found].some((el) => !order?.has(el)))
    orders.set(root.doc, (order = new Map(insideOf(root.doc, root).map((el, i) => [el, i]))));
  const at = order;
  return [...found].sort((a, b) => at.get(a)! - at.get(b)!);
}

/** Things and everything inside them, each once. */
function withInside(nodes: Iterable<Element | Document>, root: Page): Set<Element | Document> {
  const all = new Set<Element | Document>();
  for (const n of nodes) {
    if (all.has(n)) continue;
    all.add(n);
    for (const c of insideOf(n, root)) all.add(c);
  }
  return all;
}

function selectPath(
  { group, preds = [], abs, steps }: Extract<Expr, { k: 'path' }>,
  ctx: Element[],
  root: Page,
  spare?: Spare,
): Element[] {
  /** Those that are spare in front of a step: from one that is left out the steps go to none that is not, but up, or through a slot. */
  const spareAt = (step: number): Spare | undefined => {
    const rest = steps.slice(step);
    if (!spare || !rest.length) return spare;
    return rest.some((s) => s.axis === 'parent') ? undefined : (el) => spare(el) && el.localName !== 'slot';
  };
  let cur: Iterable<Element | Document> = group
    ? applyPreds(
        evalNodes(group, ctx, root, preds.some(asksPlace) ? undefined : spareAt(0)),
        preds,
        root,
        spareAt(0),
      )
    : abs
      ? [root.doc]
      : ctx;
  for (const [k, s] of steps.entries()) {
    // `//` is every thing inside and the thing itself, and the step is taken from each of them.
    const from = s.inside ? withInside(cur, root) : cur;
    if (s.axis === 'self') {
      cur = from;
      continue;
    }
    const next = new Set<Element | Document>();
    const spared = spareAt(k + 1);
    for (const n of from) {
      if (s.axis === 'parent') {
        // From inside, the parent of a text counts too: a thing with words in it is one.
        if (s.inside && n.firstChild) next.add(n);
        const up = (n.nodeType === 1 && root.page.writtenIn(n as Element)) || n.parentNode;
        if (up) next.add(up as Element | Document);
        continue;
      }
      const take = (list: readonly Element[], here?: ReadonlySet<Element>) => {
        const kids = list.filter((c) => s.test === '*' || tagOf(c) === s.test);
        for (const c of applyPreds(kids, s.preds, root, spared)) if (!here || here.has(c)) next.add(c);
      };
      const { page } = root;
      if (n.nodeType !== 1) {
        for (const top of page.roots) take([top]);
        continue;
      }
      for (const list of page.lists(n as Element)) take(list);
      // What a slot shows here has its place among those it was written with.
      const shown = page.given(n as Element);
      for (const list of new Set(shown.map((c) => page.beside(c)))) take(list, new Set(shown));
    }
    cur = next;
  }
  // The page itself is above every element, and is none.
  return inOrder(new Set([...cur].filter((n): n is Element => n.nodeType === 1)), root);
}

function evalNodes(e: Expr, ctx: Element[], root: Page, spare?: Spare): Element[] {
  if (e.k === 'union') return inOrder(new Set(e.parts.flatMap((p) => evalNodes(p, ctx, root, spare))), root);
  if (e.k !== 'path') throw new PbError('E_INPUT', 'XPath: the expression does not select elements');
  return selectPath(e, ctx, root, spare);
}

/** Evaluate an XPath against a document; elements in document order, none that the markup leaves out. */
export function xpath(doc: Document, src: string, context?: Element): Element[] {
  const root: Page = { doc, page: writtenOf(doc) };
  const found = evalNodes(parseXPath(src), [context ?? doc.documentElement], root, leftOut(root));
  return found.filter((el) => !root.page.isLeftOut(el));
}
