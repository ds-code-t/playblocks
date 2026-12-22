// The leftover check (npm run check:leftovers): nothing old or undefined survives.
//
// 1. No file points to a file that does not exist: a path written from a top folder of the repository
//    (`docs/plan.md`, `src/steps/run.ts`) and a relative Markdown link both name a file that is there.
// 2. The hand-written docs (AGENTS.md, README.md, docs/ with the board's README, guide/, the module
//    and example READMEs)
//    describe the present: none holds a history word.
// 3. Every step sentence in examples/, guide/ and the hand-written docs is read by the grammar in
//    force for it: each example project's own (what its profiles define, the grammar the blocks
//    around a step give, its selectors, actors and element types), and the shipped
//    grammar for the guide and the docs. A sentence a
//    test expects to be refused (`expect(pb('…')).rejects.toThrow(/…/)`) is refused by the reader,
//    with a message that matches what the test expects.
// 4. Every piece of the step language a page teaches with is read by the grammar in force for the
//    page, as a line or as the piece it is. The pages are the hand-written docs, except the plan,
//    the open items and the review reports, which name forms that are refused or not built on
//    purpose. The pieces are the page's inline code and the lines of its fenced blocks that name no
//    language (or `text`).
//    - Which pieces are the step language. A piece of two or more words that is written only with
//      what a step is written with (words, texts in double quotes, values in single quotes, patterns
//      between slashes, numbers, ordinals and picks, references, holes, parentheses, and a comma,
//      colon, semicolon or full stop after a word), and that shows one of two signs of the language:
//      its first word is the grammar's (a word of its lexicon, or a name it knows), or it holds one of
//      the words that carry the grammar and no meaning of their own (`the`, `a`, `is`, `does`,
//      `ensure`, `it`: the kinds the grammar names for its hints). Anything else is code, a command
//      or a term, and is left alone: a piece holding any other character (`grammar.card`, `--since
//      <code>`, `data/users/alice.yaml`, `maxRetries`), and a piece with neither sign (`npm run
//      check`, `chat send "hello"`). So a command that shows a sign is written as the command it is:
//      by its operation's name (`log.find`), in full (`npx playblocks wait "Saved"`), and with what
//      it is given in quotes, as a shell needs it (`act click 'the "Go" Button'`); a label or a typed
//      text goes in plain quotes, and data in braces (`{ "cold": false }`). One word alone names
//      something and is no piece.
//    - How a piece is read. As a line, by the same reader as rule 3; or as any kind the grammar's
//      templates make (a thing, a claim, a filter, a save option, …), by an engine built from the
//      same definitions with that kind as its start; or as one word of the grammar's registry
//      (`more than`). A kind that another kind can be by itself (a thing is a list of things) needs
//      no engine of its own: what reads as it reads as the other.
//    - A hole. `...` or `…` stands for one piece that is not written. A piece with holes reads when
//      it reads with each hole filled by the grammar's own shortest example of one of its kinds
//      (`Row` for a thing, `"Save"` for a value, `scroll` for a step, `exists` for a claim, …).
// 5. A source file's name, a comment of any kind of file, a test's name, the words the program shows
//    or writes and the pages carry no build's label (a number in the name; a date, a build's number,
//    a decision's id or who asked for it in the words): `scripts/leftover-labels.ts`.
// 6. An operation a teaching page shows a call of (`grammar.prove --force`, `keys.show users`) is one
//    there is, and takes the options the page gives it. A name alone may be another thing's (an event, a
//    template, a file), and is left alone.
//
// Usage: node scripts/check-leftovers.ts [root]. Exits non-zero and lists each problem.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';
import YAML from 'yaml';
import { buildTables, type Engine, lex, lookup, parse as parseWords, read } from '../src/backbone/index.ts';
import { makesOf } from '../src/backbone/lookup.ts';
import {
  loadActorFiles,
  loadSelectorFiles,
  parseSentence,
  readClaim,
  stepEngine,
  withBlockGrammar,
} from '../src/steps/index.ts';
import { isGlobalFlag } from '../src/cli/args.ts';
import { registerCategory } from '../src/element-types/index.ts';
import { type StepCall, stepCalls } from '../src/spec-steps/index.ts';
import { labelledNames, labelledWords } from './leftover-labels.ts';

const posix = (p: string): string => p.split(sep).join('/');

/** Every file of the repository Git knows (tracked, or new and not ignored), as POSIX paths. */
function repoFiles(root: string): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\n')
    .map((f) => f.trim())
    .filter((f) => f && existsSync(join(root, f)));
}

