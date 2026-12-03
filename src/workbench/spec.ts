// Spec files as blocks. The .spec.ts file is the single source of truth: it is parsed
// into blocks in the PlayBlocks shape (pb sentences, groups, tests, describes,
// components, loops, conditions, data), and anything else becomes a code block that is
// kept exactly. Unchanged blocks are written back byte for byte; edited blocks are
// written in a predictable shape.
import { parse as parseBabel } from '@babel/parser';
import { PbError } from '../registry/index.ts';

interface Base {
  /** Original text including leading whitespace and comments (absent for new blocks). */
  raw?: string;
  /** Signature of the block's own fields at parse time. */
  sig?: string;
}
interface Container extends Base {
  body: Block[];
  head?: string;
  tail?: string;
  close?: string;
}

export type Block =
  | (Base & {
      kind: 'step';
      sentence: string;
      saveAs?: string;
      /** Set when the sentence is a built-in phrase step: its actions and raw text (spec.open). */
      phrase?: { actions: unknown[]; raw: { phrases: string[]; joins: string[] }; edited?: unknown[] };
      /** Set when the sentence is not a built-in phrase step: why (it opens as a custom step). */
      invalid?: string;
    })
  | (Container & { kind: 'group'; title: string; box?: boolean })
  | (Container & { kind: 'test'; title: string; fixtures: string; mod?: string })
  | (Container & { kind: 'describe'; title: string; mod?: string })
  | (Container & {
      kind: 'component';
      name: string;
      title: string;
      params: string;
      box?: boolean;
      exported?: boolean;
    })
  | (Container & { kind: 'loop'; keyword: 'for' | 'while'; head_: string })
  | (Container & { kind: 'if'; cond: string; else?: Block[]; elseHead?: string; elseTail?: string })
  | (Base & { kind: 'data'; name: string; format: 'json' | 'xml' | 'yaml'; text: string; exported?: boolean })
  | (Base & { kind: 'call'; name: string; args: string; saveAs?: string })
  | (Base & { kind: 'code'; code: string });

export interface SpecModel {
  blocks: Block[];
  /** Trailing text after the last statement. */
  trailer: string;
}

// ---------- scanning ----------

/** Index just after the string or template literal starting at i. */
function skipString(src: string, i: number): number {
  const q = src[i];
  let j = i + 1;
  while (j < src.length) {
    const c = src[j];
    if (c === '\\') j += 2;
    else if (c === q) return j + 1;
    else if (q === '`' && c === '$' && src[j + 1] === '{') j = matchBracket(src, j + 1) + 1;
    else j++;
  }
  return src.length;
}

function skipComment(src: string, i: number): number {
  if (src[i + 1] === '/') {
    const e = src.indexOf('\n', i);
    return e < 0 ? src.length : e;
  }
  const e = src.indexOf('*/', i + 2);
  return e < 0 ? src.length : e + 2;
}

const isCommentStart = (src: string, i: number) =>
  src[i] === '/' && (src[i + 1] === '/' || src[i + 1] === '*');

/** Index of the bracket matching the one at i. */
// ---------- parsing with Babel ----------
// Statements and bracket pairs come from @babel/parser, a full JavaScript and TypeScript
// parser, so generics, regular expressions, and template literals never confuse the split.
// The hand-written scanner below stays as the fallback for text Babel cannot parse.

const BABEL = {
  sourceType: 'module',
  plugins: ['typescript'],
  allowAwaitOutsideFunction: true,
  allowReturnOutsideFunction: true,
  allowImportExportEverywhere: true,
  allowUndeclaredExports: true,
  allowNewTargetOutsideFunction: true,
  allowSuperOutsideMethod: true,
  tokens: true,
} as const;

type BabelFile = {
  program: { body: { start: number; end: number }[]; directives?: { start: number; end: number }[] };
  tokens: { type: string | { label: string }; start: number; end: number }[];
};

const parsed = new Map<string, BabelFile | null>();

function babel(src: string): BabelFile | undefined {
  if (parsed.has(src)) return parsed.get(src) ?? undefined;
  let file: BabelFile | null = null;
  try {
    file = parseBabel(src, BABEL as unknown as Parameters<typeof parseBabel>[1]) as unknown as BabelFile;
  } catch {
    file = null;
  }
  if (parsed.size > 200) parsed.clear();
  parsed.set(src, file);
  return file ?? undefined;
}

const brackets = new Map<string, Map<number, number>>();

