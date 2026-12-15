// The leftover check (npm run check:leftovers): nothing old or undefined survives.
//
// 1. No file points to a file that does not exist: a path written from a top folder of the repository
//    (`docs/plan.md`, `src/steps/run.ts`) and a relative Markdown link both name a file that is there.
// 2. The hand-written docs (AGENTS.md, README.md, docs/, guide/, the module and example READMEs)
//    describe the present: none holds a history word.
// 3. Every step sentence in examples/, guide/ and the hand-written docs is read by the grammar in
//    force for it: each example project's own (its grammar.json and profiles, the grammar the blocks
//    around a step give, its selectors, actors, element types and project steps), and the shipped
//    grammar for the guide and the docs. A sentence a
//    test expects to be refused (`expect(pb('…')).rejects.toThrow(/…/)`) is refused by the reader,
//    with a message that matches what the test expects.
//
// Usage: node scripts/check-leftovers.ts [root]. Exits non-zero and lists each problem.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';
import YAML from 'yaml';
import {
  defineStep,
  loadActorFiles,
  loadSelectorFiles,
  parseSentence,
  withBlockGrammar,
} from '../src/steps/index.ts';
import { registerCategory } from '../src/describe/index.ts';
import { parseSpec, stepsInScope } from '../src/workbench/spec.ts';

const posix = (p: string): string => p.split(sep).join('/');

/** Every file of the repository Git knows (tracked, or new and not ignored), as POSIX paths. */
export function repoFiles(root: string): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\n')
    .map((f) => f.trim())
    .filter((f) => f && existsSync(join(root, f)));
}