/** Folders whose files are not ours to check: the board's chat logs and messages, vendored and built code. */
const NOT_OURS = (f: string): boolean =>
  f.startsWith('docs/board/chats/') ||
  f.startsWith('docs/board/messages/') ||
  f.startsWith('docs/board/claims/') ||
  f.includes('/vendor/') ||
  f.startsWith('dist/') ||
  f.includes('node_modules/');

// ---------- 1. paths ----------

/** A path written from a top folder of the repository, with a file extension. */
const REPO_PATH =
  /(?<![\w./@-])((?:docs|guide|scripts|src|examples)\/[\w./-]*\w\.(?:md|ts|mts|mjs|js|json|ya?ml|html|css|cs|py|txt))(?![\w/-])/g;
/** A Markdown link or image target. */
const MD_LINK = /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

/**
 * Files that name a file that is not there. Test files are left out: they name made-up paths as
 * their inputs. A path written as a pattern or a placeholder (`src/<module>/README.md`) is no file.
 */
export function missingFiles(root: string, files: string[] = repoFiles(root)): string[] {
  const out = new Set<string>();
  const exists = (p: string) => existsSync(join(root, ...p.split('/')));
  for (const f of files) {
    if (NOT_OURS(f) || /\.(test|e2e)\.ts$/.test(f) || !/\.(md|ts|mts|mjs|js|ya?ml)$/.test(f)) continue;
    const text = readFileSync(join(root, f), 'utf8');
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      for (const m of line.matchAll(REPO_PATH)) {
        const p = m[1];
        if (/[<>*{}]/.test(p)) continue;
        if (!exists(p)) out.add(`${f}:${i + 1}: ${p}`);
      }
      if (!f.endsWith('.md')) return;
      for (const m of line.matchAll(MD_LINK)) {
        const target = decodeURI(m[1].split('#')[0]);
        // A web address, a mail link or an anchor on the same page is not a file of the repository.
        if (!target || /^[a-z][\w+.-]*:/i.test(target) || /[<>*{}]/.test(target)) continue;
        const p = posix(relative(root, join(root, dirname(f), target)));
        if (p.startsWith('..') || !exists(p)) out.add(`${f}:${i + 1}: ${m[1]}`);
      }
    });
  }
  return [...out];
}

// ---------- 2. history words ----------

/** The docs written by hand: the generated reference pages and the board's chat log are not. */
function handWrittenDocs(files: string[]): string[] {
  return files.filter(
    (f) =>
      f.endsWith('.md') &&
      !NOT_OURS(f) &&
      (f === 'AGENTS.md' ||
        f === 'README.md' ||
        (f.startsWith('docs/') && !f.startsWith('docs/reference/')) ||
        f.startsWith('guide/') ||
        /^src\/[^/]+\/README\.md$/.test(f) ||
        /^examples\/(?:[^/]+\/)*README\.md$/.test(f)),
  );
}

/** Words that keep a dead idea alive in a doc. */
const HISTORY_WORDS =
  /\b(legacy|older (?:reader|wording|forms?)|retired|deprecated|formerly|no longer|used to be|migrated|migrates)\b/i;

/** The proof's write-up: written by hand, among the generated reference pages. */
const PROOF_PAGE = 'docs/reference/grammar-backbone-math.md';

/** Lines of the hand-written docs that hold a history word. */
export function historyWords(root: string, files: string[] = repoFiles(root)): string[] {
  const out: string[] = [];
  for (const f of [...handWrittenDocs(files), ...files.filter((x) => x === PROOF_PAGE)]) {
    readFileSync(join(root, f), 'utf8')
      .split('\n')
      .forEach((l, i) => {
        const m = HISTORY_WORDS.exec(l);
        if (m) out.push(`${f}:${i + 1}: "${m[0]}"`);
      });
  }
  return out;
}

// ---------- 6. operations ----------

