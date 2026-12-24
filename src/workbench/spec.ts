// Spec files as blocks. The .spec.ts file is the single source of truth: it is parsed
// into blocks in the PlayBlocks shape (pb sentences, groups, tests, describes,
// flows, loops, conditions, data), and anything else becomes a code block that is
// kept exactly. Unchanged blocks are written back byte for byte; edited blocks are
// written in a predictable shape.
import { isDeepStrictEqual } from 'node:util';
import { parse as parseBabel, parseExpression } from '@babel/parser';
import type { Inputs } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { type StepCall, stepCallAt, stepCalls } from '../spec-steps/index.ts';
import {
  failureSlot,
  IF_FORMS,
  LOG_TYPES,
  REPEAT_SLOTS,
  type RunParts,
  withFailure,
} from '../steps/index.ts';
import { choicesOf, nameKey, optionParts, packageNames, wordsOf } from './structures.ts';

/** The forms of the condition block that ask with steps, each through its helper (`attempt`, `verify`). */
type AskForm = Extract<(typeof IF_FORMS)[number], { helper: string }>;
const ASK_FORMS = IF_FORMS.filter((f): f is AskForm => 'helper' in f);
/** The log block types a helper of the library writes (`ensure(…)`, `verify(…)`): the helpers' names. */
const LOG_HELPERS: readonly string[] = LOG_TYPES.flatMap((t) => ('helper' in t ? [t.helper] : []));

interface Base {
  /** Original text including leading whitespace and comments (absent for new blocks). */
  raw?: string;
  /** What the block says and holds as its text is read: its own fields, then where its steps stand in it. */
  sig?: string;
  /** Which block on the canvas it is, where the page asks of its blocks (`spec.profiles`). */
  canvas?: string;
}
/**
 * What stands around the steps of a place in a block's text: the comment behind its brace, on that
 * line, and what stands behind the last step (comments, blank lines, the indent of the closing brace).
 */
interface Around {
  front: string;
  tail: string;
}
interface Holder {
  /** Its text up to the brace its body opens with, and from the one that closes the last place in front of its end. */
  head?: string;
  close?: string;
  around?: { [place in Place]?: Around };
}
interface Container extends Base, Holder {
  body: Block[];
}

/** A line that runs one thing, as its block shows it: its parts, and what the flow it names says it takes. */
export interface RunShown extends RunParts {
  /** Each input it sets; one set to a thing comes with the piece its slot draws. */
  inputs: (RunParts['inputs'][number] & { piece?: unknown })[];
  /** The flow's inputs and the names of its sets, as its file declares them; none where the file does not tell. */
  takes?: { inputs: Inputs; sets: string[] };
  /** What the line gets wrong of them. */
  wrong?: string;
}

export type Block =
  | (Base &
      Holder & {
        kind: 'step';
        sentence: string;
        saveAs?: string;
        /** "If it fails" when not "stop the test": written as `verify` / `try` in front of the sentence. */
        ifItFails?: 'soft' | 'ignore';
        /** The options object after the sentence ({ name: 'x', timeout: 300 }), kept as written. */
        opts?: string;
        /** Its settings (read from opts; the settings panel edits them). */
        settings?: Record<string, unknown>;
        /** Its own table (read from opts: table: table([...])). */
        table?: BlockTable;
        /** The sentence cut into the pieces its blocks show (spec.open): phrases, joins, a colon. */
        pieces?: unknown;
        /** What the step reaches under the hood in human mode, when it does (spec.open). */
        hood?: string;
        /** Set when the sentence is a built-in phrase step: its actions (spec.open). */
        phrase?: {
          actions: unknown[];
          /** A whenever row as its block edits it: the server writes its line. */
          row?: Record<string, unknown>;
          /** A group's member lines and the writer's joiner between each pair. Display only. */
          shown?: { lines: string[]; joins: string[] };
        };
        /** Set when the sentence runs one flow, test or service call and nothing else: what its block shows (spec.open). */
        run?: RunShown;
        /** Set when the grammar does not read the sentence: the reader's reason (it opens as text, kept exactly). */
        invalid?: string;
        /** Disabled: skip: true in its options. */
        skip?: boolean;
        /** Steps nested under it: pb(sentence, opts, async () => {... }). */
        body?: Block[];
        /** The nested callback's parameters as written. */
        params?: string;
      })
  | (Container & { kind: 'group'; title: string; box?: boolean; skip?: boolean })
  | (Container & {
      kind: 'log';
      message: string;
      /** container, or a level (trace, debug, info, warn, error); unset is a plain log. */
      type?: string;
      screenshot?: boolean | { of: string; around?: number };
      settings?: Record<string, unknown>;
      /** A named profile for every step inside (`profile: 'admin'`): the profile wrapper. */
      profileName?: string;
      table?: BlockTable;
      /** A message logged when the steps inside finish, or (doneSteps) steps run then. */
      done?: string;
      doneSteps?: Block[];
      /** A message logged when one of them fails, or (failedSteps) steps run then, {{$error}} readable. */
      failed?: string;
      failedSteps?: Block[];
      ifItFails?: 'soft' | 'ignore';
      name?: string;
      saveAs?: string;
      /** Disabled: skip: true (with everything inside). */
      skip?: boolean;
    })
  | (Base & {
      kind: 'table';
      /** The key the table is saved under. */
      saveAs: string;
      /** Where it is saved, as the grammar writes that save option (`to the test`); unset: no place is written. */
      saveTo?: string;
      header?: 'side';
      /** Cells: text, numbers, true/false, null, or undefined for a blank cell. */
      rows: unknown[][];
    })
  | (Container & { kind: 'test'; title: string; fixtures: string; mod?: string })
  | (Container & { kind: 'describe'; title: string; mod?: string })
  /** Loose blocks kept at the file's top level: parked(async () => { ... }), never run, never a test. */
  | (Container & { kind: 'parked' })
  | (Container & {
      kind: 'flow';
      name: string;
      title: string;
      /** The parameters of its function, kept as written. */
      params: string;
      box?: boolean;
      exported?: boolean;
      /** Its options ({ inputs, sets, test }), kept as written. */
      opts?: string;
      /** What it takes: each input by its name, with its kind, what it is and its default. */
      inputs?: Inputs;
      /** Each input called something else than in the file: the name it has there. */
      inputsFrom?: Record<string, string>;
      /** What it takes where only running the file tells, as written. */
      inputsCode?: string;
      /** Named sets of values for its inputs: { admin: { who: 'Alice' } }. */
      sets?: Record<string, Record<string, unknown>>;
      /** Also runs as a top-level test (flowTests()). */
      asTest?: boolean;
    })
  | (Container & { kind: 'loop'; keyword: 'for' | 'while'; head_: string })
  | (Container & {
      /** The lock block: the steps inside hold a lock on a key (lock(), src/steps/lock.ts). */
      kind: 'lock';
      /** What it locks on: everyone with the same key shares one pool; a template is worked out. */
      key: string;
      slots?: number;
      gap?: number;
      weight?: number;
      saveAs?: string;
    })
  | (Container & {
      /** A screen block: steps written against a picture of the page (screens/<name>/). */
      kind: 'screen';
      name: string;
      /** What the picture checks: elements (default), layout, looks, none. */
      look?: string;
      saveAs?: string;
    })
  | (Container & {
      /** The repeat block: a number, or a while / until condition, as written in code. */
      kind: 'repeat';
      /** rows: repeat for every row of its own table, or of the table named in value. */
      slot: (typeof REPEAT_SLOTS)[number]['slot'];
      /** every / any: the current item is the context of the steps inside. */
      context?: boolean;
      /** Disabled: skip: true. */
      skip?: boolean;
      value: string;
      /** The slot checked after each pass instead of before. */
      bottom?: boolean;
      /** The counter's name when not "pass". */
      counter?: string;
      /** Other settings as written (max: 50, maxTime: '5 minutes'). */
      extra?: string;
      /** The callback's parameters as written ({ pass }). */
      params?: string;
      saveAs?: string;
      settings?: Record<string, unknown>;
      /** Its own table, for "repeat for every row". */
      table?: BlockTable;
    })
  | (Container & {
      kind: 'if';
      cond: string;
      else?: Block[];
      elseHead?: string;
      /**
       * The one condition block: if asks a condition (`cond`); try and verify
       * ask whether the steps of `question` work (`await attempt(...)`, `await verify(...)`), a
       * no going on quietly (try) or as a soft failure (verify). The steps in `body` run on yes.
       */
      form?: AskForm['form'];
      title?: string;
      question?: Block[];
    })
  | (Base & { kind: 'data'; name: string; format: 'json' | 'xml' | 'yaml'; text: string; exported?: boolean })
  | (Base & {
      kind: 'call';
      name: string;
      args: string;
      saveAs?: string;
      /** Run in the background under this name: inBackground('name', () => flow(args)). */
      background?: string;
    })
  | (Base & { kind: 'code'; code: string });

/**
 * The places a block holds steps in, in the order they are written: an if's question, the body, the
 * else, and a log block's steps for when it is done and when it fails.
 */
const STEP_PLACES = ['question', 'body', 'else', 'doneSteps', 'failedSteps'] as const;
type Place = (typeof STEP_PLACES)[number];
type Held = { [place in Place]?: Block[] };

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

function matchBracket(src: string, i: number): number {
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

/** A statement as it is written: with what stands in front of it (blank lines, comments), and the comment behind it on its line. */
interface Statement {
  text: string;
  after: string;
}

/** What is said behind code on its line, to the line's end: one comment or several. */
const BEHIND = /^(?:[ \t]*(?:\/\/[^\r\n]*|\/\*(?:(?!\*\/)[^\r\n])*\*\/))+(?=[ \t]*(?:\r?\n|$))/;

/**
 * Whether a `;` is the sign a line begins with for what stands behind it there (`;[1, 2].map(…)`, as code
 * without semicolons is written): it ends nothing.
 */
function ownSign(src: string, at: number): boolean {
  if (src[at] !== ';' || /\S/.test(src.slice(src.lastIndexOf('\n', at) + 1, at))) return false;
  const line = /^[^\r\n]*/.exec(src.slice(at + 1))![0];
  return !!line.trim() && BEHIND.exec(line)?.[0].trim() !== line.trim();
}

/** Split code into statements; the rest is the trailer. */
export function splitStatements(src: string): { stmts: Statement[]; trailer: string } {
  const f = babel(src);
  if (f) {
    const nodes = [...(f.program.directives ?? []), ...f.program.body].sort((a, b) => a.start - b.start);
    const stmts: Statement[] = [];
    let at = 0;
    for (const n of nodes) {
      let { end } = n;
      if (ownSign(src, end - 1)) {
        // The sign is of what follows: the statement ends with the code in front of it, if it has any.
        if (n.start === end - 1) continue;
        end = f.tokens.findLast((t) => typeof t.type !== 'string' && t.end < end)!.end;
      }
      const after = BEHIND.exec(src.slice(end))?.[0] ?? '';
      stmts.push({ text: src.slice(at, end), after });
      at = end + after.length;
    }
    return { stmts, trailer: src.slice(at) };
  }
  return scanStatements(src);
}

/** The scanner's statement split, for text Babel cannot parse. */
function scanStatements(src: string): { stmts: Statement[]; trailer: string } {
  const stmts: Statement[] = [];
  let start = 0;
  let depth = 0;
  let sawCode = false;
  let i = 0;
  const end = (j: number) => {
    stmts.push({ text: src.slice(start, j), after: '' });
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
    if (!sawCode && ownSign(src, i)) {
      i++;
      continue;
    }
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

/**
 * A line as a literal: in backticks when a quote mark stands in it (`the "Email" Textbox's label`) and
 * nothing in it needs an escape there, else in single quotes.
 */
export const quoteLine = (s: string): string =>
  s.includes("'") && !/[`\\\n]|\$\{/.test(s) ? `\`${s}\`` : quote(s);

export function quote(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
}

const STR = String.raw`('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\x60(?:\\.|[^\x60\\])*\x60)`;

// ---------- parsing ----------

/**
 * What the reader says of a step beside what its file says (`spec.open`): nothing of it is written, so nothing of
 * it makes a file unsaved. One thing the blocks say in it, a whenever row edited in its block (`phrase.row`).
 */
export const SAID_BY_READER = ['phrase', 'run', 'pieces', 'hood', 'invalid'] as const;

function sigOf(b: Block): string {
  const {
    raw: _r,
    sig: _s,
    head: _h,
    close: _c,
    around: _a,
    elseHead: _eh,
    params: _pa,
    // What the flow a call names says of its inputs (spec.open), not the call.
    map: _m,
    ...own
  } = b as unknown as Record<string, unknown>;
  for (const said of SAID_BY_READER) delete own[said];
  // The steps it holds are not its own fields, nor is a condition that is written from them.
  if (own.question) delete own.cond;
  for (const place of STEP_PLACES) delete own[place];
  // Keys in order at every level: the same block made again elsewhere (the Workbench's blocks)
  // compares equal whatever order its keys were written in.
  const sorted = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sorted)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, sorted((v as Record<string, unknown>)[k])]),
          )
        : v;
  return JSON.stringify(sorted(own));
}