/** Every bracket pair in the text, from Babel's tokens (undefined when Babel cannot parse it). */
function bracketPairs(src: string): Map<number, number> | undefined {
  const hit = brackets.get(src);
  if (hit) return hit;
  const f = babel(src);
  if (!f) return undefined;
  const pairs = new Map<number, number>();
  const stack: number[] = [];
  for (const t of f.tokens) {
    const label = typeof t.type === 'string' ? t.type : t.type.label;
    if (label === '(' || label === '[' || label === '{' || label === '${' || label === '{|')
      stack.push(t.start);
    else if (label === ')' || label === ']' || label === '}' || label === '|}') {
      const o = stack.pop();
      if (o !== undefined && src[o] !== '$') pairs.set(o, t.start);
    }
  }
  if (brackets.size > 200) brackets.clear();
  brackets.set(src, pairs);
  return pairs;
}

export function matchBracket(src: string, i: number): number {
  const p = bracketPairs(src)?.get(i);
  if (p !== undefined) return p;
  const open = src[i];
  const close = ({ '(': ')', '[': ']', '{': '}' } as Record<string, string>)[open];
  let depth = 0;
  for (let j = i; j < src.length; ) {
    const c = src[j];
    if (c === '"' || c === "'" || c === '`') {
      j = skipString(src, j);
      continue;
    }
    if (isCommentStart(src, j)) {
      j = skipComment(src, j);
      continue;
    }
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) return j;
    }
    j++;
  }
  throw new PbError('E_INPUT', `unbalanced "${open}"`);
}