/** Code of a page that calls an operation, by its name on the CLI (`defs.add`) or over MCP (`defs_add`), and what follows it. */
const CALLS_OPERATION = /`(npx playblocks )?([a-z]+)[._]([a-z][A-Za-z]*)((?:\s[^`]*)?)`/g;

/** The operations the teaching pages name that there are none of, and the options they do not take. */
export async function missingOperations(root: string, files: string[] = repoFiles(root)): Promise<string[]> {
  const { loadRegistry } = await import('../src/cli/index.ts');
  const { SURFACES } = await import('../src/registry/index.ts');
  const registry = await loadRegistry();
  const ops = new Map(
    [...registry.list(SURFACES.agent), ...registry.list(SURFACES.gui)].map((o) => [o.name, o.params ?? {}]),
  );
  const groups = new Set([...ops.keys()].filter((n) => n.includes('.')).map((n) => n.split('.')[0]));
  const out: string[] = [];
  for (const f of [...teachingPages(files), ...files.filter((x) => x === PROOF_PAGE)]) {
    readFileSync(join(root, f), 'utf8')
      .split('\n')
      .forEach((l, i) => {
        for (const [code, cli, group, name, rest] of l.matchAll(CALLS_OPERATION)) {
          if (!groups.has(group) || !(cli || rest)) continue;
          const params = ops.get(`${group}.${name}`);
          const at = `${f}:${i + 1}: ${code}`;
          if (!params) out.push(`${at}: there is no operation ${group}.${name}`);
          else
            for (const [, option] of rest.matchAll(/(?:^|\s)--([A-Za-z][\w-]*)/g))
              if (!(option in params) && !isGlobalFlag(option, params))
                out.push(`${at}: ${group}.${name} takes no --${option}`);
        }
      });
  }
  return [...new Set(out)];
}
// ---------- 3. step sentences ----------

/** A step sentence as a file writes it. */
interface StepSentence {
  file: string;
  line: number;
  sentence: string;
  /** Asked as a claim (`pb.test`): a bare claim reads with its mode word in front. */
  claim?: boolean;
  /** A test expects the step to fail: the message it expects (a pattern), or any message (true). */
  refused?: RegExp | true;
  /** The grammar the blocks around it give, outermost first. */
  grammar?: Record<string, unknown>[];
}

type Node = { type: string; [k: string]: unknown };
const isNode = (v: unknown): v is Node =>
  typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';

const calleeName = (n: Node): string | undefined => {
  const c = n.callee as Node;
  if (c.type === 'Identifier') return c.name as string;
  if (c.type === 'MemberExpression' && (c.object as Node).type === 'Identifier' && !c.computed)
    return `${(c.object as Node).name}.${(c.property as Node).name}`;
  return undefined;
};

/** What a test expects of a call it wraps: `expect(<call>).rejects.toThrow(<pattern>)`. */
function expectedRefusal(chain: Node[]): RegExp | true | undefined {
  const [expectCall, rejects, toThrow, call] = chain;
  if (
    expectCall?.type !== 'CallExpression' ||
    calleeName(expectCall) !== 'expect' ||
    rejects?.type !== 'MemberExpression' ||
    (rejects.property as Node).name !== 'rejects' ||
    toThrow?.type !== 'MemberExpression' ||
    !/^toThrow(Error)?$/.test(String((toThrow.property as Node).name)) ||
    call?.type !== 'CallExpression'
  )
    return undefined;
  const arg = (call.arguments as Node[])[0];
  if (!arg) return true;
  if (arg.type === 'RegExpLiteral') return new RegExp(arg.pattern as string, arg.flags as string);
  if (arg.type === 'StringLiteral')
    return new RegExp((arg.value as string).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return true;
}

/** The value of a literal written in code (strings, numbers, booleans, lists and objects of them). */
function literal(n: Node): unknown {
  switch (n.type) {
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
      return n.value;
    case 'NullLiteral':
      return null;
    case 'TemplateLiteral':
      return (n.expressions as Node[]).length
        ? undefined
        : (n.quasis as { value: { cooked: string } }[])[0].value.cooked;
    case 'RegExpLiteral':
      return new RegExp(n.pattern as string, n.flags as string);
    case 'ArrayExpression':
      return (n.elements as Node[]).map((e) => (e ? literal(e) : undefined));
    case 'ObjectExpression': {
      const o: Record<string, unknown> = {};
      for (const p of n.properties as Node[]) {
        if (p.type !== 'ObjectProperty') return undefined;
        const k = p.key as Node;
        const key =
          k.type === 'Identifier' && !p.computed ? k.name : k.type === 'StringLiteral' ? k.value : undefined;
        if (typeof key !== 'string') return undefined;
        o[key] = literal(p.value as Node);
      }
      return o;
    }
    default:
      return undefined;
  }
}

/** What a project file defines that the grammar in force reads with: its element types. */
interface ProjectWords {
  /** `registerCategory(name, definition)`: written as literals. */
  categories: { name: string; def: Record<string, unknown> }[];
}

/**
 * A step call of a file as the sentence the grammar reads. A piece of code spliced in
 * (`'navigate to "' + site + '"'`, `${account}`) is a value given when the step runs: it stands as
 * the value `x`. A sentence that is not written (a variable), or a dynamic step's (a template
 * supplies its words when it runs), is none.
 */
function sentenceOf(file: string, c: StepCall, line = c.line): StepSentence | undefined {
  const s = c.sentence ?? c.pieces?.join('x');
  if (s === undefined || c.dynamic) return undefined;
  return { file, line, sentence: s, ...(c.how === 'test' ? { claim: true } : {}), grammar: c.grammar };
}

/** The step sentences of a TypeScript or JavaScript file, and the project words it defines. */
export function sentencesInCode(file: string, text: string): { sentences: StepSentence[] } & ProjectWords {
  const categories: ProjectWords['categories'] = [];
  // The steps are where the library's reader finds them; this walk adds what a test around a step expects of it.
  const at = new Map<number, StepSentence>();
  const sentences = stepCalls(text, {
    unread: (e) => {
      throw new Error(`${file}:${e.line}: not read as TypeScript: ${e.why}`);
    },
  }).flatMap((c) => {
    const s = sentenceOf(file, c);
    if (s && c.how !== 'check') at.set(c.start, s);
    return s ?? [];
  });
  const ast = parse(text, {
    sourceType: 'module',
    plugins: ['typescript'],
    errorRecovery: true,
  });
  const visit = (n: Node, up: Node[]) => {
    if (n.type === 'CallExpression') {
      const step = at.get(n.start as number);
      const refused = step && expectedRefusal(up.slice(-4).reverse());
      if (step && refused) step.refused = refused;
      const first = (n.arguments as Node[])[0];
      if (calleeName(n) === 'registerCategory' && first?.type === 'StringLiteral') {
        const def = literal((n.arguments as Node[])[1] ?? { type: 'ObjectExpression', properties: [] });
        if (def && typeof def === 'object')
          categories.push({ name: first.value as string, def: def as Record<string, unknown> });
      }
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'loc' || k.endsWith('Comments') || k === 'extra') continue;
      if (Array.isArray(v)) {
        for (const x of v) if (isNode(x)) visit(x, [...up, n]);
      } else if (isNode(v)) visit(v, [...up, n]);
    }
  };
  visit(ast.program as unknown as Node, []);
  return { sentences, categories };
}

/** The code a Markdown page shows: each fenced block whole and each code span of a line, with the line it starts on. */
function shownCode(text: string): { line: number; code: string }[] {
  const out: { line: number; code: string }[] = [];
  let fence: { mark: string; line: number; lines: string[] } | undefined;
  text.split('\n').forEach((l, i) => {
    const mark = /^\s*(```+|~~~+)/.exec(l)?.[1];
    if (fence) {
      if (mark?.startsWith(fence.mark)) {
        out.push({ line: fence.line, code: fence.lines.join('\n') });
        fence = undefined;
      } else fence.lines.push(l);
    } else if (mark) fence = { mark, line: i + 2, lines: [] };
    else for (const m of l.matchAll(/(`+)(.+?)\1/g)) out.push({ line: i + 1, code: m[2] });
  });
  if (fence) out.push({ line: fence.line, code: fence.lines.join('\n') });
  return out;
}

/** Code a page leaves out, written as three dots before a closing bracket (`{ … }`, `table([...])`). */
const LEFT_OUT = /(?:\.\.\.|…)(?=\s*[\])}])/g;

/** The step sentences of a Markdown page: the step calls in its code. */
function sentencesInMarkdown(file: string, text: string): StepSentence[] {
  const out: StepSentence[] = [];
  for (const { line, code: shown } of shownCode(text)) {
    const code = shown.replace(LEFT_OUT, 'x');
    let whole = true;
    const calls = stepCalls(code, { unread: () => (whole = false) }).map((c) => ({
      c,
      line: line + c.line - 1,
    }));
    // A piece of code a page shows in part (with words left out) is read line by line.
    const found = whole
      ? calls
      : code.split('\n').flatMap((l, i) => stepCalls(l).map((c) => ({ c, line: line + i })));
    for (const { c, line: at } of found) {
      const s = sentenceOf(file, c, at);
      if (s)
        out.push({ file: s.file, line: s.line, sentence: s.sentence, ...(s.claim ? { claim: true } : {}) });
    }
  }
  return out;
}

/** The step sentences of a YAML file: an app's login steps and its check. */
function sentencesInYaml(file: string, text: string): StepSentence[] {
  const out: StepSentence[] = [];
  let doc: unknown;
  try {
    doc = YAML.parse(text);
  } catch {
    return out;
  }
  const lines = text.split('\n');
  const lineOf = (s: string) => {
    const i = lines.findIndex((l) => l.includes(s.slice(0, 40)));
    return i < 0 ? 1 : i + 1;
  };
  const login = (doc as { login?: { steps?: unknown; check?: unknown } } | null)?.login;
  if (login && typeof login === 'object') {
    for (const s of Array.isArray(login.steps) ? login.steps : [])
      if (typeof s === 'string') out.push({ file, line: lineOf(s), sentence: s });
    if (typeof login.check === 'string') out.push({ file, line: lineOf(login.check), sentence: login.check });
  }
  return out;
}

/** Why the reader refuses a sentence, or undefined when it reads it. */
function refusal(sentence: string, grammar: Record<string, unknown>[], claim = false): string | undefined {
  try {
    withBlockGrammar(grammar as never, () => (claim ? readClaim(sentence) : parseSentence(sentence)));
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
}

// ---------- 4. pieces of the step language ----------

/** A piece of code a page teaches with, as the page writes it. */
interface Piece {
  file: string;
  line: number;
  text: string;
}

/** The pages that teach the step language: the hand-written docs, but for those that name refused forms on purpose. */
function teachingPages(files: string[]): string[] {
  return handWrittenDocs(files).filter(
    (f) => f !== 'docs/plan.md' && f !== 'docs/open-items.md' && !f.startsWith('docs/review/'),
  );
}

/** The code of a Markdown page: its inline code, and the lines of a fenced block that names no language (or `text`). */
function codeInMarkdown(file: string, text: string): Piece[] {
  const out: Piece[] = [];
  let fence: { mark: string; plain: boolean } | undefined;
  text.split('\n').forEach((l, i) => {
    const m = /^\s*(`{3,}|~{3,})\s*(\S*)/.exec(l);
    if (fence) {
      if (m?.[1].startsWith(fence.mark) && m[2] === '') fence = undefined;
      else if (fence.plain && l.trim()) out.push({ file, line: i + 1, text: l.trim() });
      return;
    }
    if (m) {
      fence = { mark: m[1], plain: m[2] === '' || m[2] === 'text' };
      return;
    }
    for (const c of l.matchAll(/(`+)(.+?)\1(?!`)/g)) out.push({ file, line: i + 1, text: c[2].trim() });
  });
  return out;
}