/** Split "lead" (whitespace, comments, the sign its line begins with) from the statement's code. */
function lead(stmt: string): { lead: string; code: string; sign: boolean } {
  let i = 0;
  let sign = false;
  for (;;) {
    while (i < stmt.length && /\s/.test(stmt[i])) i++;
    if (isCommentStart(stmt, i)) i = skipComment(stmt, i);
    else if (ownSign(stmt, i)) {
      sign = true;
      i++;
    } else break;
  }
  return { lead: stmt.slice(0, i), code: stmt.slice(i), sign };
}

/** A block's own text without the comment behind it, and that comment. */
function cutAfter(raw: string): Statement {
  const { stmts } = splitStatements(raw);
  return stmts.length === 1 ? stmts[0] : { text: raw, after: '' };
}

/** For "...=> {" or "... {" heads: the body between the brace at `open` and its match. */
function bodyParts(code: string, open: number): { head: string; inner: string; afterBrace: string } {
  const close = matchBracket(code, open);
  return { head: code.slice(0, open + 1), inner: code.slice(open + 1, close), afterBrace: code.slice(close) };
}

/** The block of a statement: the comment behind it on its line is of its text. */
function blockOf({ text, after }: Statement): Block {
  const b = parseStatement(text);
  return { ...b, raw: b.raw + after };
}

/** What stands between two braces: the steps, and what is said around them. */
function parseBody(inner: string): { body: Block[]; said: Around } {
  const front = BEHIND.exec(inner)?.[0] ?? '';
  const { stmts, trailer } = splitStatements(inner.slice(front.length));
  return { body: stmts.map(blockOf), said: { front, tail: trailer } };
}

const ASKED = new RegExp(
  String.raw`^\s*await\s+(${ASK_FORMS.map((f) => f.helper).join('|')})\(\s*${STR}\s*,\s*async\s*\(\s*\)\s*=>\s*\{([\s\S]*)\}\s*\)\s*$`,
);

/** A condition that is a try or a verify around steps: its form, title and steps (the question). */
function askedBy(cond: string): {
  form?: AskForm['form'];
  title?: string;
  question?: Block[];
  said?: Around;
} {
  const m = ASKED.exec(cond);
  if (!m) return {};
  const { body, said } = parseBody(m[3]);
  return {
    form: ASK_FORMS.find((f) => f.helper === m[1])?.form,
    title: unquote(m[2]),
    question: body,
    said,
  };
}

function container<T extends Block>(b: T, raw: string): T {
  // Where the steps of each place stand in the text, from the first sign to the last.
  const at: { [place in keyof Held]: [number, number] } = {};
  for (const place of STEP_PLACES) {
    const list = (b as Held)[place];
    if (!list) continue;
    const text = list.map((x) => x.raw).join('');
    const from = raw.indexOf(text);
    at[place] = [from, from + text.length];
  }
  (b as Base).raw = raw;
  (b as Base).sig = `${sigOf(b)}\n${JSON.stringify(at)}`;
  return b;
}

const RE = {
  group: new RegExp(String.raw`^await\s+step\(\s*${STR}\s*,\s*async\s*\(\s*\)\s*=>\s*\{`),
  // A test's and a group's way of running (`test.skip(…)`): the choices of their part.
  test: new RegExp(
    String.raw`^test((?:\.(?:${choicesOf('test', 'mod').join('|')}))?)\(\s*${STR}\s*,\s*async\s*\(([^)]*)\)\s*=>\s*\{`,
  ),
  describe: new RegExp(
    String.raw`^test\.describe((?:\.(?:${choicesOf('describe', 'mod').join('|')}))?)\(\s*${STR}\s*,\s*(?:async\s*)?\(\s*\)\s*=>\s*\{`,
  ),
  flow: new RegExp(String.raw`^(export\s+)?const\s+(\w+)\s*=\s*flow\(\s*${STR}\s*,\s*`),
  closeCall: /^\}\s*(?:,\s*\{\s*(box\s*:\s*true)?\s*,?\s*(skip\s*:\s*true)?\s*,?\s*\}\s*)?,?\s*\)\s*;?\s*$/,
  log: new RegExp(
    String.raw`^(?:(?:const|let)\s+(\w+)\s*=\s*)?await\s+(${['log', ...LOG_HELPERS].join('|')})\(\s*${STR}\s*,\s*async\s*\(\s*\)\s*=>\s*\{`,
  ),
  closeLog: /^\}\s*(?:,\s*(\{[\s\S]*\})\s*)?,?\s*\)\s*;?\s*$/,
  closeTest: /^\}\s*,?\s*\)\s*;?\s*$/,
  parked: /^parked\(\s*async\s*\(\s*\)\s*=>\s*\{/,
  data: /^(export\s+)?const\s+(\w+)\s*=\s*([[{][\s\S]*[\]}])\s*;?\s*$/,
  xml: /^(export\s+)?const\s+(\w+)\s*=\s*`(\s*<[^`]*)`\s*;?\s*$/,
  yaml: /^(export\s+)?const\s+(\w+)\s*=\s*yaml`([^`]*)`\s*;?\s*$/,
};

/** A statement that is one awaited call, its result kept under a name or not: what stands before the call. */
const AWAITED = /^(?:(?:const|let)\s+(\w+)\s*=\s*)?await\s+/;
const ONE_STRING = new RegExp(`^${STR}$`);

/** The step call a statement is (`[const x =] await <step call>;`, its sentence one written string), where the library's reader finds it. */
function ownStepCall(code: string): { call: StepCall; saveAs?: string } | undefined {
  const m = AWAITED.exec(code);
  const call = m ? stepCallAt(code, m[0].length) : undefined;
  if (!m || call?.how !== 'step' || call.sentence === undefined) return undefined;
  if (!ONE_STRING.test(code.slice(call.text.start, call.text.end))) return undefined;
  if (!/^\s*;?\s*$/.test(code.slice(call.end))) return undefined;
  return { call, ...(m[1] ? { saveAs: m[1] } : {}) };
}

/** A step: its sentence, options and nested steps; `verify …` / `try …` in front become its "if it fails". */
function stepBlock(
  code: string,
  { call, saveAs }: { call: StepCall; saveAs?: string },
): Extract<Block, { kind: 'step' }> | undefined {
  // The arguments are the sentence, then an options object, then an async callback; the last two may be left out.
  if (call.args !== 1 + (call.options ? 1 : 0) + (call.body ? 1 : 0)) return undefined;
  const opts = call.options ? code.slice(call.options.start, call.options.end) : undefined;
  const afterOpts = call.options?.end ?? call.text.end;
  // Steps nested under it: , async (...) => { ... })
  let nested: (Holder & { body: Block[]; params: string }) | undefined;
  if (call.body) {
    const fn = /^\s*,\s*async\s*\(([^)]*)\)\s*=>\s*\{$/.exec(code.slice(afterOpts, call.body.start));
    if (!fn || !/^\}\s*,?\s*\)$/.test(code.slice(call.body.end, call.end))) return undefined;
    const { start, end } = call.body;
    const { body, said } = parseBody(code.slice(start, end));
    nested = {
      body,
      around: { body: said },
      params: fn[1].trim(),
      head: code.slice(0, start),
      close: code.slice(end),
    };
  } else if (!/^\s*,?\s*\)$/.test(code.slice(afterOpts, call.end))) return undefined;
  // A table saved by a step is the table block (tableCall), not a step with options.
  if (opts && /\bwith\s*:\s*\{\s*table\s*:\s*table\(/.test(opts)) return undefined;
  let sentence = call.sentence!;
  // The mode word in front of a step, as the grammar reads it (`verify <action>`, `try <step>`): the
  // block holds the step without it and how its failure counts.
  const slot = failureSlot(sentence);
  const ifItFails = slot?.ifItFails;
  if (slot) sentence = slot.rest;
  return {
    kind: 'step',
    sentence,
    ...(saveAs ? { saveAs } : {}),
    ...(ifItFails ? { ifItFails } : {}),
    ...(opts ? { opts } : {}),
    ...(settingsIn(opts) ? { settings: settingsIn(opts) } : {}),
    ...(tableIn(opts) ? { table: tableIn(opts) } : {}),
    ...(skipIn(opts) ? { skip: true } : {}),
    ...(nested ? { ...nested, params: nested.params || undefined } : {}),
  };
}

/** A literal cell of a table: text, a number, true/false, null, or a blank (a hole or undefined). */
function cellOf(n: { type: string; value?: unknown; name?: string } | null): unknown {
  if (n === null) return undefined;
  if (n.type === 'StringLiteral' || n.type === 'NumericLiteral' || n.type === 'BooleanLiteral')
    return n.value;
  if (n.type === 'NullLiteral') return null;
  if (n.type === 'Identifier' && n.name === 'undefined') return undefined;
  if (n.type === 'UnaryExpression') {
    const u = n as unknown as { operator: string; argument: { type: string; value: number } };
    if (u.operator === '-' && u.argument.type === 'NumericLiteral') return -u.argument.value;
  }
  throw new Error('not a literal cell');
}

/** The sentence of the table block as written: `'save "{{table}}" <place> as "<name>"'`. */
const TABLE_SENTENCE = /^'save "\{\{table\}\}"(?: ([^"']+))? as "((?:[^"\\]|\\.)*)"'$/;
const TABLE_OPTIONS = /^\{\s*with\s*:\s*\{\s*table\s*:\s*table\(/;

/**
 * await pb('save "{{table}}" to the test as "users"', { with: { table: table([...]) } }): the table
 * block. The place, when one is written, is one of the grammar's words its part names, where the
 * grammar reads it: after what is saved, before its name.
 */
function tableBlock(
  code: string,
  { call, saveAs }: { call: StepCall; saveAs?: string },
): Extract<Block, { kind: 'table' }> | undefined {
  if (saveAs || !call.options || call.args !== 2) return undefined;
  const m = TABLE_SENTENCE.exec(code.slice(call.text.start, call.text.end));
  const o = TABLE_OPTIONS.exec(code.slice(call.options.start, call.options.end));
  if (!m || !o || (m[1] !== undefined && !wordsOf('table', 'saveTo').includes(m[1]))) return undefined;
  const open = call.options.start + o[0].length - 1;
  const close = matchBracket(code, open);
  if (close < 0 || !/^\)\s*,?\s*\}\s*,?\s*\}\s*,?\s*\)$/.test(code.slice(close, call.end))) return undefined;
  try {
    const args = parseExpression(`[${code.slice(open + 1, close)}]`) as unknown as {
      elements: { type: string; elements?: unknown[]; properties?: unknown[] }[];
    };
    const [grid, opts] = args.elements;
    if (grid?.type !== 'ArrayExpression') return undefined;
    const rows = (grid.elements as { type: string; elements: never[] }[]).map((r) => {
      if (r?.type !== 'ArrayExpression') throw new Error('a row is a list');
      return r.elements.map(cellOf);
    });
    let header: 'side' | undefined;
    if (opts) {
      const props = (opts.properties ?? []) as { key: { name?: string }; value: { value?: string } }[];
      if (opts.type !== 'ObjectExpression' || props.length !== 1 || props[0].key.name !== 'header')
        return undefined;
      if (props[0].value.value === 'side') header = 'side';
      else if (props[0].value.value !== 'top') return undefined;
    }
    return {
      kind: 'table',
      saveAs: m[2].replace(/\\(.)/g, '$1'),
      ...(m[1] ? { saveTo: m[1] } : {}),
      ...(header ? { header } : {}),
      rows,
    };
  } catch {
    return undefined;
  }
}