const CONTINUES = /[(,[{=+\-*/&|?:.<>!%^~]$/;

/** Split code into statements; each keeps its leading whitespace and comments. */
export function splitStatements(src: string): { stmts: string[]; trailer: string } {
  const f = babel(src);
  if (f) {
    // Each statement keeps the comments and whitespace before it; the rest is the trailer.
    const nodes = [...(f.program.directives ?? []), ...f.program.body].sort((a, b) => a.start - b.start);
    const stmts: string[] = [];
    let at = 0;
    for (const n of nodes) {
      stmts.push(src.slice(at, n.end));
      at = n.end;
    }
    return { stmts, trailer: src.slice(at) };
  }
  return scanStatements(src);
}

/** The scanner's statement split, for text Babel cannot parse. */
function scanStatements(src: string): { stmts: string[]; trailer: string } {
  const stmts: string[] = [];
  let start = 0;
  let depth = 0;
  let sawCode = false;
  let i = 0;
  const end = (j: number) => {
    stmts.push(src.slice(start, j));
    start = j;
    sawCode = false;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      i = skipString(src, i);
      sawCode = true;
      continue;
    }
    if (isCommentStart(src, i)) {
      i = skipComment(src, i);
      continue;
    }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    if (!/\s/.test(c)) sawCode = true;
    if (depth === 0 && c === ';' && sawCode) {
      end(i + 1);
      i++;
      continue;
    }
    if (depth === 0 && c === '\n' && sawCode) {
      const before = src
        .slice(start, i)
        .replace(/\/\/[^\n]*$/, '')
        .trimEnd();
      const after = src.slice(i).trimStart();
      const done =
        !CONTINUES.test(before) &&
        !/^(\.|\?\.|\)|\]|\}|:|else\b|catch\b|finally\b|&&|\|\||\?\?|\+|-|\*|\/(?![/*]))/.test(after) &&
        !/^(if|for|while)\s*\(/.test(before.trimStart().split('\n').pop() ?? '');
      if (done) {
        end(i);
        continue;
      }
    }
    i++;
  }
  // A last statement without a trailing newline is still a statement.
  if (sawCode) end(src.length);
  return { stmts, trailer: src.slice(start) };
}

// ---------- strings ----------

function unquote(lit: string): string {
  return lit.slice(1, -1).replace(/\\(.)/g, (_m, c: string) => ({ n: '\n', t: '\t', r: '\r' })[c] ?? c);
}

export function quote(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
}

const STR = String.raw`('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\x60(?:\\.|[^\x60\\])*\x60)`;

// ---------- parsing ----------

function sigOf(b: Block): string {
  const {
    raw: _r,
    sig: _s,
    body: _b,
    else: _e,
    head: _h,
    tail: _t,
    close: _c,
    elseHead: _eh,
    elseTail: _et,
    phrase: _p,
    invalid: _i,
    params: _pa,
    ...own
  } = b as unknown as Record<string, unknown>;
  return JSON.stringify(own);
}

/** Split "lead" (whitespace and comments) from the statement's code. */
function lead(stmt: string): { lead: string; code: string } {
  let i = 0;
  for (;;) {
    while (i < stmt.length && /\s/.test(stmt[i])) i++;
    if (isCommentStart(stmt, i)) i = skipComment(stmt, i);
    else break;
  }
  return { lead: stmt.slice(0, i), code: stmt.slice(i) };
}

/** For "...=> {" or "... {" heads: the body between the brace at `open` and its match. */
function bodyParts(code: string, open: number): { head: string; inner: string; afterBrace: string } {
  const close = matchBracket(code, open);
  return { head: code.slice(0, open + 1), inner: code.slice(open + 1, close), afterBrace: code.slice(close) };
}

function parseBody(inner: string): { body: Block[]; tail: string } {
  const { stmts, trailer } = splitStatements(inner);
  return { body: stmts.map(parseStatement), tail: trailer };
}

function container<T extends Block>(b: T, raw: string): T {
  (b as Base).raw = raw;
  (b as Base).sig = sigOf(b);
  return b;
}

const RE = {
  step: new RegExp(String.raw`^(?:(?:const|let)\s+(\w+)\s*=\s*)?await\s+pb\(\s*${STR}\s*\)\s*;?\s*$`),
  group: new RegExp(String.raw`^await\s+step\(\s*${STR}\s*,\s*async\s*\(\s*\)\s*=>\s*\{`),
  test: new RegExp(
    String.raw`^test(\.only|\.skip|\.fixme|\.fail)?\(\s*${STR}\s*,\s*async\s*\(([^)]*)\)\s*=>\s*\{`,
  ),
  describe: new RegExp(
    String.raw`^test\.describe(\.only|\.skip|\.serial|\.parallel)?\(\s*${STR}\s*,\s*(?:async\s*)?\(\s*\)\s*=>\s*\{`,
  ),
  component: new RegExp(
    String.raw`^(export\s+)?const\s+(\w+)\s*=\s*component\(\s*${STR}\s*,\s*async\s*\(([^)]*)\)\s*=>\s*\{`,
  ),
  closeCall: /^\}\s*(,\s*\{\s*box\s*:\s*true\s*\}\s*)?\)\s*;?\s*$/,
  closeTest: /^\}\s*\)\s*;?\s*$/,
  data: /^(export\s+)?const\s+(\w+)\s*=\s*([[{][\s\S]*[\]}])\s*;?\s*$/,
  xml: /^(export\s+)?const\s+(\w+)\s*=\s*`(\s*<[^`]*)`\s*;?\s*$/,
  yaml: /^(export\s+)?const\s+(\w+)\s*=\s*yaml`([^`]*)`\s*;?\s*$/,
};

export function parseStatement(stmt: string): Block {
  const { code } = lead(stmt);
  let m: RegExpExecArray | null;
  const tryBody = (head: RegExpExecArray, closeRe: RegExp) => {
    const open = head[0].length - 1;
    const { head: h, inner, afterBrace } = bodyParts(code, open);
    const cm = closeRe.exec(afterBrace);
    if (!cm) return undefined;
    const { body, tail } = parseBody(inner);
    return { head: stmt.slice(0, stmt.length - code.length) + h, body, tail, close: afterBrace, cm };
  };
  try {
    if ((m = RE.step.exec(code))) {
      if (!m[2].startsWith('`') || !m[2].includes('${')) {
        return container({ kind: 'step', sentence: unquote(m[2]), ...(m[1] ? { saveAs: m[1] } : {}) }, stmt);
      }
    }
    if ((m = RE.group.exec(code))) {
      const p = tryBody(m, RE.closeCall);
      if (p) {
        return container(
          {
            kind: 'group',
            title: unquote(m[1]),
            ...(p.cm[1] ? { box: true } : {}),
            body: p.body,
            head: p.head,
            tail: p.tail,
            close: p.close,
          },
          stmt,
        );
      }
    }
    if ((m = RE.test.exec(code))) {
      const p = tryBody(m, RE.closeTest);
      if (p) {
        return container(
          {
            kind: 'test',
            title: unquote(m[2]),
            fixtures: m[3].trim(),
            ...(m[1] ? { mod: m[1].slice(1) } : {}),
            body: p.body,
            head: p.head,
            tail: p.tail,
            close: p.close,
          },
          stmt,
        );
      }
    }
    if ((m = RE.describe.exec(code))) {
      const p = tryBody(m, RE.closeTest);
      if (p) {
        return container(
          {
            kind: 'describe',
            title: unquote(m[2]),
            ...(m[1] ? { mod: m[1].slice(1) } : {}),
            body: p.body,
            head: p.head,
            tail: p.tail,
            close: p.close,
          },
          stmt,
        );
      }
    }
    if ((m = RE.component.exec(code))) {
      const p = tryBody(m, RE.closeCall);
      if (p) {
        return container(
          {
            kind: 'component',
            name: m[2],
            title: unquote(m[3]),
            params: m[4].trim(),
            ...(m[1] ? { exported: true } : {}),
            ...(p.cm[1] ? { box: true } : {}),
            body: p.body,
            head: p.head,
            tail: p.tail,
            close: p.close,
          },
          stmt,
        );
      }
    }
    if ((m = /^(for|while)\s*\(/.exec(code))) {
      const pc = matchBracket(code, m[0].length - 1);
      const rest = code.slice(pc + 1);
      const bm = /^\s*\{/.exec(rest);
      if (bm) {
        const open = pc + 1 + bm[0].length - 1;
        const { head, inner, afterBrace } = bodyParts(code, open);
        if (/^\}\s*$/.test(afterBrace)) {
          const { body, tail } = parseBody(inner);
          return container(
            {
              kind: 'loop',
              keyword: m[1] as 'for' | 'while',
              head_: code.slice(m[0].length, pc),
              body,
              head: stmt.slice(0, stmt.length - code.length) + head,
              tail,
              close: afterBrace,
            },
            stmt,
          );
        }
      }
    }
    if (/^if\s*\(/.test(code)) {
      const pc = matchBracket(code, code.indexOf('('));
      const bm = /^\s*\{/.exec(code.slice(pc + 1));
      if (bm) {
        const open = pc + 1 + bm[0].length - 1;
        const close = matchBracket(code, open);
        const { body, tail } = parseBody(code.slice(open + 1, close));
        const after = code.slice(close);
        const leadText = stmt.slice(0, stmt.length - code.length);
        const base = {
          kind: 'if' as const,
          cond: code.slice(code.indexOf('(') + 1, pc),
          body,
          head: leadText + code.slice(0, open + 1),
          tail,
        };
        if (/^\}\s*$/.test(after)) return container({ ...base, close: after }, stmt);
        const em = /^\}\s*else\s*/.exec(after);
        if (em) {
          const rest = after.slice(em[0].length);
          if (rest.startsWith('{')) {
            const ec = matchBracket(rest, 0);
            if (/^\}\s*$/.test(rest.slice(ec))) {
              const eb = parseBody(rest.slice(1, ec));
              return container(
                { ...base, elseHead: em[0] + '{', else: eb.body, elseTail: eb.tail, close: rest.slice(ec) },
                stmt,
              );
            }
          } else if (/^if\s*\(/.test(rest)) {
            // else if: the else branch holds one nested condition.
            const nested = parseStatement(rest);
            return container(
              {
                ...base,
                elseHead: em[0].replace(/\s+$/, ' ') + '{',
                else: [nested],
                elseTail: '',
                close: '}',
              },
              stmt,
            );
          }
        }
      }
    }
    if ((m = RE.data.exec(code))) {
      try {
        JSON.parse(m[3]);
        return container(
          { kind: 'data', name: m[2], format: 'json', text: m[3], ...(m[1] ? { exported: true } : {}) },
          stmt,
        );
      } catch {}
    }
    if ((m = RE.yaml.exec(code)) && !m[3].includes('${')) {
      return container(
        { kind: 'data', name: m[2], format: 'yaml', text: m[3], ...(m[1] ? { exported: true } : {}) },
        stmt,
      );
    }
    if ((m = RE.xml.exec(code)) && !m[3].includes('${')) {
      return container(
        { kind: 'data', name: m[2], format: 'xml', text: m[3], ...(m[1] ? { exported: true } : {}) },
        stmt,
      );
    }
  } catch {
    // Anything that does not parse cleanly stays as code.
  }
  return container({ kind: 'code', code: code.replace(/\s+$/, '') }, stmt);
}

/** Names of the components defined anywhere in the blocks. */
function componentNames(blocks: Block[], out = new Set<string>()): Set<string> {
  for (const b of blocks) {
    if (b.kind === 'component') out.add(b.name);
    if ('body' in b) componentNames(b.body, out);
    if (b.kind === 'if' && b.else) componentNames(b.else, out);
  }
  return out;
}

const CALL = /^(?:(?:const|let)\s+(\w+)\s*=\s*)?await\s+([A-Za-z_$][\w$]*)\(/;

/** A code block that awaits a known component becomes a component-call block. */
function asCall(b: Block, names: Set<string>): Block {
  if (b.kind !== 'code') return b;
  const m = CALL.exec(b.code);
  if (!m || !names.has(m[2])) return b;
  const open = m[0].length - 1;
  const close = matchBracket(b.code, open);
  if (!/^\)\s*;?\s*$/.test(b.code.slice(close))) return b;
  return container(
    {
      kind: 'call',
      name: m[2],
      args: b.code.slice(open + 1, close).trim(),
      ...(m[1] ? { saveAs: m[1] } : {}),
    },
    b.raw!,
  );
}

function linkCalls(blocks: Block[], names: Set<string>): Block[] {
  return blocks.map((b) => {
    const c = asCall(b, names);
    if ('body' in c) {
      const before = sigOf(c);
      c.body = linkCalls(c.body, names);
      if (c.kind === 'if' && c.else) c.else = linkCalls(c.else, names);
      // Signatures cover own fields only; keep the parse-time one.
      (c as Base).sig = before;
    }
    return c;
  });
}

/**
 * Parse a spec into blocks. Calls to components (defined in the file, or named in
 * `components`, such as ones imported from the project's own flow files) become
 * component-call blocks.
 */
export function parseSpec(src: string, opts: { components?: string[] } = {}): SpecModel {
  const { stmts, trailer } = splitStatements(src);
  const blocks = stmts.map(parseStatement);
  const names = componentNames(blocks, new Set(opts.components));
  return { blocks: names.size ? linkCalls(blocks, names) : blocks, trailer };
}

/** Components a spec imports from the project's own files (relative imports that define them). */
export function importedComponents(src: string, read: (spec: string) => string | undefined): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"]/g)) {
    const text = read(m[2]);
    if (!text) continue;
    const defined = new Set(
      [...text.matchAll(/(?:export\s+)?const\s+(\w+)\s*=\s*component\(/g)].map((x) => x[1]),
    );
    for (const part of m[1].split(',')) {
      const [orig, alias] = part.trim().split(/\s+as\s+/);
      if (orig && defined.has(orig)) out.push(alias ?? orig);
    }
  }
  return out;
}

// ---------- emitting ----------

function reindent(text: string, ind: string): string {
  const lines = text.split('\n');
  const min = Math.min(
    ...lines
      .slice(1)
      .filter((l) => l.trim())
      .map((l) => /^ */.exec(l)![0].length),
    1e9,
  );
  return lines
    .map((l, k) =>
      k === 0
        ? ind + l.trimStart()
        : l.trim()
          ? ind + l.slice(min === 1e9 ? 0 : Math.min(min, /^ */.exec(l)![0].length))
          : '',
    )
    .join('\n');
}

function emitBody(blocks: Block[], depth: number): string {
  return blocks.map((b) => emitBlock(b, depth)).join('');
}

function bodyChanged(blocks: Block[] | undefined): boolean {
  return (blocks ?? []).some(
    (b) =>
      b.raw === undefined ||
      sigOf(b) !== b.sig ||
      ('body' in b && (bodyChanged(b.body) || bodyChanged((b as { else?: Block[] }).else))),
  );
}

export function emitBlock(b: Block, depth: number): string {
  const ind = '  '.repeat(depth);
  const own = b.raw !== undefined && sigOf(b) === b.sig;
  const isContainer = 'body' in b;
  // A body whose steps were moved in from elsewhere, removed or reordered is changed too, even when
  // every step kept its own text: its steps' text, in order, must still be what the raw text holds.
  const parts = b as { head?: string; tail?: string; close?: string; else?: Block[] };
  const sameMembers = (list: Block[] | undefined) =>
    parts.head !== undefined && !parts.else && list === (b as Container).body
      ? `${parts.head}${(list ?? []).map((x) => x.raw ?? '').join('')}${parts.tail ?? ''}${parts.close ?? ''}` ===
        b.raw
      : !list?.length || b.raw!.includes(list.map((x) => x.raw ?? '').join(''));
  if (
    own &&
    (!isContainer ||
      (!bodyChanged((b as Container).body) &&
        !bodyChanged((b as { else?: Block[] }).else) &&
        sameMembers((b as Container).body) &&
        sameMembers((b as { else?: Block[] }).else)))
  )
    return b.raw!;
  const nl = `\n${ind}`;
  switch (b.kind) {
    case 'step':
      return `${nl}${b.saveAs ? `const ${b.saveAs} = ` : ''}await pb(${quote(b.sentence)});`;
    case 'call':
      return `${nl}${b.saveAs ? `const ${b.saveAs} = ` : ''}await ${b.name}(${b.args});`;
    case 'code':
      return `${nl}${reindent(b.code, ind).trimStart()}`;
    case 'data': {
      const exp = b.exported ? 'export ' : '';
      if (b.format === 'json') {
        const text = JSON.stringify(JSON.parse(b.text), null, 2).replace(/\n/g, `\n${ind}`);
        return `${nl}${exp}const ${b.name} = ${text};`;
      }
      const tag = b.format === 'yaml' ? 'yaml' : '';
      return `${nl}${exp}const ${b.name} = ${tag}\`${b.text.replace(/`/g, '\\`')}\`;`;
    }
    default:
      break;
  }
  const c = b as Container & Block;
  // Reuse the original head and close when the block's own fields did not change.
  const keepFrame = own;
  const inner = emitBody(c.body, depth + 1);
  const tail = keepFrame && c.tail !== undefined ? c.tail : `\n${ind}`;
  switch (b.kind) {
    case 'group': {
      const head = keepFrame ? c.head : `${nl}await step(${quote(b.title)}, async () => {`;
      const close = keepFrame ? c.close : `}${b.box ? ', { box: true }' : ''});`;
      return `${head}${inner}${tail}${close}`;
    }
    case 'test': {
      const head = keepFrame
        ? c.head
        : `${nl}test${b.mod ? `.${b.mod}` : ''}(${quote(b.title)}, async (${b.fixtures}) => {`;
      return `${head}${inner}${tail}${keepFrame ? c.close : '});'}`;
    }
    case 'describe': {
      const head = keepFrame
        ? c.head
        : `${nl}test.describe${b.mod ? `.${b.mod}` : ''}(${quote(b.title)}, () => {`;
      return `${head}${inner}${tail}${keepFrame ? c.close : '});'}`;
    }
    case 'component': {
      const head = keepFrame
        ? c.head
        : `${nl}${b.exported ? 'export ' : ''}const ${b.name} = component(${quote(b.title)}, async (${b.params}) => {`;
      return `${head}${inner}${tail}${keepFrame ? c.close : `}${b.box ? ', { box: true }' : ''});`}`;
    }
    case 'loop': {
      const head = keepFrame ? c.head : `${nl}${b.keyword} (${b.head_}) {`;
      return `${head}${inner}${tail}${keepFrame ? c.close : '}'}`;
    }
    case 'if': {
      const head = keepFrame ? c.head : `${nl}if (${b.cond}) {`;
      if (!b.else) return `${head}${inner}${tail}${keepFrame ? c.close : '}'}`;
      const elseInner = emitBody(b.else, depth + 1);
      const elseTail = keepFrame && b.elseTail !== undefined ? b.elseTail : `\n${ind}`;
      return `${head}${inner}${tail}${keepFrame && b.elseHead ? b.elseHead : '} else {'}${elseInner}${elseTail}${keepFrame ? c.close : '}'}`;
    }
  }
  return '';
}

export function emitSpec(model: SpecModel): string {
  const out = emitBody(model.blocks, 0) + model.trailer;
  return out.startsWith('\n') && !model.blocks[0]?.raw ? out.slice(1) : out;
}

/** A short human label for a block (used by the editor and agents). */
export function blockLabel(b: Block): string {
  switch (b.kind) {
    case 'step':
      return b.saveAs ? `${b.sentence} → ${b.saveAs}` : b.sentence;
    case 'group':
      return `step: ${b.title}`;
    case 'test':
      return `test: ${b.title}`;
    case 'describe':
      return `describe: ${b.title}`;
    case 'component':
      return `component ${b.name}: ${b.title}`;
    case 'call':
      return `run ${b.name}(${b.args})${b.saveAs ? ` → ${b.saveAs}` : ''}`;
    case 'loop':
      return `${b.keyword} (${b.head_})`;
    case 'if':
      return `if (${b.cond})`;
    case 'data':
      return `${b.format.toUpperCase()} ${b.name}`;
    case 'code': {
      const first = b.code.split('\n')[0];
      return /^import\b/.test(first) ? 'imports' : first.length > 60 ? `${first.slice(0, 57)}…` : first;
    }
  }
}