/**
 * What a step is written with: a text, a value, a pattern, a reference (with its members), a pick,
 * a number or an ordinal, a hole, a parenthesis, a word.
 */
const STEP_WORD =
  /"(?:[^"\\]|\\.)*"|'[^']*'|\/(?:[^/\\\s]|\\.)(?:[^/\\]|\\.)*\/[a-z]*|\{\{.*?\}\}(?:\.[A-Za-z0-9][\w-]*)*|#\d+|\d+(?:st|nd|rd|th)?|\.\.\.|…|[()]|[A-Za-z]+(?:-[A-Za-z]+)*/y;
const isHole = (w: string): boolean => w === '...' || w === '…';

/**
 * The words of a piece written only with what a step is written with, each with its place; undefined
 * for a piece that holds anything else. A word with a capital inside it (`maxRetries`) is a name in
 * code. A mark (`,` `;` `:` `.`) stands right after a word, with a space, a closing parenthesis or
 * the end after it; an opening parenthesis stands at the start or after a space.
 */
function stepWords(text: string): { text: string; at: number }[] | undefined {
  const out: { text: string; at: number }[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === ' ') {
      i++;
      continue;
    }
    STEP_WORD.lastIndex = i;
    const w = STEP_WORD.exec(text)?.[0];
    if (!w || (/^[A-Za-z]/.test(w) && /[a-z][A-Z]/.test(w))) return undefined;
    if (w !== '(' && w !== ')') out.push({ text: w, at: i });
    i += w.length;
    if (w === '(') continue;
    if (/[,;:.]/.test(text[i] ?? '') && /^[ )]?$/.test(text.slice(i + 1, i + 2))) i++;
    if (i < text.length && text[i] !== ' ' && text[i] !== ')') return undefined;
  }
  return out;
}