type Lit = {
  type: string;
  value?: unknown;
  properties?: Lit[];
  key?: Lit & { name?: string };
  elements?: Lit[];
  start?: number;
  end?: number;
  argument?: Lit;
  operator?: string;
};

/** A literal written in code ({ a: 1, b: 'x', c: { d: true } }) as data; throws on anything else. */
function fromLiteral(n: Lit): unknown {
  switch (n.type) {
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return n.value;
    case 'NullLiteral':
      return null;
    case 'UnaryExpression':
      if (n.operator === '-' && n.argument?.type === 'NumericLiteral') return -(n.argument.value as number);
      break;
    case 'ArrayExpression':
      return (n.elements ?? []).map(fromLiteral);
    case 'ObjectExpression': {
      const out: Record<string, unknown> = {};
      for (const p of n.properties ?? []) {
        if (p.type !== 'ObjectProperty' || !p.key) throw new Error('not a literal');
        out[(p.key.name ?? p.key.value) as string] = fromLiteral(p.value as unknown as Lit);
      }
      return out;
    }
  }
  throw new Error('not a literal');
}

/** Data written as a code literal, the way a person would: { phrasePause: 200, focus: { normal: 'never' } }. */
function toLiteral(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return quote(v);
  if (typeof v !== 'object') return String(v);
  if (Array.isArray(v)) return `[${v.map(toLiteral).join(', ')}]`;
  const parts = Object.entries(v).map(
    ([k, x]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : quote(k)}: ${toLiteral(x)}`,
  );
  return parts.length ? `{ ${parts.join(', ')} }` : '{}';
}

/** The head of a flow's definition, up to the brace its steps open with. */
interface FlowHead {
  0: string;
  /** What stands before its title: `const pay = flow(`, and a line break where the call has one. */
  start: string;
  exported: boolean;
  name: string;
  title: string;
  opts?: string;
  params: string;
  /** What stands between its parts: its title and its options (or its function), and those and its function. */
  gaps: [string, string];
  /** Its function, up to the brace. */
  fn: string;
}
/** A flow's head; undefined where a statement is none. */
function flowHead(code: string): FlowHead | undefined {
  const m = RE.flow.exec(code);
  if (!m) return undefined;
  let at = m[0].length;
  const title = m[0].lastIndexOf(m[3]);
  const gaps: [string, string] = [m[0].slice(title + m[3].length), ''];
  let opts: string | undefined;
  if (code[at] === '{') {
    const end = matchBracket(code, at) + 1;
    opts = code.slice(at, end);
    gaps[1] = /^\s*,\s*/.exec(code.slice(end))?.[0] ?? '';
    at = end + gaps[1].length;
  }
  const fn = /^async\s*\(([^)]*)\)\s*=>\s*\{/.exec(code.slice(at));
  if (!fn) return undefined;
  return {
    0: code.slice(0, at + fn[0].length),
    start: m[0].slice(0, title),
    exported: !!m[1],
    name: m[2],
    title: m[3],
    ...(opts ? { opts } : {}),
    params: fn[1],
    gaps,
    fn: fn[0],
  };
}

/** A flow's head with what its block says now: each part that did not change, and what stands between them, as written. */
function withHead(
  had: FlowHead,
  b: { name: string; title: string; exported?: boolean; params: string },
  opts: string | undefined,
): string {
  const same = had.name === b.name && had.exported === !!b.exported;
  const start = same
    ? had.start
    : `${b.exported ? 'export ' : ''}const ${b.name} = flow(${had.start.split('(')[1]}`;
  const title = unquote(had.title) === b.title ? had.title : quote(b.title);
  const fn = had.params.trim() === b.params ? had.fn : `async (${b.params}) => {`;
  const [first, second] = had.gaps;
  return `${start}${title}${first}${opts ? `${opts}${second || first}` : ''}${fn}`;
}

/** The properties of an object literal written in code: key -> [value start, value end, property start, end]. */
function objectProps(
  text: string,
): Map<string, { value: Lit; vs: number; ve: number; ps: number; pe: number }> | undefined {
  let n: Lit;
  try {
    n = parseExpression(text) as unknown as Lit;
  } catch {
    return undefined;
  }
  if (n.type !== 'ObjectExpression') return undefined;
  const out = new Map<string, { value: Lit; vs: number; ve: number; ps: number; pe: number }>();
  for (const p of n.properties ?? []) {
    if (p.type !== 'ObjectProperty' || !p.key) return undefined;
    const v = (p as unknown as { value: Lit }).value;
    out.set((p.key.name ?? p.key.value) as string, {
      value: v,
      vs: v.start!,
      ve: v.end!,
      ps: p.start!,
      pe: p.end!,
    });
  }
  return out;
}

/** skip: true in a step's options (disabled, kept in the code). */
function skipIn(opts: string | undefined): boolean {
  const s = opts ? objectProps(opts)?.get('skip') : undefined;
  try {
    return !!s && fromLiteral(s.value) === true;
  } catch {
    return false;
  }
}

/** The block's own unnamed profile inside an options object (profile: { ... }), if it has one. */
function settingsIn(opts: string | undefined): Record<string, unknown> | undefined {
  const s = opts ? objectProps(opts)?.get('profile') : undefined;
  if (!s) return undefined;
  try {
    const v = fromLiteral(s.value);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** A block's table, as the table editor keeps it: rows of cells and where the names are. */
interface BlockTable {
  rows: unknown[][];
  header?: 'side';
}

/** table([...], { header }) written in code -> its rows; throws on anything else. */
function tableOf(n: Lit): BlockTable {
  const call = n as unknown as { type: string; callee?: { name?: string }; arguments?: Lit[] };
  if (call.type !== 'CallExpression' || call.callee?.name !== 'table') throw new Error('not a table');
  const [grid, opts] = call.arguments ?? [];
  if (grid?.type !== 'ArrayExpression') throw new Error('not a table');
  const rows = (grid.elements ?? []).map((r) => {
    if (r?.type !== 'ArrayExpression') throw new Error('a row is a list');
    return (r.elements ?? []).map((c) => cellOf(c as never));
  });
  let header: 'side' | undefined;
  if (opts) {
    const o = fromLiteral(opts) as { header?: string };
    if (Object.keys(o).some((k) => k !== 'header')) throw new Error('not a block table');
    if (o.header === 'side') header = 'side';
  }
  return { rows, ...(header ? { header } : {}) };
}

/** A block's table as code: table([...]) on one line per row. */
function tableCode(t: BlockTable): string {
  const cell = (v: unknown) => (v === undefined ? '' : JSON.stringify(v));
  return `table([${t.rows.map((r) => `[${r.map(cell).join(', ')}]`).join(', ')}]${t.header === 'side' ? ", { header: 'side' }" : ''})`;
}

/** The table inside an options object (table: table([...])), if it has one. */
function tableIn(opts: string | undefined): BlockTable | undefined {
  const p = opts ? objectProps(opts)?.get('table') : undefined;
  if (!p) return undefined;
  try {
    return tableOf(p.value);
  } catch {
    return undefined;
  }
}

/** What is said of a part of a map written in code, from the part's end: its comma, and a comment on its line. */
function beside(text: string, at: number): { end: number; comma: boolean } {
  let [end, comma] = [at, false];
  for (;;) {
    const from = end + (/^[ \t]*/.exec(text.slice(end)) as RegExpExecArray)[0].length;
    const rest = text.slice(from);
    const note = /^(?:\/\/[^\r\n]*|\/\*[^\r\n]*?\*\/)/.exec(rest)?.[0];
    if (rest[0] === ',' && !comma) {
      comma = true;
      end = from + 1;
    }
    // After the comma a comment is of this part only where the line ends with it.
    else if (note && (!comma || /^[ \t]*(?:\r?\n|$)/.test(rest.slice(note.length)))) end = from + note.length;
    else return { end, comma };
  }
}

/** The indent of a line of its own beside what stands at `at` in a map: that of its line, or a step in from the map's end. */
function lineIndent(text: string, at: number): string {
  const line = /(?:^|\n)([ \t]*)[^\n]*$/.exec(text.slice(0, at)) as RegExpExecArray;
  return line[0][0] === '\n' ? line[1] : `${/\n([ \t]*)\}$/.exec(text)?.[1] ?? ''}  `;
}

/** A part of a map as it is to be: its name, the one it has in the text (none: it is new), and its value from the value written there. */
interface MapPart {
  name: string;
  from?: string;
  value: (written?: string) => string;
}
/**
 * A map written in code with its parts as they are now: one that stays keeps how it is written and what is
 * said beside it and above it, one that goes takes that along, and a new one stands after the one in
 * front of it. Those that stay are in the order they have there.
 */
function withParts(text: string, parts: MapPart[]): string {
  const props = objectProps(text) ?? new Map();
  const entry = (p: MapPart) => `${toLiteral({ [p.name]: 0 }).slice(2, -5)}: ${p.value()}`;
  const stay = parts.filter((p) => p.from !== undefined);
  if (!stay.length) return parts.length ? `{ ${parts.map(entry).join(', ')} }` : '{}';
  /** The line break and the indent a part stands behind; none for one on the line of what is before it. */
  const line = (at: number) => /\r?\n[ \t]*$/.exec(text.slice(0, at))?.[0];
  const edits: { at: number; to: number; put: string }[] = [];
  for (const [name, p] of props)
    if (!stay.some((x) => x.from === name)) {
      const above = line(p.ps)
        ? /(?:\r?\n[ \t]*(?:\/\/[^\r\n]*|\/\*(?:(?!\*\/)[\s\S])*\*\/))*\r?\n[ \t]*$/
        : /[ \t]*$/;
      const at = (above.exec(text.slice(0, p.ps)) as RegExpExecArray).index;
      const { end } = beside(text, p.pe);
      // Its line stays for what else stands on it, and where the line in front ends in a comment.
      const [, gap, next] = /^([ \t]*)([^\r\n]?)/.exec(text.slice(end)) as RegExpExecArray;
      const holds = !!next && !!line(p.ps) && (next !== '}' || /\/\/[^\r\n]*$/.test(text.slice(0, at)));
      edits.push({ at, to: holds ? end + gap.length : end, put: holds ? line(p.ps)! : '' });
    }
  for (const x of stay) {
    const p = props.get(x.from as string)!;
    if (x.name !== x.from) edits.push({ at: p.ps, to: p.vs, put: entry({ ...x, value: () => '' }) });
    const [was, now] = [text.slice(p.vs, p.ve), x.value(text.slice(p.vs, p.ve))];
    if (was !== now) edits.push({ at: p.vs, to: p.ve, put: now });
  }
  // The new ones, by the part each stands after: none for those in front of every one that stays.
  const after = new Map<string | undefined, string[]>();
  let before: string | undefined;
  for (const x of parts)
    if (x.from !== undefined) before = x.from;
    else after.set(before, [...(after.get(before) ?? []), entry(x)]);
  for (const [name, fresh] of after) {
    const p = name === undefined ? undefined : props.get(name)!;
    const { end, comma } = beside(text, p?.pe ?? 1);
    const first = p ?? [...props.values()][0];
    // A comment to the line's end holds nothing: what comes after it stands on a line of its own.
    const own =
      line(first.ps) ??
      (/\/\/[^\r\n]*$/.test(text.slice(p?.pe ?? 1, end)) ? `\n${lineIndent(text, first.ps)}` : ' ');
    if (p && !comma) edits.push({ at: p.pe, to: p.pe, put: ',' });
    const last = !p || comma ? ',' : '';
    edits.push({ at: end, to: end, put: `${fresh.map((x) => own + x).join(',')}${last}` });
  }
  // From the end; at one place what went is out first, and what stands behind another goes in before it.
  let out = text;
  for (const e of edits.reverse().sort((a, b) => b.at - a.at || b.to - a.to))
    out = out.slice(0, e.at) + e.put + out.slice(e.to);
  const closed = beside(text, [...props.values()].at(-1)!.pe).comma;
  return closed ? out : out.replace(/,(\s*\})$/, '$1');
}

/** opts with one property's value text replaced, added, or removed (text undefined). */
function withProp(opts: string | undefined, key: string, text: string | undefined): string | undefined {
  const props = opts ? objectProps(opts) : undefined;
  if (!opts || !props) return text !== undefined ? `{ ${key}: ${text} }` : opts;
  const cur = props.get(key);
  if (cur && text !== undefined) return opts.slice(0, cur.vs) + text + opts.slice(cur.ve);
  if (cur) {
    const rest = [...props.keys()].filter((k) => k !== key);
    return rest.length
      ? withParts(
          opts,
          rest.map((k) => ({ name: k, from: k, value: (written) => written as string })),
        )
      : undefined;
  }
  if (text === undefined) return opts;
  const inner = opts.slice(1).trimStart();
  return `{ ${key}: ${text}${inner.startsWith('}') ? ' ' : ', '}${inner}`;
}

/** What a flow's options say it takes: its inputs where they are written out, else the code that gives them. */
function inputsIn(opts: string | undefined): { inputs?: Inputs; inputsCode?: string } {
  const p = opts ? objectProps(opts)?.get('inputs') : undefined;
  if (!opts || !p) return {};
  try {
    const inputs = fromLiteral(p.value) as Record<string, { kind?: unknown } | null>;
    if (!Object.keys(inputs).length) return {};
    if (Object.values(inputs).every((x) => typeof x?.kind === 'string')) return { inputs: inputs as Inputs };
  } catch {
    // Worked out in code: kept as it is.
  }
  return { inputsCode: opts.slice(p.vs, p.ve) };
}

/** Whether a flow takes the same inputs, in the same order; an empty map of them is none. */
const sameInputs = (a: Inputs = {}, b: Inputs = {}): boolean =>
  isDeepStrictEqual(Object.keys(a), Object.keys(b)) && isDeepStrictEqual(a, b);

type Parts = Record<string, unknown>;
/** The names the parts of a map have now that have another in the text, each with that one. */
type Renamed = Record<string, string>;

/**
 * The parts of a map as they are now, over what they are in the text: one that did not change keeps how it is
 * written, and one that did is written by `change`.
 */
function partsNow(
  was: Parts,
  now: Parts,
  from: Renamed = {},
  change = (_written: string, _was: unknown, x: unknown): string => toLiteral(x),
): MapPart[] {
  const moved = new Set(Object.values(from));
  return Object.entries(now).map(([name, x]): MapPart => {
    const old = from[name] ?? (moved.has(name) ? undefined : name);
    if (old === undefined || !(old in was)) return { name, value: () => toLiteral(x) };
    const value = (written = '{}') =>
      isDeepStrictEqual(was[old], x) ? written : change(written, was[old], x);
    return { name, from: old, value };
  });
}

/**
 * opts with a map of maps in it (a flow's inputs, its sets) as it is now, each part that did not change as it is
 * written; `from` and `inner`: the names in the text of what has another name now, in it and in each map of it.
 * Those that stand in another order are written anew.
 */
function withMaps(
  opts: string | undefined,
  key: string,
  was: Parts,
  now: Parts | undefined,
  { from, inner = {} }: { from?: Renamed; inner?: Renamed } = {},
): string | undefined {
  if (!now || !Object.keys(now).length) return withProp(opts, key, undefined);
  const parts = partsNow(was, now, from, (written, a, b) => {
    // The order of its own parts says nothing: those it had stay first.
    const had = Object.keys(a as Parts);
    const at = (k: string) => (had.includes(inner[k] ?? k) ? had.indexOf(inner[k] ?? k) : had.length);
    const own = Object.entries(b as Parts).sort(([x], [y]) => at(x) - at(y));
    return withParts(written, partsNow(a as Parts, Object.fromEntries(own), inner));
  });
  const [stay, order] = [parts.flatMap((p) => p.from ?? []), Object.keys(was)];
  const kept = stay.length && stay.every((n, i) => !i || order.indexOf(stay[i - 1]) < order.indexOf(n));
  const cur = opts ? objectProps(opts)?.get(key) : undefined;
  return withProp(
    opts,
    key,
    opts && cur && kept ? withParts(opts.slice(cur.vs, cur.ve), parts) : toLiteral(now),
  );
}

/** opts with its unnamed profile replaced, added, or removed (an empty one). */
function withSettings(
  opts: string | undefined,
  settings: Record<string, unknown> | undefined,
): string | undefined {
  return withProp(
    opts,
    'profile',
    settings && Object.keys(settings).length ? toLiteral(settings) : undefined,
  );
}

/**
 * The log container's options: done, failed, ifItFails, name and type (text), screenshot (true or
 * false) and settings (a literal). Anything else keeps the whole call as code.
 */
function logOptions(text: string | undefined): Partial<Extract<Block, { kind: 'log' }>> | undefined {
  if (!text) return {};
  const t = text.trim();
  const props = objectProps(t);
  if (!props) return undefined;
  const out: Record<string, unknown> = {};
  const around: Holder['around'] = {};
  for (const [k, p] of props) {
    // Steps to run when it is done or when it fails: `done: async () => { ... }`.
    if (k === 'done' || k === 'failed') {
      const fn = p.value as unknown as { type: string; async?: boolean; params?: unknown[]; body?: Lit };
      if (fn.type === 'ArrowFunctionExpression' || fn.type === 'FunctionExpression') {
        if (!fn.async || fn.params?.length || fn.body?.type !== 'BlockStatement') return undefined;
        const { body, said } = parseBody(t.slice(fn.body.start! + 1, fn.body.end! - 1));
        out[`${k}Steps`] = body;
        around[`${k}Steps`] = said;
        continue;
      }
    }
    if (k === 'table') {
      try {
        out.table = tableOf(p.value);
        continue;
      } catch {
        return undefined;
      }
    }
    let v: unknown;
    try {
      v = fromLiteral(p.value);
    } catch {
      return undefined;
    }
    // An option as its part says (a text, a tick, the block's own profile, a named profile).
    const part = optionParts('log').find((x) => x.option === k && fits(x.kind, v));
    if (part) out[part.key] = v;
    // A picture of part of the screen: { of: 'the "Total" Section', around: 20 }.
    else if (
      k === 'screenshot' &&
      v &&
      typeof v === 'object' &&
      typeof (v as { of?: unknown }).of === 'string' &&
      Object.keys(v).every(
        (x) => x === 'of' || (x === 'around' && typeof (v as { around?: unknown }).around === 'number'),
      )
    )
      out[k] = v;
    else return undefined;
  }
  if (out.ifItFails === 'stop') delete out.ifItFails;
  else if (out.ifItFails && !['soft', 'ignore'].includes(out.ifItFails as string)) return undefined;
  if (out.type === 'log') delete out.type;
  if (out.screenshot === false) delete out.screenshot;
  if (out.skip === false) delete out.skip;
  return { ...out, around };
}

const SCREEN_HEAD = new RegExp(
  String.raw`^(?:(?:const|let)\s+(\w+)\s*=\s*)?await\s+screen\(\s*${STR}\s*,\s*async\s*\(\s*\)\s*=>\s*\{`,
);

/** A loop in code: one of its part's keywords, then its head in parentheses. */
const LOOP_HEAD = new RegExp(String.raw`^(${choicesOf('loop', 'keyword').join('|')})\s*\(`);
const REPEAT_HEAD = /^(?:(?:const|let)\s+(\w+)\s*=\s*)?await\s+repeat\(/;
const LOCK_HEAD = /^(?:(?:const|let)\s+(\w+)\s*=\s*)?await\s+lock\(/;

/** The lock block's options, each as its part says (the key a text, slots, gap and weight numbers). Anything else stays code. */
function lockOptions(
  text: string,
): Pick<Extract<Block, { kind: 'lock' }>, 'key' | 'slots' | 'gap' | 'weight'> | undefined {
  const props = objectProps(text.trim());
  if (!props) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, p] of props) {
    let v: unknown;
    try {
      v = fromLiteral(p.value);
    } catch {
      return undefined;
    }
    const part = optionParts('lock').find((x) => x.option === k && fits(x.kind, v));
    if (!part) return undefined;
    out[part.key] = v;
  }
  return typeof out.key === 'string' ? (out as { key: string }) : undefined;
}

/** Whether a value read from an options object is one a part of this kind holds. */
function fits(kind: string, v: unknown): boolean {
  if (kind === 'text' || kind === 'form') return typeof v === 'string';
  if (kind === 'number') return typeof v === 'number';
  if (kind === 'flag') return typeof v === 'boolean';
  if (kind === 'settings') return !!v && typeof v === 'object' && !Array.isArray(v);
  return false;
}

/** await repeat(SLOT, async (params) => { ... }) -> the slot's parts, or undefined. */
function repeatSlot(
  arg: string,
):
  | Pick<
      Extract<Block, { kind: 'repeat' }>,
      'slot' | 'value' | 'bottom' | 'counter' | 'extra' | 'settings' | 'context' | 'skip'
    >
  | undefined {
  const a = arg.trim();
  if (!a.startsWith('{')) return { slot: 'times', value: a };
  if (matchBracket(a, 0) !== a.length - 1) return undefined;
  const out: Record<string, string> = {};
  const extra: string[] = [];
  for (const part of splitTopLevel(a.slice(1, -1))) {
    const m = /^\s*(\w+)\s*:\s*([\s\S]+?)\s*$/.exec(part);
    if (!m) {
      if (part.trim()) return undefined;
      continue;
    }
    if (
      REPEAT_SLOTS.some((x) => x.option === m[1]) ||
      ['check', 'counter', 'profile', 'context'].includes(m[1]) ||
      // One worked out in code stays as it is written.
      (m[1] === 'skip' && m[2] === 'true')
    )
      out[m[1]] = m[2];
    else extra.push(`${m[1]}: ${m[2]}`);
  }
  if (out.context && out.context !== 'true' && out.context !== 'false') return undefined;
  // One slot: the option of repeat() that holds it says which.
  const kinds = REPEAT_SLOTS.filter((x) => x.option in out);
  if (kinds.length !== 1) return undefined;
  const [slot] = kinds;
  let table: BlockTable | undefined;
  if ('over' in slot && slot.over === 'rows' && /^table\(/.test(out[slot.option]))
    try {
      table = tableOf(parseExpression(out[slot.option]) as unknown as Lit);
    } catch {
      return undefined;
    }
  if (out.check && !/^['"](top|bottom)['"]$/.test(out.check)) return undefined;
  if (out.counter && !/^(['"])\w+\1$/.test(out.counter)) return undefined;
  let settings: Record<string, unknown> | undefined;
  if (out.profile)
    try {
      settings = fromLiteral(parseExpression(out.profile) as unknown as Lit) as Record<string, unknown>;
    } catch {
      return undefined;
    }
  return {
    ...(settings ? { settings } : {}),
    ...(table ? { table } : {}),
    slot: slot.slot,
    ...(out.context === 'true' ? { context: true } : {}),
    ...(out.skip === 'true' ? { skip: true } : {}),
    value: table ? '' : out[slot.option],
    ...(out.check?.includes('bottom') ? { bottom: true } : {}),
    ...(out.counter ? { counter: out.counter.slice(1, -1) } : {}),
    ...(extra.length ? { extra: extra.join(', ') } : {}),
  };
}

/** Split on top-level commas (outside brackets and strings). */
function splitTopLevel(src: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let j = 0; j < src.length; ) {
    const c = src[j];
    if (c === '"' || c === "'" || c === '`') {
      j = skipString(src, j);
      continue;
    }
    if ('([{'.includes(c)) {
      j = matchBracket(src, j) + 1;
      continue;
    }
    if (c === ',') {
      out.push(src.slice(start, j));
      start = j + 1;
    }
    j++;
  }
  out.push(src.slice(start));
  return out;
}

/** The arguments of a call; a comma behind the last one is none. */
function argsIn(src: string): string[] {
  const args = splitTopLevel(src);
  return args.length > 1 && !args.at(-1)!.trim() ? args.slice(0, -1) : args;
}

function parseStatement(stmt: string): Block {
  const { code } = lead(stmt);
  let m: RegExpExecArray | null;
  const tryBody = (head: { 0: string }, closeRe: RegExp) => {
    const open = head[0].length - 1;
    const { head: h, inner, afterBrace } = bodyParts(code, open);
    const cm = closeRe.exec(afterBrace);
    if (!cm) return undefined;
    const { body, said } = parseBody(inner);
    const own = { head: stmt.slice(0, stmt.length - code.length) + h, close: afterBrace };
    return { holds: { ...own, body, around: { body: said } }, cm };
  };
  try {
    const own = ownStepCall(code);
    const st = own && stepBlock(code, own);
    if (st?.head !== undefined) st.head = stmt.slice(0, stmt.length - code.length) + st.head;
    if (st) return container(st, stmt);
    const tb = own && tableBlock(code, own);
    if (tb) return container(tb, stmt);
    if ((m = SCREEN_HEAD.exec(code))) {
      const p = tryBody(m, RE.closeLog);
      const props = p?.cm[1] ? objectProps(p.cm[1].trim()) : new Map();
      const look = props?.get('look');
      const lookValue = look ? (fromLiteral(look.value) as string) : undefined;
      if (
        p &&
        props &&
        [...props.keys()].every((k) => k === 'look') &&
        (!look || typeof lookValue === 'string')
      )
        return container(
          {
            kind: 'screen',
            name: unquote(m[2]),
            ...(lookValue && lookValue !== 'elements' ? { look: lookValue } : {}),
            ...(m[1] ? { saveAs: m[1] } : {}),
            ...p.holds,
          },
          stmt,
        );
    }
    if ((m = LOCK_HEAD.exec(code))) {
      // await lock({ key, slots, gap, weight }, async () => { ... });
      const open = m[0].length - 1;
      const close = matchBracket(code, open);
      const args = argsIn(code.slice(open + 1, close));
      const fn = args.length === 2 ? /^\s*async\s*\(\s*\)\s*=>\s*\{/.exec(args[1]) : null;
      const o = fn ? lockOptions(args[0]) : undefined;
      if (fn && o && /^\)\s*;?\s*$/.test(code.slice(close))) {
        const braceAt = open + 1 + args[0].length + 1 + fn[0].length - 1;
        const { head: h, inner, afterBrace } = bodyParts(code, braceAt);
        if (RE.closeTest.test(afterBrace)) {
          const { body, said } = parseBody(inner);
          return container(
            {
              kind: 'lock',
              ...o,
              ...(m[1] ? { saveAs: m[1] } : {}),
              body,
              head: stmt.slice(0, stmt.length - code.length) + h,
              around: { body: said },
              close: afterBrace,
            },
            stmt,
          );
        }
      }
    }
    if ((m = REPEAT_HEAD.exec(code))) {
      // await repeat(SLOT, async (...) => { ... });
      const open = m[0].length - 1;
      const close = matchBracket(code, open);
      const args = argsIn(code.slice(open + 1, close));
      const fn = args.length === 2 ? /^\s*async\s*\(([^)]*)\)\s*=>\s*\{/.exec(args[1]) : null;
      const slot = fn ? repeatSlot(args[0]) : undefined;
      if (fn && slot && /^\)\s*;?\s*$/.test(code.slice(close))) {
        const braceAt = open + 1 + args[0].length + 1 + fn[0].length - 1;
        const { head: h, inner, afterBrace } = bodyParts(code, braceAt);
        if (RE.closeTest.test(afterBrace)) {
          const { body, said } = parseBody(inner);
          return container(
            {
              kind: 'repeat',
              ...slot,
              ...(fn[1].trim() ? { params: fn[1].trim() } : {}),
              ...(m[1] ? { saveAs: m[1] } : {}),
              body,
              head: stmt.slice(0, stmt.length - code.length) + h,
              around: { body: said },
              close: afterBrace,
            },
            stmt,
          );
        }
      }
    }
    if ((m = RE.log.exec(code))) {
      const p = tryBody(m, RE.closeLog);
      const o = p ? logOptions(p.cm[1]) : undefined;
      if (p && o)
        return container(
          {
            kind: 'log',
            message: unquote(m[3]),
            ...o,
            // ensure(...) and verify(...) wrap steps: the log block's type.
            ...(m[2] !== 'log' ? { type: m[2] } : {}),
            ...(m[1] ? { saveAs: m[1] } : {}),
            ...p.holds,
            around: { ...p.holds.around, ...o.around },
          },
          stmt,
        );
    }
    if ((m = RE.group.exec(code))) {
      const p = tryBody(m, RE.closeCall);
      if (p) {
        return container(
          {
            kind: 'group',
            title: unquote(m[1]),
            ...(p.cm[1] ? { box: true } : {}),
            ...(p.cm[2] ? { skip: true } : {}),
            ...p.holds,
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
            ...p.holds,
          },
          stmt,
        );
      }
    }
    if ((m = RE.parked.exec(code))) {
      const p = tryBody(m, RE.closeTest);
      // One that holds no step has no loose block to show it: it is the code it is.
      if (p?.holds.body.length) return container({ kind: 'parked', ...p.holds }, stmt);
    }
    if ((m = RE.describe.exec(code))) {
      const p = tryBody(m, RE.closeTest);
      if (p) {
        return container(
          {
            kind: 'describe',
            title: unquote(m[2]),
            ...(m[1] ? { mod: m[1].slice(1) } : {}),
            ...p.holds,
          },
          stmt,
        );
      }
    }
    const flow = flowHead(code);
    if (flow) {
      // Its options, before its steps or after them: kept as written, read for the block.
      const p = tryBody(flow, /^\}\s*(?:,\s*(\{[\s\S]*\}))?\s*,?\s*\)\s*;?\s*$/);
      const opts = flow.opts ?? p?.cm[1];
      const props = opts ? objectProps(opts) : undefined;
      const takes = inputsIn(opts);
      let sets: Record<string, Record<string, unknown>> | undefined;
      let asTest = false;
      let box = false;
      let ok = !!p && (!opts || !!props) && !(flow.opts && p.cm[1]);
      try {
        if (props?.get('sets')) sets = fromLiteral(props.get('sets')!.value) as typeof sets;
        if (props?.get('test')) asTest = fromLiteral(props.get('test')!.value) === true;
        if (props?.get('box')) box = fromLiteral(props.get('box')!.value) === true;
      } catch {
        ok = false;
      }
      if (p && ok) {
        return container(
          {
            kind: 'flow',
            name: flow.name,
            title: unquote(flow.title),
            params: flow.params.trim(),
            ...(flow.exported ? { exported: true } : {}),
            ...(box ? { box: true } : {}),
            ...(opts ? { opts } : {}),
            ...takes,
            ...(sets ? { sets } : {}),
            ...(asTest ? { asTest: true } : {}),
            ...p.holds,
          },
          stmt,
        );
      }
    }
    if ((m = LOOP_HEAD.exec(code))) {
      const pc = matchBracket(code, m[0].length - 1);
      const rest = code.slice(pc + 1);
      const bm = /^\s*\{/.exec(rest);
      if (bm) {
        const open = pc + 1 + bm[0].length - 1;
        const { head, inner, afterBrace } = bodyParts(code, open);
        if (/^\}\s*$/.test(afterBrace)) {
          const { body, said } = parseBody(inner);
          return container(
            {
              kind: 'loop',
              keyword: m[1] as Extract<Block, { kind: 'loop' }>['keyword'],
              head_: code.slice(m[0].length, pc),
              body,
              head: stmt.slice(0, stmt.length - code.length) + head,
              around: { body: said },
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
        const { body, said } = parseBody(code.slice(open + 1, close));
        const after = code.slice(close);
        const leadText = stmt.slice(0, stmt.length - code.length);
        const cond = code.slice(code.indexOf('(') + 1, pc);
        const { said: asked, ...ask } = askedBy(cond);
        const around: Holder['around'] = { ...(asked ? { question: asked } : {}), body: said };
        const base = {
          kind: 'if' as const,
          cond,
          ...ask,
          body,
          head: leadText + code.slice(0, open + 1),
          around,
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
                {
                  ...base,
                  elseHead: em[0] + '{',
                  else: eb.body,
                  around: { ...around, else: eb.said },
                  close: rest.slice(ec),
                },
                stmt,
              );
            }
          } else if (/^if\s*\(/.test(rest)) {
            // else if: the else branch holds one nested condition.
            const nested = parseStatement(rest);
            return container(
              {
                ...base,
                // No brace of its own: it is written so as long as that condition is all it holds.
                elseHead: em[0],
                else: [nested],
                close: '',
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

/** Why a name a block has in code is none ("two words", "new"); undefined for a block whose name is right, or that has none. */
export function notAName(b: Block): string | undefined {
  const key = nameKey(b.kind);
  const name = key && (b as unknown as Record<string, string | undefined>)[key];
  if (!name || (/^\w+$/.test(name) && babel(`const ${name} = 1;`))) return undefined;
  return `"${name}" is no name in code: write it in letters, digits and _, not beginning with a digit, and none of the language's own words`;
}

/** A name that code has twice in one place, as a step copied with its name is: no test of the file loads. None: undefined. */
export function twiceNamed(text: string): string | undefined {
  try {
    const file = parseBabel(text, { ...BABEL, errorRecovery: true } as unknown as Parameters<
      typeof parseBabel
    >[1]);
    const twice = file.errors?.find((e) => (e as { reasonCode?: string }).reasonCode === 'VarRedeclaration');
    return /'([^']+)'/.exec(String((twice as { message?: string } | undefined)?.message))?.[1];
  } catch {
    // Text that is no code is said elsewhere.
    return undefined;
  }
}

/** Every list of steps a block holds, in the order they are written. */
export function stepLists(b: Block): Block[][] {
  return STEP_PLACES.map((place) => (b as Held)[place]).filter((l): l is Block[] => !!l);
}

/** A parked(...) below the file's top level stays the code it is. */
function unparkInside(b: Block): void {
  for (const list of stepLists(b)) {
    list.forEach((x, k) => {
      if (x.kind === 'parked')
        list[k] = container(
          { kind: 'code', code: lead(cutAfter(x.raw!).text).code.replace(/\s+$/, '') },
          x.raw!,
        );
      else unparkInside(x);
    });
  }
}

/** Names of the flows defined anywhere in the blocks. */
function flowNames(blocks: Block[], out = new Set<string>()): Set<string> {
  for (const b of blocks) {
    if (b.kind === 'flow') out.add(b.name);
    for (const list of stepLists(b)) flowNames(list, out);
  }
  return out;
}

const CALL = /^(?:(?:const|let)\s+(\w+)\s*=\s*)?await\s+([A-Za-z_$][\w$]*)\(/;

/** A code block that awaits a known flow becomes a flow-call block. */
const BACKGROUND = new RegExp(
  String.raw`^inBackground\(\s*${STR}\s*,\s*(?:async\s*)?\(\s*\)\s*=>\s*([A-Za-z_$][\w$]*)\(`,
);

function asCall(b: Block, names: Set<string>): Block {
  if (b.kind !== 'code') return b;
  // inBackground('Name', () => flow(args)): the flow's call block, run in the background.
  const bg = BACKGROUND.exec(b.code);
  if (bg && names.has(bg[2])) {
    const open = bg[0].length - 1;
    const close = matchBracket(b.code, open);
    if (/^\)\s*\)\s*;?\s*$/.test(b.code.slice(close)))
      return container(
        { kind: 'call', name: bg[2], args: b.code.slice(open + 1, close).trim(), background: unquote(bg[1]) },
        b.raw!,
      );
  }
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
    const held = c as Held;
    for (const place of STEP_PLACES) if (held[place]) held[place] = linkCalls(held[place], names);
    return c;
  });
}

/**
 * Parse a spec into blocks. Calls to flows (defined in the file, or named in
 * `flows`, such as ones imported from the project's own flow files) become
 * flow-call blocks.
 */
export function parseSpec(src: string, opts: { flows?: string[] } = {}): SpecModel {
  const { stmts, trailer } = splitStatements(src);
  const blocks = stmts.map(blockOf);
  // Loose blocks are parked at the file's top level only: further in, parked(...) is ordinary code.
  for (const b of blocks) if (b.kind !== 'parked') unparkInside(b);
  const names = flowNames(blocks, new Set(opts.flows));
  return { blocks: names.size ? linkCalls(blocks, names) : blocks, trailer };
}

/** The lines (from 1) of a file's parked blocks: what they hold is never a test or a flow of the file. */
export function parkedLines(src: string): Set<number> {
  const out = new Set<number>();
  let at = 0;
  for (const b of parseSpec(src).blocks) {
    const raw = b.raw ?? '';
    const start = src.indexOf(raw, at);
    if (start < 0) break;
    if (b.kind === 'parked') {
      const text = raw.trimStart();
      const first = src.slice(0, start + raw.length - text.length).split('\n').length;
      const n = text.split('\n').length;
      for (let k = 0; k < n; k++) out.add(first + k);
    }
    at = start + raw.length;
  }
  return out;
}

/** Flows a spec imports from the project's own files (relative imports that define them). */
export function importedFlows(src: string, read: (spec: string) => string | undefined): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"]/g)) {
    const text = read(m[2]);
    if (!text) continue;
    const defined = new Set([...text.matchAll(/(?:export\s+)?const\s+(\w+)\s*=\s*flow\(/g)].map((x) => x[1]));
    for (const part of m[1].split(',')) {
      const [orig, alias] = part.trim().split(/\s+as\s+/);
      if (orig && defined.has(orig)) out.push(alias ?? orig);
    }
  }
  return out;
}

// ---------- emitting ----------

/** Where text is written: its indent, and one step further in as the file writes it. */
interface At {
  ind: string;
  unit: string;
  /** Whether the file ends its statements with a semicolon. */
  signed: boolean;
}
const deeper = (at: At, ind = at.ind): At => ({ ...at, ind: ind + at.unit });

/** The indent of the line a text ends on, where nothing else stands on it: where the brace behind it closes. */
const closesAt = (text = ''): string | undefined => /\n([ \t]*)$/.exec(text)?.[1];

/** Whether a text ends in a comment that takes in whatever is put behind it on its line. */
const NOTED = /\/\/[^\n]*$/;

/** A sign that, where a line begins with it, goes on with the line before if nothing ended that. */
const GOES_ON = /^[([`/+*-]/;
/** How many statements a text is; none where it cannot be read. */
const statements = (text: string): number => babel(text)?.program.body.length ?? 0;

/** Steps one behind the other; `front`: the comment behind the brace they stand after. */
function emitBody(blocks: Block[], at: At, front = ''): string {
  let out = '';
  let before = front;
  for (const b of blocks) {
    let text = emitBlock(b, at);
    const { lead: over, code, sign } = lead(text);
    // Code that begins on the line of what stood before it gets a line of its own where it cannot
    // follow what stands before it now, and so does the `if` of an `else if` put elsewhere.
    const beside = !over.includes('\n');
    const cannot =
      NOTED.test(before) || (/\S/.test(before) && !before.endsWith(';') && !babel(before + text));
    if (beside && (cannot || (at.ind && b.kind === 'if' && text.startsWith('if'))))
      text = `\n${at.ind}${text.trimStart()}`;
    // Without a semicolon in front of it, what begins with such a sign says that it begins something new.
    else if (!sign && GOES_ON.test(code) && statements(before + text) < statements(before) + statements(text))
      text = `${over};${code}`;
    out += text;
    before = text;
  }
  return out;
}

/** Where the steps of each place stood in a block's text as it was read; none where the block was not read from one. */
const stepsAt = (sig = ''): { [place in Place]?: [number, number] } => JSON.parse(sig.split('\n')[1] ?? '{}');

/** Whether a block's own fields are the ones its text says. */
const sameFields = (b: Block): boolean => b.raw !== undefined && !!b.sig?.startsWith(`${sigOf(b)}\n`);

/**
 * Whether the steps a block holds in these places are the ones its own text has there, each as it is
 * written: none taken out, put in, moved or changed.
 */
function sameSteps(b: Block, places: readonly (keyof Held)[]): boolean {
  const { raw, sig } = b;
  if (raw === undefined || sig === undefined) return false;
  const at = stepsAt(sig);
  return places.every((place) => {
    // A step with none under it says so with an empty list or with no list.
    const list = (b as Held)[place] ?? (b.kind === 'step' ? [] : undefined);
    const was = at[place] ?? (b.kind === 'step' ? [0, 0] : undefined);
    if (!list || !was) return !list && !was;
    return list.map((x) => x.raw).join('') === raw.slice(...was) && list.every(asWritten);
  });
}

/** Whether a block stands as its own text says: its fields, and the steps in each of its places. */
const asWritten = (b: Block): boolean => sameFields(b) && sameSteps(b, STEP_PLACES);

/** The indent a statement stands at in its own text: of the line it begins on, else of the one that closes it. */
const indentOf = (raw: string): string | undefined =>
  (/\n([ \t]*);?$/.exec(lead(raw).lead) ?? /\n([ \t]*)[)\]}][^\n]*$/.exec(raw))?.[1];

/** The texts in backticks of a statement, from sign to sign: what a line holds there is no indent. */
function inBackticks(raw: string): { start: number; end: number }[] {
  if (!raw.includes('`')) return [];
  // Babel's words for a piece that ends at a value, and for the last one.
  return (babel(raw)?.tokens ?? []).filter(
    (t) => typeof t.type !== 'string' && ['...${', '...`'].includes(t.type.label),
  );
}

/** A text with each line that stands at one indent, or further in, at another; one of a text in backticks (`kept`) stays. */
function shifted(
  text: string,
  old: string,
  ind: string,
  kept: { start: number; end: number }[] = [],
): string {
  if (old === ind) return text;
  return text.replace(/\n([ \t]*)(?![ \t\r\n])/g, (all, w: string, k: number) =>
    w.startsWith(old) && !kept.some((t) => t.start <= k && k < t.end)
      ? `\n${ind}${w.slice(old.length)}`
      : all,
  );
}

/**
 * A block's own text, a piece of it, or the code it says now, at the depth it stands now: a step moved into a
 * container (or out of one) keeps its text, each of its lines shifted to the new indent.
 */
function atDepth(raw: string, ind: string, text = raw): string {
  const old = indentOf(raw);
  if (old === undefined || old === ind) return text;
  // Where a text in backticks begins and ends is told by the whole a piece stands in.
  const at = raw.indexOf(text);
  const kept =
    at < 0 ? inBackticks(text) : inBackticks(raw).map((t) => ({ start: t.start - at, end: t.end - at }));
  return shifted(text, old, ind, kept);
}

/** New code at the depth it is put: its lines after the first go by the one that stands least far in. */
function atIndent(code: string, ind: string): string {
  const kept = inBackticks(code);
  const least = [...code.matchAll(/\n([ \t]*)(?=[^ \t\r\n])/g)]
    .filter((m) => !kept.some((t) => t.start <= m.index && m.index < t.end))
    .map((m) => m[1])
    .sort((a, b) => a.length - b.length)[0];
  return shifted(code, least ?? '', ind, kept);
}

/** What of a step's call stands behind its line and its options: the function around its nested steps, or the end. */
const CALL_END = /\s*,\s*async\s*\([^)]*\)\s*=>\s*\{$|\s*,?\s*\)\s*;?$/;

function emitBlock(b: Block, at: At): string {
  if (asWritten(b)) return atDepth(b.raw!, at.ind);
  const own = b.raw === undefined ? undefined : cutAfter(b.raw);
  const text = emitNew(own ? { ...b, raw: own.text } : b, at);
  // Code is as it was typed; what is written for a block ends as the file's own statements do.
  return (at.signed || b.kind === 'code' ? text : text.replace(/;$/, '')) + (own?.after ?? '');
}

/** A block whose fields or steps are not those of its text (`raw`, if it has one). */
function emitNew(b: Block, at: At): string {
  const { ind, unit } = at;
  const own = sameFields(b);
  const nl = `\n${ind}`;
  const kept = (text: string) => (b.raw === undefined ? text : atDepth(b.raw, ind, text));
  // What stands before its code (a comment, a blank line) stays, whatever the block says now.
  const start = b.raw === undefined ? nl : kept(lead(b.raw).lead);
  const { around, elseHead } = b as Holder & { elseHead?: string };
  /**
   * The steps of one of its places, with what stood around them: the comment behind the brace and what is
   * behind the last of them. They stand under the line their function closes on, or starts on, where its
   * call is laid out as it was (`laid`: its head), else under the block's own.
   */
  const holding = (place: Place, laid?: string): string => {
    const list = (b as Held)[place] ?? [];
    const { front, tail } = around?.[place] ?? { front: '', tail: undefined };
    let end = nl;
    if (tail !== undefined) end = laid === undefined ? shifted(tail, closesAt(tail) ?? ind, ind) : kept(tail);
    const under = laid === undefined ? ind : (closesAt(end) ?? /(?:^|\n)([ \t]*)[^\n]*$/.exec(laid)![1]);
    const steps = front + emitBody(list, deeper(at, under), front);
    // The brace gets a line of its own behind a comment, and behind a step on a line of its own that did not end there.
    const last = list.at(-1)?.raw;
    const stood = last && b.raw?.slice(...(stepsAt(b.sig)[place] ?? [0, 0])).endsWith(last);
    const alone = list.length && !(stood || (last && !lead(last).lead.includes('\n')));
    return steps + (!end.includes('\n') && (NOTED.test(steps) || alone) ? `\n${under}${end.trim()}` : end);
  };
  switch (b.kind) {
    case 'step': {
      const line = b.ifItFails ? withFailure(b.ifItFails, b.sentence) : b.sentence;
      {
        let opts = b.opts === undefined ? undefined : kept(b.opts);
        if (JSON.stringify(b.settings ?? {}) !== JSON.stringify(settingsIn(b.opts) ?? {}))
          opts = withSettings(opts, b.settings);
        if (JSON.stringify(b.table ?? null) !== JSON.stringify(tableIn(b.opts) ?? null))
          opts = withProp(opts, 'table', b.table?.rows.length ? tableCode(b.table) : undefined);
        if (!!b.skip !== skipIn(b.opts)) opts = withProp(opts, 'skip', b.skip ? 'true' : undefined);
        const call = own
          ? kept(b.head ?? b.raw!).replace(CALL_END, '')
          : `${start}${b.saveAs ? `const ${b.saveAs} = ` : ''}await pb(${quoteLine(line)}${opts ? `, ${opts}` : ''}`;
        // Steps nested under it run after the sentence, inside its step; a comment that stands there stays.
        const { front = '', tail = '' } = around?.body ?? {};
        if (!b.body?.length && !/\S/.test(front + tail)) return `${call});`;
        const framed = own && b.head !== undefined;
        const head = framed ? kept(b.head!) : `${call}, async (${b.params ?? ''}) => {`;
        return `${head}${holding('body', framed ? head : undefined)}${framed ? b.close : '});'}`;
      }
    }
    case 'table': {
      const cell = (v: unknown) => (v === undefined ? '' : JSON.stringify(v));
      const grid = b.rows.map((r) => `${nl}${unit.repeat(3)}[${r.map(cell).join(', ')}],`).join('');
      const to = b.saveTo ? ` ${b.saveTo}` : '';
      const sentence = quote(`save "{{table}}"${to} as "${b.saveAs.replace(/["\\]/g, '\\$&')}"`);
      const [one, two] = [`${nl}${unit}`, `${nl}${unit}${unit}`];
      return `${start}await pb(${sentence}, {${one}with: {${two}table: table([${grid}${two}]${b.header === 'side' ? ", { header: 'side' }" : ''}),${one}},${nl}});`;
    }
    case 'call':
      if (b.background) return `${start}inBackground(${quote(b.background)}, () => ${b.name}(${b.args}));`;
      return `${start}${b.saveAs ? `const ${b.saveAs} = ` : ''}await ${b.name}(${b.args});`;
    case 'code':
      return `${start}${(b.raw === undefined ? atIndent(b.code, ind) : kept(b.code)).trimStart()}`;
    case 'data': {
      const exp = b.exported ? 'export ' : '';
      if (b.format === 'json') {
        const text = JSON.stringify(JSON.parse(b.text), null, unit).replace(/\n/g, `\n${ind}`);
        return `${start}${exp}const ${b.name} = ${text};`;
      }
      const tag = b.format === 'yaml' ? 'yaml' : '';
      return `${start}${exp}const ${b.name} = ${tag}\`${b.text.replace(/`/g, '\\`')}\`;`;
    }
    default:
      break;
  }
  const c = b as Container & Block;
  // Its text around the steps stays when its own fields did not change, nor the steps that stand in
  // that text: a question's before its body, those a log block holds for its end after it.
  const top = own && c.head && sameSteps(b, ['question']) ? kept(c.head) : '';
  const inner = holding('body', top || undefined);
  const end = own && c.close && sameSteps(b, ['doneSteps', 'failedSteps']) ? kept(c.close) : '';
  switch (b.kind) {
    case 'log': {
      const fnOf = (place: 'doneSteps' | 'failedSteps') => `async () => {${holding(place)}}`;
      // A type a helper of the library makes is written as that helper's call.
      const byHelper = LOG_HELPERS.includes(b.type ?? '');
      const head =
        top ||
        `${start}${b.saveAs ? `const ${b.saveAs} = ` : ''}await ${byHelper ? b.type : 'log'}(${quote(b.message)}, async () => {`;
      const o = [
        b.type && !byHelper ? `type: ${quote(b.type)}` : '',
        b.doneSteps ? `done: ${fnOf('doneSteps')}` : b.done ? `done: ${quote(b.done)}` : '',
        b.failedSteps ? `failed: ${fnOf('failedSteps')}` : b.failed ? `failed: ${quote(b.failed)}` : '',
        b.ifItFails ? `ifItFails: '${b.ifItFails}'` : '',
        b.name ? `name: ${quote(b.name)}` : '',
        b.screenshot ? `screenshot: ${b.screenshot === true ? 'true' : toLiteral(b.screenshot)}` : '',
        b.settings && Object.keys(b.settings).length ? `profile: ${toLiteral(b.settings)}` : '',
        b.profileName ? `profile: ${quote(b.profileName)}` : '',
        b.table?.rows.length ? `table: ${tableCode(b.table)}` : '',
        b.skip ? 'skip: true' : '',
      ].filter(Boolean);
      const close = end || `}${o.length ? `, { ${o.join(', ')} }` : ''});`;
      return `${head}${inner}${close}`;
    }
    case 'lock': {
      // Each option its part writes, in the part's order: a text quoted, a number as it is.
      const own = b as unknown as Record<string, unknown>;
      const o = optionParts('lock')
        .filter((p) => own[p.key] !== undefined)
        .map(
          (p) => `${p.option}: ${typeof own[p.key] === 'string' ? quote(own[p.key] as string) : own[p.key]}`,
        );
      const head =
        top ||
        `${start}${b.saveAs ? `const ${b.saveAs} = ` : ''}await lock({ ${o.join(', ')} }, async () => {`;
      const close = end || '});';
      return `${head}${inner}${close}`;
    }
    case 'screen': {
      const head =
        top ||
        `${start}${b.saveAs ? `const ${b.saveAs} = ` : ''}await screen(${quote(b.name)}, async () => {`;
      const close = end || `}${b.look ? `, { look: ${quote(b.look)} }` : ''});`;
      return `${head}${inner}${close}`;
    }
    case 'repeat': {
      const opts = [
        b.bottom ? `check: 'bottom'` : '',
        b.counter && b.counter !== 'pass' ? `counter: ${quote(b.counter)}` : '',
        b.extra ?? '',
        b.settings && Object.keys(b.settings).length ? `profile: ${toLiteral(b.settings)}` : '',
        b.skip ? 'skip: true' : '',
      ].filter(Boolean);
      // The slot is written under its option of repeat(); a slot over items may hand the item on as the context.
      const held = REPEAT_SLOTS.find((x) => x.slot === b.slot);
      const option = held?.option ?? b.slot;
      const over = held && 'over' in held ? held.over : undefined;
      const first =
        over === 'rows'
          ? `${option}: ${b.table?.rows.length ? tableCode(b.table) : b.value}`
          : `${option}: ${b.value}${over === 'items' && b.context ? ', context: true' : ''}`;
      const slot = b.slot === 'times' && !opts.length ? b.value : `{ ${[first, ...opts].join(', ')} }`;
      const head =
        top ||
        `${start}${b.saveAs ? `const ${b.saveAs} = ` : ''}await repeat(${slot}, async (${b.params ?? ''}) => {`;
      const close = end || '});';
      return `${head}${inner}${close}`;
    }
    case 'group': {
      const head = top || `${start}await step(${quote(b.title)}, async () => {`;
      const go = [b.box ? 'box: true' : '', b.skip ? 'skip: true' : ''].filter(Boolean);
      const close = end || `}${go.length ? `, { ${go.join(', ')} }` : ''});`;
      return `${head}${inner}${close}`;
    }
    case 'test': {
      const head =
        top || `${start}test${b.mod ? `.${b.mod}` : ''}(${quote(b.title)}, async (${b.fixtures}) => {`;
      return `${head}${inner}${end || '});'}`;
    }
    case 'parked': {
      const head = top || `${start}parked(async () => {`;
      return `${head}${inner}${end || '});'}`;
    }
    case 'describe': {
      const head = top || `${start}test.describe${b.mod ? `.${b.mod}` : ''}(${quote(b.title)}, () => {`;
      return `${head}${inner}${end || '});'}`;
    }
    case 'flow': {
      // Options as written, with the parts the block edits (inputs, box, sets, test) brought up to date.
      let opts = b.opts;
      const was = (key: string) => {
        try {
          const v = opts ? objectProps(opts)?.get(key) : undefined;
          return v ? fromLiteral(v.value) : undefined;
        } catch {
          return undefined;
        }
      };
      const { inputs = {} } = inputsIn(opts);
      if (!b.inputsCode && !sameInputs(inputs, b.inputs))
        opts = withMaps(opts, 'inputs', { ...inputs }, b.inputs && { ...b.inputs }, { from: b.inputsFrom });
      if (!!was('box') !== !!b.box) opts = withProp(opts, 'box', b.box ? 'true' : undefined);
      const sets = was('sets') as Parts | undefined;
      if (JSON.stringify(sets ?? null) !== JSON.stringify(b.sets ?? null))
        opts = withMaps(opts, 'sets', sets ?? {}, b.sets, { inner: b.inputsFrom });
      if (!!was('test') !== !!b.asTest) opts = withProp(opts, 'test', b.asTest ? 'true' : undefined);
      const over = c.head ? lead(c.head) : undefined;
      const had = over && flowHead(over.code);
      if (over && had) {
        // Options that stand after its steps stay there until they change: then they go before them.
        const after = !had.opts && opts === b.opts;
        const head = own ? c.head : `${over.lead}${withHead(had, b, after ? undefined : opts)}`;
        const close = had.opts || after || !b.opts ? c.close : c.close?.replace(/,\s*\{[\s\S]*\}/, '');
        return `${head}${holding('body', c.head)}${close}`;
      }
      // What it takes stands before its steps.
      return `${start}${b.exported ? 'export ' : ''}const ${b.name} = flow(${quote(b.title)}, ${opts ? `${opts}, ` : ''}async (${b.params}) => {${inner}});`;
    }
    case 'loop': {
      const head = top || `${start}${b.keyword} (${b.head_}) {`;
      return `${head}${inner}${end || '}'}`;
    }
    case 'if': {
      // A try or verify asks its question with steps: the condition is written from them, as a call
      // of the form's helper.
      const ask = b.question ? ASK_FORMS.find((f) => f.form === b.form) : undefined;
      const cond = ask
        ? `await ${ask.helper}(${quote(b.title ?? '')}, async () => {${holding('question')}})`
        : b.cond;
      const head = top || `${start}if (${cond}) {`;
      if (!b.else) return `${head}${inner}${end || '}'}`;
      // `else if` stays so while that condition is all the else holds: it stands at this depth.
      const [only, more] = b.else;
      const braced = !elseHead || elseHead.endsWith('{');
      if (!braced && only?.kind === 'if' && !more)
        return `${head}${inner}${kept(elseHead!)}${emitBlock(only, at).trimStart()}`;
      const or = own && elseHead && braced ? kept(elseHead) : '} else {';
      return `${head}${inner}${or}${holding('else', top || undefined)}${end || '}'}`;
    }
  }
  return '';
}

/** One step in, as the file writes it: how far its first nested step stands in from where what holds it closes; else two spaces. */
function unitOf(blocks: Block[]): string {
  for (const b of blocks)
    for (const [place, [from, to]] of b.raw && b.sig ? Object.entries(stepsAt(b.sig)) : []) {
      const step = to > from ? indentOf(b.raw!.slice(from, to)) : undefined;
      const holder = closesAt((b as Holder).around?.[place as Place]?.tail) ?? '';
      if (step && step !== holder && step.startsWith(holder)) return step.slice(holder.length);
    }
  return '  ';
}

/** Whether the file ends its statements with a semicolon: as its own do, else yes. */
function signedIn(blocks: Block[]): boolean {
  let bare = false;
  const signed = (list: Block[]): boolean =>
    list.some((b) => {
      const end = b.raw === undefined ? undefined : /\)(;?)(?:[ \t]*\/[/*].*)?$/.exec(b.raw)?.[1];
      if (end === '') bare = true;
      return !!end || stepLists(b).some(signed);
    });
  return signed(blocks) || !bare;
}

export function emitSpec(model: SpecModel): string {
  const signed = signedIn(model.blocks);
  const out = emitBody(model.blocks, { ind: '', unit: unitOf(model.blocks), signed }) + model.trailer;
  // The file's first statement begins it, unless blank lines stood before it there.
  const text = out.startsWith('\n') && !model.blocks[0]?.raw?.startsWith('\n') ? out.slice(1) : out;
  // An unchanged file is written back byte for byte; an edited one gains the imports it needs.
  if (model.blocks.every(asWritten)) return text;
  // What is new ends its lines as the file ends them.
  const was = model.blocks.map((b) => b.raw ?? '').join('') + model.trailer;
  const windows = was.includes('\r\n') && !/(?<!\r)\n/.test(was);
  const whole = withImports(text, was, signed);
  return windows ? whole.replace(/(?<!\r)\n/g, '\r\n') : whole;
}

/** The named profiles at a block: the one it is read under (what holds steps: the one in force at the end of them), and the one in force right behind it. */
interface UnderProfile {
  own?: string;
  behind?: string;
}

/**
 * The named profile at each block of a file, whichever way the file switches it on: what the one reader of a file's
 * steps (`spec-steps`) says of a line put in front of each block, behind the last and in between, in the text the
 * blocks make.
 */
export function profilesAt(model: SpecModel): Map<Block, UnderProfile> {
  const ASKED = 'the profile here ';
  let marks = 0;
  const found: { b: Block; before: number; end?: number; behind: number }[] = [];
  const withMarks = (blocks: Block[]): Block[] => {
    const mark = (): Block => ({ kind: 'step', sentence: `${ASKED}${marks++}` });
    const out = [mark()];
    for (const b of blocks) {
      const before = marks - 1;
      let end: number | undefined;
      const { canvas: _, ...copy } = b as Block & Held;
      for (const place of STEP_PLACES) {
        if (!copy[place]) continue;
        copy[place] = withMarks(copy[place]);
        if (place === 'body') end = marks - 1;
      }
      out.push(copy as Block, mark());
      found.push({ b, before, end, behind: marks - 1 });
    }
    return out;
  };
  const text = emitBody(withMarks(model.blocks), { ind: '', unit: '  ', signed: true });
  const calls = stepCalls(text).filter((c) => c.how === 'step');
  const at = new Map(calls.map((c, k) => [c.sentence, k]));
  const under = (mark: number, next = 0) => calls[at.get(`${ASKED}${mark}`)! + next]?.profile;
  return new Map(
    found.map(({ b, before, end, behind }) => [
      b,
      {
        own: b.kind === 'step' ? under(before, 1) : under(end ?? before),
        behind: under(behind),
      },
    ]),
  );
}

/** Names the blocks write that come from the package: added to its import when missing. */
const PACKAGE_NAMES = packageNames();

type Named = { name?: string; value?: string };
/** What of a statement says a name: of an import, of a value or of a function. */
interface Naming {
  type: string;
  importKind?: string;
  source?: Named;
  specifiers?: { type: string; local: Named; start: number; end: number }[];
  declarations?: { id: Named }[];
  declaration?: Naming;
  id?: Named;
}

/** What a text's statements name; where the whole cannot be read, those of each statement that can, at its place. */
function namingIn(text: string): Naming[] {
  const whole = babel(text)?.program.body as unknown as Naming[] | undefined;
  if (whole) return whole;
  let at = 0;
  return splitStatements(text).stmts.flatMap((one) => {
    const from = at;
    at += one.text.length + one.after.length;
    return ((babel(one.text)?.program.body ?? []) as unknown as Naming[]).map((s) => ({
      ...s,
      specifiers: s.specifiers?.map((x) => ({ ...x, start: x.start + from, end: x.end + from })),
    }));
  });
}

/** Whether a text's code uses a name of its own: calls it, asks a part of it, or puts it in front of a text in backticks. */
function usesIn(src: string): (name: string) => boolean {
  // What a comment or a text says is no code; where nothing reads the code, its words are all there is to go by.
  const tokens = babel(src)?.tokens.filter((t) => typeof t.type !== 'string');
  if (!tokens) return (n) => new RegExp(String.raw`(?<![.\w$])${n}[.(\x60]`).test(src);
  const word = (k: number) => (tokens[k] ? src.slice(tokens[k].start, tokens[k].end) : '');
  const names = new Set(
    tokens.flatMap((_, k) => (/^[.(`]/.test(word(k + 1)) && !/^\??\.$/.test(word(k - 1)) ? [word(k)] : [])),
  );
  return (n) => names.has(n);
}

/** The imports an edited file needs: of the names it did not use before (`was`), so one of its own is left alone. */
function withImports(text: string, was: string, signed: boolean): string {
  const [now, before] = [usesIn(text), usesIn(was)];
  const used = PACKAGE_NAMES.filter((n) => now(n) && !before(n));
  if (!used.length) return text;
  const said = namingIn(text);
  const has = new Set(
    said.flatMap((s) => {
      const d = s.declaration ?? s;
      const ids = [
        ...(s.specifiers ?? []).map((x) => x.local),
        ...(d.declarations ?? []).map((x) => x.id),
        d.id,
      ];
      return ids.map((x) => x?.name);
    }),
  );
  const missing = used.filter((n) => !has.has(n));
  if (!missing.length) return text;
  const last = said
    .filter((s) => s.source?.value === 'playblocks' && s.importKind !== 'type')
    .map((s) => s.specifiers?.at(-1))
    .find((x) => x?.type === 'ImportSpecifier');
  if (!last) return `import { ${missing.join(', ')} } from 'playblocks'${signed ? ';' : ''}\n${text}`;
  // Behind the last one, on a line of its own where that has one: with its comma, and what is said beside it.
  const line = /\r?\n[ \t]*$/.exec(text.slice(0, last.start))?.[0];
  if (!line) return `${text.slice(0, last.end)}, ${missing.join(', ')}${text.slice(last.end)}`;
  const { end, comma } = beside(text, last.end);
  const more = missing.map((n) => line + n).join(',') + (comma ? ',' : '');
  return `${text.slice(0, last.end)}${comma ? '' : ','}${text.slice(last.end, end)}${more}${text.slice(end)}`;
}

/** A short human label for a block (used by the editor and agents). */
export function blockLabel(b: Block): string {
  switch (b.kind) {
    case 'step':
      return b.saveAs ? `${b.sentence} → ${b.saveAs}` : b.sentence;
    case 'log':
      return `log: ${b.message}`;
    case 'screen':
      return `screen: ${b.name}`;
    case 'lock':
      return `lock on ${b.key}`;
    case 'repeat':
      return `repeat ${b.slot === 'times' ? `${b.value} times` : b.slot === 'rows' ? 'for every row' : `${b.slot} ${b.value}`}`;
    case 'table':
      return `save table as ${b.saveAs}`;
    case 'group':
      return `step: ${b.title}`;
    case 'test':
      return `test: ${b.title}`;
    case 'describe':
      return `describe: ${b.title}`;
    case 'parked':
      return `parked: ${b.body.length} block${b.body.length === 1 ? '' : 's'}, never run`;
    case 'flow':
      return `flow ${b.name}: ${b.title}`;
    case 'call':
      return `run ${b.name}(${b.args})${b.background ? ' in the background' : ''}${b.saveAs ? ` → ${b.saveAs}` : ''}`;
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