/** Folders whose files are not ours to check: the board's chat log, vendored and built code. */
const NOT_OURS = (f: string): boolean =>
  f.startsWith('docs/board/') ||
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
export function handWrittenDocs(files: string[]): string[] {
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
export const HISTORY_WORDS =
  /\b(legacy|older (?:reader|wording|forms?)|retired|deprecated|formerly|no longer|used to be|migrated|migrates)\b/i;

/** Lines of the hand-written docs that hold a history word. */
export function historyWords(root: string, files: string[] = repoFiles(root)): string[] {
  const out: string[] = [];
  for (const f of handWrittenDocs(files)) {
    readFileSync(join(root, f), 'utf8')
      .split('\n')
      .forEach((l, i) => {
        const m = HISTORY_WORDS.exec(l);
        if (m) out.push(`${f}:${i + 1}: "${m[0]}"`);
      });
  }
  return out;
}

// ---------- 3. step sentences ----------

/** A step sentence as a file writes it. */
export interface StepSentence {
  file: string;
  line: number;
  sentence: string;
  /** A test expects the step to fail: the message it expects (a pattern), or any message (true). */
  refused?: RegExp | true;
}

type Node = { type: string; [k: string]: unknown };
const isNode = (v: unknown): v is Node =>
  typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';

/**
 * The text of a sentence argument. A piece of code spliced in (`'navigate to "' + site + '"'`,
 * `${account}`) is a value given when the step runs: it stands as the value `x`. Anything else
 * (a variable holding the sentence) is not a written sentence.
 */
function sentenceText(n: Node): string | undefined {
  if (n.type === 'StringLiteral') return n.value as string;
  if (n.type === 'TemplateLiteral') {
    const quasis = n.quasis as { value: { cooked: string } }[];
    return quasis.map((q) => q.value.cooked).join('x');
  }
  if (n.type === 'BinaryExpression' && n.operator === '+') {
    const l = sentenceText(n.left as Node);
    const r = sentenceText(n.right as Node);
    if (l === undefined && r === undefined) return undefined;
    return `${l ?? 'x'}${r ?? 'x'}`;
  }
  return undefined;
}

const calleeName = (n: Node): string | undefined => {
  const c = n.callee as Node;
  if (c.type === 'Identifier') return c.name as string;
  if (c.type === 'MemberExpression' && (c.object as Node).type === 'Identifier' && !c.computed)
    return `${(c.object as Node).name}.${(c.property as Node).name}`;
  return undefined;
};

const optionsOf = (call: Node): Node | undefined => {
  const o = (call.arguments as Node[])[1];
  return o?.type === 'ObjectExpression' ? o : undefined;
};
const propOf = (obj: Node | undefined, key: string): Node | undefined =>
  (obj?.properties as Node[] | undefined)?.find(
    (p) =>
      p.type === 'ObjectProperty' &&
      (((p.key as Node).type === 'Identifier' && (p.key as Node).name === key) ||
        ((p.key as Node).type === 'StringLiteral' && (p.key as Node).value === key)),
  )?.value as Node | undefined;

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

/** What a project file defines that the grammar in force reads with: its steps and its element types. */
export interface ProjectWords {
  /** `defineStep(pattern, …)`: the pattern. */
  steps: (string | RegExp)[];
  /** `registerCategory(name, definition)`: written as literals. */
  categories: { name: string; def: Record<string, unknown> }[];
}

/** The step sentences of a TypeScript or JavaScript file, and the project words it defines. */
export function sentencesInCode(file: string, text: string): { sentences: StepSentence[] } & ProjectWords {
  const sentences: StepSentence[] = [];
  const steps: (string | RegExp)[] = [];
  const categories: ProjectWords['categories'] = [];
  const ast = parse(text, {
    sourceType: 'module',
    plugins: ['typescript'],
    errorRecovery: true,
  });
  const visit = (n: Node, up: Node[]) => {
    if (n.type === 'CallExpression') {
      const name = calleeName(n);
      const first = (n.arguments as Node[])[0];
      if ((name === 'pb' || name === 'pb.test') && first) {
        const opts = optionsOf(n);
        // A dynamic step's shape is known only when it runs (a template supplies its words).
        const dynamic = propOf(opts, 'dynamic');
        const s = dynamic?.type === 'BooleanLiteral' && dynamic.value ? undefined : sentenceText(first);
        const line = (first.loc as { start: { line: number } }).start.line;
        if (s !== undefined) {
          const refused = expectedRefusal(up.slice(-4).reverse());
          sentences.push({
            file,
            line,
            sentence: name === 'pb.test' && !/^\s*(ensure|verify)\b/i.test(s) ? `ensure ${s}` : s,
            ...(refused ? { refused } : {}),
          });
        }
        // A named step's check, run when it is reused: a sentence too.
        const check = propOf(opts, 'check');
        const c = check && sentenceText(check);
        if (c !== undefined && check)
          sentences.push({ file, line: (check.loc as { start: { line: number } }).start.line, sentence: c });
      }
      if (name === 'defineStep' && first) {
        if (first.type === 'StringLiteral') steps.push(first.value as string);
        else if (first.type === 'RegExpLiteral')
          steps.push(new RegExp(first.pattern as string, first.flags as string));
      }
      if (name === 'registerCategory' && first?.type === 'StringLiteral') {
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
  return { sentences, steps, categories };
}

/** The step sentences of a Markdown page: the `pb('…')` and `pb.test('…')` calls in its code. */
export function sentencesInMarkdown(file: string, text: string): StepSentence[] {
  const out: StepSentence[] = [];
  text.split('\n').forEach((l, i) => {
    for (const m of l.matchAll(/\bpb(\.test)?\(\s*(['"])((?:\\.|(?!\2).)*)\2/g)) {
      const s = m[3].replace(/\\(.)/g, '$1');
      out.push({
        file,
        line: i + 1,
        sentence: m[1] && !/^\s*(ensure|verify)\b/i.test(s) ? `ensure ${s}` : s,
      });
    }
  });
  return out;
}

/** The step sentences of a YAML file: an app's login steps and its check. */
export function sentencesInYaml(file: string, text: string): StepSentence[] {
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
function refusal(sentence: string, grammar: Record<string, unknown>[]): string | undefined {
  try {
    withBlockGrammar(grammar as never, () => parseSentence(sentence));
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
}

/** Problems with the sentences of one place, read in the folder their grammar comes from. */
async function readAll(root: string, at: string, files: string[], project: boolean): Promise<string[]> {
  const out: string[] = [];
  const was = process.cwd();
  process.chdir(at);
  try {
    if (project) {
      await loadActorFiles(at);
      await loadSelectorFiles(at);
    }
    const found: { s: StepSentence; grammar: Record<string, unknown>[][] }[] = [];
    const steps: ProjectWords['steps'] = [];
    const categories: ProjectWords['categories'] = [];
    for (const f of files) {
      const text = readFileSync(join(root, f), 'utf8');
      if (/\.(ts|mts|mjs|js)$/.test(f)) {
        const r = sentencesInCode(f, text);
        steps.push(...r.steps);
        categories.push(...r.categories);
        // The grammar the blocks around each step give, matched to the steps in document order.
        const scoped = new Map<string, Record<string, unknown>[][]>();
        try {
          for (const s of stepsInScope(parseSpec(text))) {
            const q = scoped.get(s.sentence) ?? [];
            q.push(s.grammar);
            scoped.set(s.sentence, q);
          }
        } catch {}
        for (const s of r.sentences) found.push({ s, grammar: scoped.get(s.sentence) ?? [] });
      } else if (f.endsWith('.md'))
        for (const s of sentencesInMarkdown(f, text)) found.push({ s, grammar: [] });
      else if (/\.ya?ml$/.test(f)) for (const s of sentencesInYaml(f, text)) found.push({ s, grammar: [] });
    }
    // The project's own steps, as the project defines them (they run when the grammar does not read a line).
    if (project) {
      for (const c of categories) registerCategory(c.name, c.def as never);
      for (const p of steps) defineStep(p, () => undefined);
    }
    for (const { s, grammar } of found) {
      const why = refusal(s.sentence, grammar.shift() ?? []);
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
  } finally {
    process.chdir(was);
  }
  return out;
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

/** Step sentences in examples/, guide/ and the hand-written docs that the grammar in force for them does not read. */
export async function unreadSentences(root: string, files: string[] = repoFiles(root)): Promise<string[]> {
  const out: string[] = [];
  const projects = exampleProjects(files);
  const text = (f: string) => /\.(md|ts|mts|mjs|js|ya?ml)$/.test(f) && !NOT_OURS(f) && !f.endsWith('.d.ts');
  // Read the guide and the docs first: the shipped grammar only, in an empty folder, before any
  // project's words load.
  const guide = [
    ...new Set([
      ...files.filter((f) => f.startsWith('guide/') && text(f)),
      ...handWrittenDocs(files).filter((f) => !f.startsWith('examples/')),
    ]),
  ];
  const empty = mkdtempSync(join(tmpdir(), 'pb-leftovers-'));
  try {
    out.push(...(await readAll(root, empty, guide, false)));
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
  for (const p of projects) {
    // The demo site's own pages and scripts are the app under test, not steps.
    const own = files.filter((f) => f.startsWith(`${p}/`) && text(f) && !f.startsWith(`${p}/site/`));
    out.push(...(await readAll(root, join(root, ...p.split('/')), own, true)));
  }
  const loose = files.filter(
    (f) => f.startsWith('examples/') && text(f) && !projects.some((p) => f.startsWith(`${p}/`)),
  );
  if (loose.length) {
    const empty2 = mkdtempSync(join(tmpdir(), 'pb-leftovers-'));
    try {
      out.push(...(await readAll(root, empty2, loose, false)));
    } finally {
      rmSync(empty2, { recursive: true, force: true });
    }
  }
  return out;
}

/** Every leftover, by rule. */
export async function checkLeftovers(root: string): Promise<{ rule: string; problems: string[] }[]> {
  const files = repoFiles(root);
  return [
    { rule: 'a file points to a file that does not exist', problems: missingFiles(root, files) },
    { rule: 'a hand-written doc holds a history word', problems: historyWords(root, files) },
    {
      rule: 'a step sentence in examples/, guide/ or a hand-written doc is not read by the grammar in force for it',
      problems: await unreadSentences(root, files),
    },
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2] ?? join(import.meta.dirname, '..');
  let failed = 0;
  for (const { rule, problems } of await checkLeftovers(root)) {
    if (!problems.length) continue;
    failed += problems.length;
    console.error(`${rule}:`);
    for (const p of problems) console.error(`  ${p}`);
  }
  if (failed) {
    console.error(`leftover check: ${failed} problem(s)`);
    process.exit(1);
  }
  console.log('leftover check: nothing old or undefined');
  // Loading the project's grammar may leave handles open; nothing else is left to do.
  process.exit(0);
}