const written = (words: { text: string }[]): string[] => words.map((w) => w.text);

/**
 * Whether a piece begins with a word of the grammar: a word of its lexicon, a name it knows, or what is
 * no word at all. A word that is a member alone (`host`, `name`) begins nothing: it follows a possessive.
 */
function beginsInTheGrammar(words: string[], engine: Engine): boolean {
  const { lexicon, capitals } = engine.compiled;
  if (!/^[A-Za-z]/.test(words[0])) return true;
  if (/^[a-z]/.test(words[0])) return (lexicon.get(words[0])?.term ?? 'MEMBER') !== 'MEMBER';
  // A run of capitalised words is one name: the run that begins the piece, or the start of it.
  const end = words.findIndex((w) => !/^[A-Z]/.test(w));
  const run = words.slice(0, end < 0 ? words.length : end);
  return run.some((_, n) => capitals.has(run.slice(0, n + 1).join(' ')));
}

/**
 * Whether a piece holds one of the words that carry the grammar and no meaning of their own (an
 * article, `is`, `does`, a mode word, `it`: the kinds the grammar names for its hints). A verb, a
 * state or a type name is no sign of a step: a command may be written with the same word.
 */
function holdsGrammarWord(words: string[], r: PieceReader): boolean {
  return words.some((w) => r.carriers.has(w));
}

