// Expressions inside {{ }} (data-model decisions 3, 4, 10, 14, 15, 17).
//
//   {{users.admin.name}}                      a key, looked up through the layers
//   {{data:users.admin.name}}  {{run,data:x}} pinned to one layer, or a custom list of layers
//   {{file:apps/crm.yaml#prod.url}}            a file by its path from the data root
//   {{env:HOME}} {{secret:API_KEY}}           a source
//   {{orderId | all}} {{orderId[0]}}          history picks; a pipe passes the left side first
//   {{firstNonEmpty(user.name, "Guest")}}      functions take values, which nest
//   "text", 42, 4.2, true, false, null, [a, b], {name: "x"}   literal values
//
// A backslash makes the next character plain: \| \} \. \, \: in keys, \" or \' in quoted text.
import { PbError } from '../registry/index.ts';

export type Expr =
  | { t: 'lit'; v: unknown }
  | { t: 'list'; items: Expr[] }
  | { t: 'obj'; entries: [string, Expr][] }
  | { t: 'call'; name: string; args: Expr[]; piped?: boolean }
  | { t: 'ref'; layers?: string[]; source?: string; key: string; path: (string | number)[] };

/** Layers a reference can be pinned to (decisions 3 and 4). */
/** Layers a reference can be pinned to; `data` is the data tree (file: is a file path, not a layer). */
export const LAYERS = ['override', 'step', 'test', 'run', 'steps', 'data'] as const;
export type Layer = (typeof LAYERS)[number];

class Reader {
  i = 0;
  readonly s: string;
  constructor(s: string) {
    this.s = s;
  }
  peek(): string {
    return this.s[this.i] ?? '';
  }
  ws(): void {
    while (/\s/.test(this.peek())) this.i++;
  }
  eat(c: string): boolean {
    this.ws();
    if (this.s.startsWith(c, this.i)) {
      this.i += c.length;
      return true;
    }
    return false;
  }
  fail(what: string): never {
    throw new PbError('E_TEMPLATE', `in {{${this.s}}}: expected ${what} at position ${this.i + 1}`);
  }
}

function quoted(r: Reader): string {
  const q = r.peek();
  r.i++;
  let out = '';
  while (r.i < r.s.length) {
    const c = r.s[r.i++];
    if (c === '\\') {
      if (r.i >= r.s.length) r.fail('a character after the backslash');
      out += r.s[r.i++];
      continue;
    }
    if (c === q) return out;
    out += c;
  }
  return r.fail(`the closing ${q}`);
}

/** A name part: letters, digits, _, -, $, #, @ and any escaped character. */
function name(r: Reader, allowDot = false): string {
  let out = '';
  while (r.i < r.s.length) {
    const c = r.s[r.i];
    if (c === '\\') {
      if (r.i + 1 >= r.s.length) r.fail('a character after the backslash');
      out += r.s[r.i + 1];
      r.i += 2;
      continue;
    }
    if (/[\p{L}\p{N}_$#@-]/u.test(c) || (allowDot && c === '.')) {
      out += c;
      r.i++;
      continue;
    }
    break;
  }
  return out;
}

function primary(r: Reader): Expr {
  r.ws();
  const c = r.peek();
  if (c === '"' || c === "'") return { t: 'lit', v: quoted(r) };
  if (/[-\d]/.test(c) && /^-?\d/.test(r.s.slice(r.i))) {
    const m = /^-?\d+(?:\.\d+)?/.exec(r.s.slice(r.i))!;
    r.i += m[0].length;
    return { t: 'lit', v: Number(m[0]) };
  }
  if (r.eat('[')) {
    const items: Expr[] = [];
    if (!r.eat(']')) {
      do items.push(pipe(r));
      while (r.eat(','));
      if (!r.eat(']')) r.fail('"]"');
    }
    return { t: 'list', items };
  }
  if (r.eat('{')) {
    const entries: [string, Expr][] = [];
    if (!r.eat('}')) {
      do {
        r.ws();
        const k = r.peek() === '"' || r.peek() === "'" ? quoted(r) : name(r);
        if (!k) r.fail('a field name');
        if (!r.eat(':')) r.fail('":"');
        entries.push([k, pipe(r)]);
      } while (r.eat(','));
      if (!r.eat('}')) r.fail('"}"');
    }
    return { t: 'obj', entries };
  }
  const start = r.i;
  const first = name(r);
  if (!first) r.fail('a value, a key, or a function');
  if (/^(true|false|null)$/.test(first) && !/^[\w.[]/.test(r.peek()))
    return { t: 'lit', v: JSON.parse(first) };
  // A function call: name(...)
  if (r.peek() === '(' && /^[a-zA-Z_][\w]*$/.test(first)) {
    r.i++;
    const args: Expr[] = [];
    if (!r.eat(')')) {
      do args.push(pipe(r));
      while (r.eat(','));
      if (!r.eat(')')) r.fail('")"');
    }
    return { t: 'call', name: first, args };
  }
  // A prefix: layer list (run,file:) or a source (env:, secret:, ...).
  let layers: string[] | undefined;
  let source: string | undefined;
  r.i = start;
  const pre = /^([a-z][a-z0-9-]*(?:\s*,\s*[a-z][a-z0-9-]*)*)\s*:(?!\/)/.exec(r.s.slice(r.i));
  if (pre) {
    const parts = pre[1].split(',').map((p) => p.trim());
    // A single file: is the file source (a path from the data root).
    if (parts.length === 1 && parts[0] === 'file') source = 'file';
    else if (parts.every((p) => (LAYERS as readonly string[]).includes(p))) layers = parts;
    else if (parts.length === 1) source = parts[0];
    else r.fail(`known layers (${LAYERS.join(', ')})`);
    r.i += pre[0].length;
  }
  if (source) {
    // A source key runs to the end of the reference or the next unescaped pipe or comma.
    let key = '';
    while (r.i < r.s.length && !/[|,)\]}]/.test(r.peek())) {
      // file: keys are paths, where a backslash is a Windows folder separator.
      if (r.peek() === '\\' && source !== 'file') {
        key += r.s[r.i + 1] ?? '';
        r.i += 2;
        continue;
      }
      key += r.s[r.i++];
    }
    return { t: 'ref', source, key: key.trim(), path: [] };
  }
  r.ws();
  const key = name(r);
  if (!key) r.fail('a key');
  const path: (string | number)[] = [];
  for (;;) {
    if (r.peek() === '.') {
      r.i++;
      const part = name(r);
      if (!part) r.fail('a key after "."');
      path.push(part);
    } else if (r.peek() === '[') {
      r.i++;
      r.ws();
      const m = /^-?\d+/.exec(r.s.slice(r.i));
      if (m) {
        path.push(Number(m[0]));
        r.i += m[0].length;
      } else if (r.peek() === '"' || r.peek() === "'") path.push(quoted(r));
      else if (r.peek() === ']') path.push('[]');
      else r.fail('an index');
      if (!r.eat(']')) r.fail('"]"');
    } else break;
  }
  return { t: 'ref', ...(layers ? { layers } : {}), key, path };
}

