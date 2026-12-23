// Query parsing. A query is operands joined by the words AND, OR, NOT, by >> (search
// inside), and grouped with parentheses. Binding, tightest first: NOT, AND, OR, >>.
//   the "Save" Button AND NOT css=.disabled
//   (role=button OR role=link) AND fg~#d32f2f<12
//   the "Orders" Table >> the last "View" Link
import { PbError } from '../registry/index.ts';

export type Node =
  /**
   * One operand: its text, or a thing its backend reads itself (a description the grammar read),
   * with a label for explanations.
   */
  | { op: 'operand'; src: string; thing?: unknown }
  | { op: 'and' | 'or'; args: Node[] }
  | { op: 'not'; arg: Node }
  | { op: 'within'; scope: Node; inner: Node };

type Tok = { t: 'and' | 'or' | 'not' | 'within' | 'lp' | 'rp' } | { t: 'operand'; src: string };

const WORDS: Record<string, 'and' | 'or' | 'not'> = { AND: 'and', OR: 'or', NOT: 'not' };

/**
 * Split a query into tokens. Operators are the capital words AND, OR, NOT and >>, outside
 * quotes, brackets and parentheses that belong to an operand. A "(" starts a group only where
 * an operand may begin; inside an operand (near(...), xpath=(//a)[1]) parentheses are kept.
 * A backslash makes the next character plain.
 */
export function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let cur = '';
  let depth = 0; // parentheses and brackets inside the current operand
  let quote = '';
  const flush = () => {
    const s = cur.trim();
    if (s) toks.push({ t: 'operand', src: s });
    cur = '';
  };
  const expectOperand = () => {
    if (cur.trim()) return false;
    const last = toks[toks.length - 1];
    return last?.t !== 'operand';
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\\' && i + 1 < src.length) {
      cur += c + src[i + 1];
      i++;
      continue;
    }
    if (quote) {
      cur += c;
      if (c === quote) quote = '';
      continue;
    }
    // A ' opens a quote only where a value starts, so "doesn't" and "O'Brien" stay words.
    if (c === '"' || (c === "'" && /^$|[\s=(,[]$/.test(src[i - 1] ?? ''))) {
      quote = c;
      cur += c;
      continue;
    }
    if (depth > 0) {
      if (c === '(' || c === '[') depth++;
      if (c === ')' || c === ']') depth--;
      cur += c;
      continue;
    }
    if (c === '(' && expectOperand()) {
      toks.push({ t: 'lp' });
      continue;
    }
    if (c === '(' || c === '[') {
      depth++;
      cur += c;
      continue;
    }
    if (c === ')') {
      flush();
      toks.push({ t: 'rp' });
      continue;
    }
    if (c === '>' && src[i + 1] === '>') {
      flush();
      toks.push({ t: 'within' });
      i++;
      continue;
    }
    if (/\s/.test(c) || !cur) {
      // A capital operator word stands alone: after a space, or where an operand would begin.
      const start = /\s/.test(c) ? i + 1 : i;
      const m = /^(AND|OR|NOT)(?=\s|\(|$)/.exec(src.slice(start));
      if (m) {
        flush();
        toks.push({ t: WORDS[m[1]] });
        i = start + m[1].length - 1;
        continue;
      }
    }
    cur += c;
  }
  if (quote) throw new PbError('E_INPUT', `unclosed quote in query: ${src}`);
  if (depth) throw new PbError('E_INPUT', `unclosed bracket in query: ${src}`);
  flush();
  return toks;
}

/** Parse a query into a tree. Errors name the position and what was expected. */
export function parseQuery(src: string): Node {
  const toks = tokenize(src);
  if (!toks.length) throw new PbError('E_INPUT', 'empty query');
  // "(//li)[2]" is one XPath, not a group: no operators, and the group would lose its "[2]".
  const t0 = src.trim();
  if (/^\(+\s*\//.test(t0) && toks.every((t) => t.t === 'operand' || t.t === 'lp' || t.t === 'rp'))
    return { op: 'operand', src: t0 };
  let i = 0;
  const peek = () => toks[i];
  const fail = (what: string): never => {
    throw new PbError('E_INPUT', `query: expected ${what} at token ${i + 1} in: ${src}`);
  };
  // within := or (>> or)*
  const within = (): Node => {
    let left = or();
    while (peek()?.t === 'within') {
      i++;
      left = { op: 'within', scope: left, inner: or() };
    }
    return left;
  };
  const or = (): Node => {
    const args = [and()];
    while (peek()?.t === 'or') {
      i++;
      args.push(and());
    }
    return args.length === 1 ? args[0] : { op: 'or', args };
  };
  const and = (): Node => {
    const args = [not()];
    while (peek()?.t === 'and') {
      i++;
      args.push(not());
    }
    return args.length === 1 ? args[0] : { op: 'and', args };
  };
  const not = (): Node => {
    if (peek()?.t === 'not') {
      i++;
      return { op: 'not', arg: not() };
    }
    return atom();
  };
  const atom = (): Node => {
    const t = peek();
    if (!t) return fail('an operand');
    if (t.t === 'lp') {
      i++;
      const n = within();
      if (peek()?.t !== 'rp') fail('")"');
      i++;
      return n;
    }
    if (t.t === 'operand') {
      i++;
      return { op: 'operand', src: t.src };
    }
    return fail('an operand');
  };
  const n = within();
  if (i < toks.length) fail('AND, OR, >> or the end');
  return n;
}

/** Write a tree back as text, with parentheses only where binding needs them. */
export function formatQuery(n: Node, parent = 0): string {
  // binding strength: within 1, or 2, and 3, not 4, operand 5
  const wrap = (s: string, own: number) => (own < parent ? `(${s})` : s);
  switch (n.op) {
    case 'operand':
      return n.src;
    case 'not':
      return wrap(`NOT ${formatQuery(n.arg, 4)}`, 4);
    case 'and':
      return wrap(n.args.map((a) => formatQuery(a, 4)).join(' AND '), 3);
    case 'or':
      return wrap(n.args.map((a) => formatQuery(a, 3)).join(' OR '), 2);
    case 'within':
      return wrap(`${formatQuery(n.scope, 1)} >> ${formatQuery(n.inner, 2)}`, 1);
  }
}