/** What reads the pieces of one grammar: its line engine, and an engine per kind, built when first needed. */
interface PieceReader {
  line: Engine;
  /** The kinds no other kind can be by itself, those that hold the most kinds first. */
  kinds: string[];
  engines: Map<string, Engine | undefined>;
  /** The grammar's own shortest example of each kind it makes: what a hole may stand for. */
  fillers: string[];
  /** The words that carry the grammar and no meaning of their own, each written as one word. */
  carriers: Set<string>;
  /** Why each piece read so far is refused (undefined: it reads). */
  read: Map<string, string | undefined>;
}
const pieceReaders = new WeakMap<Engine, PieceReader>();

function pieceReader(line: Engine): PieceReader {
  const had = pieceReaders.get(line);
  if (had) return had;
  const { productions } = line.compiled;
  const built = new Set(productions.map((p) => p.lhs));
  const made = [...new Set(line.defs.templates.flatMap(makesOf))].filter((k) => built.has(k));
  // What each symbol can be by itself: a rule with one part.
  const alone = new Map<string, string[]>();
  for (const p of productions)
    if (p.rhs.length === 1 && built.has(p.rhs[0])) alone.set(p.lhs, [...(alone.get(p.lhs) ?? []), p.rhs[0]]);
  const holds = new Map<string, Set<string>>();
  for (const k of made) {
    const seen = new Set<string>();
    const todo = [k];
    for (let x = todo.pop(); x !== undefined; x = todo.pop())
      for (const y of alone.get(x) ?? [])
        if (!seen.has(y)) {
          seen.add(y);
          todo.push(y);
        }
    holds.set(k, seen);
  }
  const inside = (a: string, b: string): boolean => (holds.get(b) as Set<string>).has(a);
  const kinds = made
    .filter((k, i) => !made.some((o, j) => o !== k && inside(k, o) && (!inside(o, k) || j < i)))
    .filter((k) => k !== line.defs.start)
    .sort((a, b) => (holds.get(b) as Set<string>).size - (holds.get(a) as Set<string>).size);
  const reader: PieceReader = {
    line,
    kinds,
    engines: new Map(),
    fillers: [...new Set(made.map((k) => line.compiled.sample(k)))],
    carriers: new Set(
      line.compiled.forms
        .filter((f) => (line.defs.hints?.kinds ?? []).includes(f.kind) && !f.text.includes(' '))
        .map((f) => f.text),
    ),
    read: new Map(),
  };
  pieceReaders.set(line, reader);
  return reader;
}

/** The engine that reads one kind: the line engine's words and rules, started at that kind. Undefined when its tables are not sound. */
function kindEngine(r: PieceReader, kind: string): Engine | undefined {
  if (!r.engines.has(kind)) {
    const tables = buildTables(kind, r.line.compiled.productions, { mode: 'lalr' });
    r.engines.set(kind, tables.conflicts.length ? undefined : { ...r.line, tables });
  }
  return r.engines.get(kind);
}

/** Whether the reader gets to the end of a text without refusing a word of it (more may follow). */
function goesOn(engine: Engine, text: string): boolean {
  const words = lex(engine, text);
  if (!words.ok) return false;
  const r = parseWords(engine.tables, words.tokens);
  return r.ok || r.at < 0;
}

/** Whether a text cut at its holes reads with each hole filled by one of the grammar's examples. */
function readsFilled(engine: Engine, parts: string[], fillers: string[]): boolean {
  const fill = (done: string, i: number): boolean => {
    if (i === parts.length - 1) return read(engine, done + parts[i], { hints: false }).ok;
    for (const f of fillers) {
      const next = `${done}${parts[i]} ${f} `;
      if (goesOn(engine, next) && fill(next, i + 1)) return true;
    }
    return false;
  };
  return fill('', 0);
}