function pipe(r: Reader): Expr {
  let left = primary(r);
  for (;;) {
    r.ws();
    if (r.peek() !== '|') break;
    r.i++;
    r.ws();
    const fn = name(r);
    if (!/^[a-zA-Z_]\w*$/.test(fn)) r.fail('a function name after "|"');
    const args: Expr[] = [left];
    if (r.eat('(')) {
      if (!r.eat(')')) {
        do args.push(pipe(r));
        while (r.eat(','));
        if (!r.eat(')')) r.fail('")"');
      }
    }
    left = { t: 'call', name: fn, args, piped: true };
  }
  return left;
}

/** Parse the inside of {{ }}. */
export function parseExpr(src: string): Expr {
  const r = new Reader(src.trim());
  const e = pipe(r);
  r.ws();
  if (r.i < r.s.length) r.fail('the end, or "|" and a function');
  return e;
}

/** Write an expression back as text (escapes added where the text form needs them). */
export function formatExpr(e: Expr): string {
  const esc = (s: string) => s.replace(/[\\|}.,:[\]() ]/g, '\\$&');
  const q = (s: string) => `"${s.replace(/[\\"]/g, '\\$&')}"`;
  switch (e.t) {
    case 'lit':
      return typeof e.v === 'string' ? q(e.v) : JSON.stringify(e.v);
    case 'list':
      return `[${e.items.map(formatExpr).join(', ')}]`;
    case 'obj':
      return `{${e.entries.map(([k, v]) => `${/^[\w-]+$/.test(k) ? k : q(k)}: ${formatExpr(v)}`).join(', ')}}`;
    case 'call': {
      const [first, ...rest] = e.args;
      // A call written as a pipe is written back as one: {{orderId | all}}.
      if (first && e.piped)
        return `${formatExpr(first)} | ${e.name}${rest.length ? `(${rest.map(formatExpr).join(', ')})` : ''}`;
      return `${e.name}(${e.args.map(formatExpr).join(', ')})`;
    }
    case 'ref': {
      if (e.source) return `${e.source}:${e.key}`;
      const pre = e.layers ? `${e.layers.join(',')}:` : '';
      const path = e.path
        .map((p) => (typeof p === 'number' ? `[${p}]` : p === '[]' ? '[]' : `.${esc(p)}`))
        .join('');
      return `${pre}${esc(e.key)}${path}`;
    }
  }
}

/** Functions written as a pipe when their first argument is a reference. */
export const PIPED = new Set([
  'all',
  'first',
  'last',
  'lastNonEmpty',
  'firstNonEmpty',
  'firstNumber',
  'default',
  'json',
  'text',
  'number',
  'upper',
  'lower',
  'trim',
  'mask',
  'count',
]);