/** Why the grammar reads a piece as no line and as no piece of any kind, or undefined when it reads it. */
function pieceRefusal(
  r: PieceReader,
  text: string,
  words: { text: string; at: number }[],
): string | undefined {
  if (r.read.has(text)) return r.read.get(text);
  const holes = words.filter((w) => isHole(w.text));
  /** Whether some kind's engine reads it, the engines built one by one until one does. */
  const asSomeKind = (reads: (e: Engine) => boolean): boolean =>
    r.kinds.some((k) => {
      const e = kindEngine(r, k);
      return e !== undefined && reads(e);
    });
  let why: string | undefined;
  if (holes.length) {
    const parts: string[] = [];
    let from = 0;
    for (const h of holes) {
      parts.push(text.slice(from, h.at));
      from = h.at + h.text.length;
    }
    parts.push(text.slice(from));
    const filled = (e: Engine): boolean => readsFilled(e, parts, r.fillers);
    if (!filled(r.line) && !asSomeKind(filled)) {
      // A word the grammar does not have, wherever it stands, is the reason.
      const lexed = lex(r.line, parts.join(' "x" '));
      why = lexed.ok
        ? "with each hole filled by the grammar's example of a kind, it reads as no line and as no piece"
        : lexed.message;
    }
  } else {
    // As a line (the reader of rule 3), as one word of the registry by itself (`more than`), or as a
    // piece of some kind.
    const asLine = refusal(text, []);
    if (
      asLine !== undefined &&
      !lookup(text, r.line).hits.some((h) => h.is === 'word' || h.is === 'fixed word') &&
      !asSomeKind((e) => read(e, text, { hints: false }).ok)
    ) {
      const stop = read(r.line, text);
      why = stop.ok
        ? asLine
        : `it reads as no line and as no piece: ${stop.message}${stop.tryThis?.length ? ` (this reads: ${stop.tryThis.join(' | ')})` : ''}`;
    }
  }
  r.read.set(text, why);
  return why;
}

/** The pieces of a page that are written in the step language, with why the grammar in force refuses each that it does. */
function readPieces(file: string, text: string): { pieces: number; problems: string[] } {
  const r = pieceReader(withBlockGrammar([], () => stepEngine()));
  const problems: string[] = [];
  let pieces = 0;
  for (const p of codeInMarkdown(file, text)) {
    const words = stepWords(p.text);
    if (
      !words ||
      words.length < 2 ||
      !(beginsInTheGrammar(written(words), r.line) || holdsGrammarWord(written(words), r))
    )
      continue;
    pieces++;
    const why = pieceRefusal(r, p.text, words);
    if (why !== undefined) problems.push(`${p.file}:${p.line}: \`${p.text}\`: ${why}`);
  }
  return { pieces, problems };
}

// ---------- reading rules 3 and 4, each place with its grammar ----------

/** What reading one place gave: the problems with its step sentences and with its pieces, and how many of each were read. */
interface Read {
  sentences: string[];
  pieces: string[];
  count: { sentences: number; pieces: number };
}

/** Reads the sentences and the pieces of one place, in the folder their grammar comes from. */
async function readAll(
  root: string,
  at: string,
  files: string[],
  project: boolean,
  into: Read,
): Promise<void> {
  const out = into.sentences;
  const was = process.cwd();
  process.chdir(at);
  try {
    if (project) {
      await loadActorFiles(at);
      await loadSelectorFiles(at);
    }
    const found: StepSentence[] = [];
    const categories: ProjectWords['categories'] = [];
    const pages: { file: string; text: string }[] = [];
    const teaching = new Set(teachingPages(files));
    for (const f of files) {
      const text = readFileSync(join(root, f), 'utf8');
      if (/\.(ts|mts|mjs|js)$/.test(f)) {
        const r = sentencesInCode(f, text);
        categories.push(...r.categories);
        found.push(...r.sentences);
      } else if (f.endsWith('.md')) {
        found.push(...sentencesInMarkdown(f, text));
        if (teaching.has(f)) pages.push({ file: f, text });
      } else if (/\.ya?ml$/.test(f)) found.push(...sentencesInYaml(f, text));
    }
    // The project's own element types, as the project defines them.
    if (project) for (const c of categories) registerCategory(c.name, c.def as never);
    into.count.sentences += found.length;
    for (const s of found) {
      const why = refusal(s.sentence, s.grammar ?? [], s.claim);
      const where = `${s.file}:${s.line}: ${s.sentence}`;
      if (s.refused === undefined) {
        if (why !== undefined) out.push(`${where}: ${why}`);
      } else if (why !== undefined && s.refused === true)
        out.push(
          `${where}: the test expects it to fail; it is refused (${why}): give the message it expects`,
        );
      else if (why !== undefined && s.refused !== true && !s.refused.test(why))
        out.push(`${where}: the test expects ${s.refused}; the reader says: ${why}`);
    }
    for (const p of pages) {
      const r = readPieces(p.file, p.text);
      into.count.pieces += r.pieces;
      into.pieces.push(...r.problems);
    }
  } finally {
    process.chdir(was);
  }
}

/** The example projects: each folder of examples/ with a package.json. */
function exampleProjects(files: string[]): string[] {
  return [
    ...new Set(
      files
        .filter((f) => /^examples\/(?:[^/]+\/)+package\.json$/.test(f) && !f.includes('node_modules/'))
        .map((f) => f.slice(0, -'/package.json'.length)),
    ),
  ];
}

/** Rules 3 and 4 over the repository: every step sentence and every piece, read by the grammar in force for it. */
async function readRepository(root: string, files: string[]): Promise<Read> {
  const out: Read = { sentences: [], pieces: [], count: { sentences: 0, pieces: 0 } };
  const projects = exampleProjects(files);
  const text = (f: string) => /\.(md|ts|mts|mjs|js|ya?ml)$/.test(f) && !NOT_OURS(f) && !f.endsWith('.d.ts');
  const inEmptyFolder = async (these: string[]): Promise<void> => {
    const empty = mkdtempSync(join(tmpdir(), 'pb-leftovers-'));
    try {
      await readAll(root, empty, these, false, out);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  };
  // Read the guide and the docs first: the shipped grammar only, in an empty folder, before any
  // project's words load.
  await inEmptyFolder([
    ...new Set([
      ...files.filter((f) => f.startsWith('guide/') && text(f)),
      ...handWrittenDocs(files).filter((f) => !f.startsWith('examples/')),
    ]),
  ]);
  for (const p of projects) {
    // The demo site's own pages and scripts are the app under test, not steps.
    const own = files.filter((f) => f.startsWith(`${p}/`) && text(f) && !f.startsWith(`${p}/site/`));
    await readAll(root, join(root, ...p.split('/')), own, true, out);
  }
  const loose = files.filter(
    (f) => f.startsWith('examples/') && text(f) && !projects.some((p) => f.startsWith(`${p}/`)),
  );
  if (loose.length) await inEmptyFolder(loose);
  return out;
}

/** Step sentences in examples/, guide/ and the hand-written docs that the grammar in force for them does not read. */
export async function unreadSentences(root: string, files: string[] = repoFiles(root)): Promise<string[]> {
  return (await readRepository(root, files)).sentences;
}

/** Pieces of the step language in the pages that teach it that the grammar in force for them reads as no line and as no piece. */
export async function unreadPieces(root: string, files: string[] = repoFiles(root)): Promise<string[]> {
  return (await readRepository(root, files)).pieces;
}

/** Every leftover, by rule, and how much rules 3 and 4 read. */
export async function checkLeftovers(
  root: string,
): Promise<{ rules: { rule: string; problems: string[] }[]; read: Read['count'] }> {
  const files = repoFiles(root);
  const read = await readRepository(root, files);
  return {
    rules: [
      { rule: 'a file points to a file that does not exist', problems: missingFiles(root, files) },
      { rule: 'a hand-written doc holds a history word', problems: historyWords(root, files) },
      { rule: "a source file's name carries a build's label", problems: labelledNames(files) },
      {
        rule: "a comment, a test's name, words the program shows or a page carries a build's label (a name of something there is stands in quotes or as code)",
        problems: labelledWords(
          root,
          files.filter((f) => !NOT_OURS(f)),
        ),
      },
      {
        rule: 'a step sentence in examples/, guide/ or a hand-written doc is not read by the grammar in force for it',
        problems: read.sentences,
      },
      {
        rule: 'a piece of the step language in a page that teaches it is not read by the grammar in force for it, as a line or as the piece it is',
        problems: read.pieces,
      },
      {
        rule: 'a page names an operation there is none of, or an option it does not take',
        problems: await missingOperations(root, files),
      },
    ],
    read: read.count,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2] ?? join(import.meta.dirname, '..');
  let failed = 0;
  const { rules, read: count } = await checkLeftovers(root);
  for (const { rule, problems } of rules) {
    if (!problems.length) continue;
    failed += problems.length;
    console.error(`${rule}:`);
    for (const p of problems) console.error(`  ${p}`);
  }
  if (failed) {
    console.error(`leftover check: ${failed} problem(s)`);
    process.exit(1);
  }
  console.log(
    `leftover check: nothing old or undefined (${count.sentences} step sentences and ${count.pieces} pieces read)`,
  );
  // Loading the project's grammar may leave handles open; nothing else is left to do.
  process.exit(0);
}
