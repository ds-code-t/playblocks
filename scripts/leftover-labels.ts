// Build labels (a rule of the leftover check): a file's name, a comment, a test's name, the words the
// program shows or writes and the pages that explain it say what there is and what it does, never
// which build made it, when, or who asked for it or found it. Git keeps that.
//
// - A source file's name holds no number: a name with one names a build or a day, not what the file
//   holds. (The letters e2e in a name are the kind of test, not a number.)
// - Words hold no date, no build's number (a word such as batch or phase with a number after it), no
//   id of a decision or a finding (a capital or two with a number), and no credit to who asked for it
//   or found it; and a comment or a test's name does not say what was there before (`HISTORY`).
//
// Where words are read:
// - every comment of every kind of file we write: TypeScript and JavaScript wherever a comment
//   stands, CSS, HTML with its scripts and styles, C#, Python, YAML, command files and Git's own;
// - the name of every test, one built from a template included;
// - every string with a space in it of a file that is no test (TypeScript, JavaScript, C#, Python, the
//   program's own HTML pages): what the program shows and writes, and the page scripts it holds as
//   text, their comments with them;
// - what a data file says about itself (`about`, `description`);
// - the pages: the module pages, the guide, the examples' pages and the docs, but for those that
//   record decisions, work and runs: AGENTS.md (who decided its principles), the plan, the open items,
//   the reviews, the board and the hand-run regression (its checks' names look like ids).
//
// What is no label: anything in backticks or double quotes and a single word in single quotes, since it
// is an example, a value or the name of something there is (a key of a test page, a check, a cell), so
// a comment that needs such a name writes it that way; and the names the world gives (`WORLD`).
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse } from '@babel/parser';

/** What words may not hold, each with the words the check says. */
const LABELS: { is: string; re: RegExp }[] = [
  { is: 'a date', re: /\b20\d\d-\d\d-\d\d\b/ },
  {
    is: "a build's number",
    re: /\b(?:batch|phase|round|decision|slice|(?:judgment|held) call|design part|HCR)(?:es|s)? #?\d+[a-z]?\b|\bGUI plan\b|\bcode review\b/i,
  },
  { is: 'who asked for it or found it', re: /\bDan(?:'s\b|[,:])|(?:\(|\bby )Dan\b|\b(?:Grok|Casita)\b/ },
];
/**
 * What a comment or a test's name may not say besides: what a thing was before. (A string may name what
 * another program calls `deprecated`; the pages have the leftover check's own rule of history words.)
 */
const HISTORY =
  /\b(?:legacy|older (?:reader|wording|form)s?|retired|deprecated|formerly|used to (?:be|say)|migrated|migrates|(?:first|this|earlier) build)\b/i;
/** An id: a capital or two with a number, alone. One followed by a number is a drawing's path. */
const ID = /(?<![\w./#+-])[A-Z]{1,2}\d{1,3}(?:-\d{1,2})?(?![\w%-]|[ ,.]*-?\d)/g;
/** The names the world gives that look like an id: a key, a heading's level, a system, a product. */
const WORLD = /^(?:F\d{1,2}|H[1-6]|X11|UI5)$/;

/** What label a line of words holds, if any; what stands in quotes or as code is no label. */
function labelIn(line: string, history = false): string | undefined {
  const words = line.replace(/`[^`]*`|"[^"]*"|'[\w.-]+'/g, '""');
  const hit = LABELS.find((x) => x.re.test(words));
  if (hit) return hit.is;
  if (history && HISTORY.test(words)) return 'what came before';
  return (words.match(ID) ?? []).some((id) => !WORLD.test(id)) ? "a decision's id" : undefined;
}

/** A source file: ours, under one of the folders. */
const ours = (f: string, tops: string[]): boolean =>
  tops.some((t) => f.startsWith(`${t}/`)) &&
  !f.includes('/vendor/') &&
  !f.includes('/corpus/') &&
  !f.includes('node_modules/');

/** Source files whose name holds a number. */
export function labelledNames(files: string[]): string[] {
  const out: string[] = [];
  for (const f of files) {
    if (!ours(f, ['src', 'scripts']) || f.includes('/fixtures/')) continue;
    if (!/\.(m?ts|m?js|cs|md|css|html)$/.test(f)) continue;
    const stem = basename(f)
      .replace(/\.(test|e2e)\.ts$/, '')
      .replace(/\.[a-z0-9]+$/, '')
      .replace(/e2e/g, '');
    if (/\d/.test(stem)) out.push(`${f}: a number in the file's name`);
  }
  return out;
}

/** One line of words of a file. */
interface Line {
  line: number;
  text: string;
}
/** The lines of a piece of a file that starts at `at`. */
const linesOf = (whole: string, at: number, piece: string): Line[] => {
  const first = whole.slice(0, at).split('\n').length;
  return piece.split('\n').map((text, i) => ({ line: first + i, text }));
};

/** The words of a file, by where they stand. */
interface Words {
  comments: Line[];
  /** The names of its tests. */
  tests: Line[];
  /** Its strings, those with a space in them: one without is a value. */
  strings: Line[];
}

type Node = { type: string; start: number; end: number; [k: string]: unknown };
const isNode = (v: unknown): v is Node =>
  typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';

/** Whether a call names a test: `test('…')`, `test.skip('…')`, `describe('…')`, `t.test('…')`. */
function namesTest(call: Node): boolean {
  let callee = call.callee as Node;
  let last = '';
  while (callee.type === 'MemberExpression') {
    last ||= String((callee.property as Node).name);
    callee = callee.object as Node;
  }
  if (callee.type !== 'Identifier') return false;
  return /^(test|it|describe)$/.test(callee.name as string) || (callee.name === 't' && last === 'test');
}

/** The words of a TypeScript or JavaScript file. */
function wordsOfCode(text: string): Words {
  const out: Words = { comments: [], tests: [], strings: [] };
  const ast = parse(text, {
    sourceType: 'module',
    plugins: ['typescript'],
    errorRecovery: true,
    allowReturnOutsideFunction: true,
  });
  for (const c of ast.comments ?? []) {
    const at = c.start as number;
    out.comments.push(...linesOf(text, at, text.slice(at, c.end as number)));
  }
  const visit = (n: Node) => {
    if (n.type === 'ImportDeclaration') return;
    if (n.type === 'StringLiteral' || n.type === 'TemplateElement') {
      // A string's own quotes are no quotes of its words.
      const at = n.type === 'StringLiteral' ? n.start + 1 : n.start;
      const end = n.type === 'StringLiteral' ? n.end - 1 : n.end;
      out.strings.push(...shown(linesOf(text, at, text.slice(at, end))));
    }
    if (n.type === 'CallExpression') {
      const name = (n.arguments as Node[])[0];
      if (name && /^(StringLiteral|TemplateLiteral)$/.test(name.type) && namesTest(n))
        out.tests.push(...linesOf(text, name.start, text.slice(name.start + 1, name.end - 1)));
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'loc' || k === 'extra' || k.endsWith('Comments')) continue;
      if (Array.isArray(v)) {
        for (const x of v) if (isNode(x)) visit(x);
      } else if (isNode(v)) visit(v);
    }
  };
  visit(ast.program as unknown as Node);
  return out;
}

/** The lines with a space in them: one without is a value, not words. */
const shown = (lines: Line[]): Line[] => lines.filter((l) => /\s/.test(l.text.trim()));

/** The pieces of a text a pattern finds: its first group, or all of it. */
const found = (text: string, re: RegExp): Line[] =>
  [...text.matchAll(re)].flatMap((m) =>
    m[1] === undefined && m.length > 1
      ? []
      : linesOf(text, m.index + m[0].indexOf(m[1] ?? m[0]), m[1] ?? m[0]),
  );

const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;
/** The comments of the kinds of file that are not code of ours to parse, by the file's ending. */
const COMMENTS: { of: RegExp; read: (text: string) => Line[] }[] = [
  { of: /\.css$/, read: (t) => found(t, CSS_COMMENT) },
  {
    of: /\.(html|svg)$/,
    read: (t) => [
      ...found(t, /<!--[\s\S]*?-->/g),
      ...inside(t, 'style', (s) => found(s, CSS_COMMENT)),
      ...inside(t, 'script', (s) => found(s, C_COMMENT)),
    ],
  },
  { of: /\.cs$/, read: (t) => found(t, C_COMMENT) },
  { of: /\.py$/, read: (t) => [...found(t, HASH_COMMENT), ...found(t, /"""[\s\S]*?"""/g)] },
  { of: /\.ya?ml$|(^|\/)\.git(ignore|attributes)$/, read: (t) => found(t, HASH_COMMENT) },
  { of: /\.cmd$/, read: (t) => found(t, /^[ \t]*(?:@?rem\b|::).*$/gim) },
];
/** A comment of C#, or of a page's script; strings are stepped over. */
const C_COMMENT =
  /@"(?:""|[^"])*"|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|((?<!:)\/\/.*|\/\*[\s\S]*?\*\/)/g;
const HASH_COMMENT = /(?<=^|\s)#.*$/gm;

/** The strings of C# and Python, and what a page of the program shows: its texts and its attributes. */
const STRINGS: { of: RegExp; read: (text: string) => Line[] }[] = [
  {
    of: /\.(cs|py)$/,
    read: (t) =>
      [...t.matchAll(/(["'])((?:\\.|(?!\1)[^\\\n])*)\1/g)].flatMap((m) => linesOf(t, m.index + 1, m[2])),
  },
  { of: /^src\/\w+\/site\/.*\.html$/, read: (t) => [...found(t, />([^<>]+)</g), ...found(t, /="([^"]+)"/g)] },
];

/** What a reader finds inside a page's elements of one kind, at its place in the page. */
function inside(page: string, tag: string, read: (text: string) => Line[]): Line[] {
  return [...page.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'))].flatMap((m) => {
    const above = page.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length - 1;
    return read(m[1]).map((l) => ({ line: above + l.line, text: l.text }));
  });
}

/** What a data file says about itself. */
const ABOUT = /^\s*"?(?:about|description)"?:\s*(.*)$/gm;

/** The lines of a page's prose: its fenced code apart. */
function proseOf(text: string): Line[] {
  let fence: string | undefined;
  return text.split('\n').flatMap((l, i) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(l)?.[1];
    if (mark && (fence === undefined || mark.startsWith(fence))) {
      fence = fence === undefined ? mark : undefined;
      return [];
    }
    return fence === undefined ? [{ line: i + 1, text: l }] : [];
  });
}

/** The pages that record decisions, work, runs and who asked for them: that is what they hold. */
const RECORDS = /^(?:AGENTS\.md|docs\/(?:plan|open-items)\.md|docs\/(?:board|review|regression)\/.*)$/;

/** The lines of one file that hold a build label, as `line: what: the line`. */
export function labelsIn(file: string, text: string): string[] {
  const out = new Set<string>();
  const add = (lines: Line[], history = false) => {
    for (const l of lines) {
      const hit = labelIn(l.text, history);
      if (hit) out.add(`${l.line}: ${hit}: ${l.text.trim()}`);
    }
  };
  if (/\.mdc?$/.test(file)) add(proseOf(text));
  else if (/\.(m?ts|m?js|jxa)$/.test(file)) {
    const words = wordsOfCode(text);
    add(words.comments, true);
    add(words.tests, true);
    if (!/\.(test|e2e|spec)\.ts$/.test(file)) add(words.strings);
  } else {
    for (const kind of COMMENTS) if (kind.of.test(file)) add(kind.read(text), true);
    for (const kind of STRINGS) if (kind.of.test(file)) add(shown(kind.read(text)));
    if (/\.(json|ya?ml)$/.test(file))
      add(found(text, ABOUT).map((l) => ({ ...l, text: l.text.replace(/^"|",?$/g, '') })));
  }
  return [...out];
}

/** The lines of the repository's files that hold a build label. */
export function labelledWords(root: string, files: string[]): string[] {
  return files
    .filter(
      (f) =>
        (ours(f, ['src', 'scripts', 'examples', 'guide', 'docs', '.github', '.cursor']) ||
          !f.includes('/')) &&
        !RECORDS.test(f) &&
        !f.endsWith('.d.ts') &&
        // The rule's own test holds labels on purpose.
        f !== 'scripts/leftover-labels.test.ts',
    )
    .flatMap((f) => {
      try {
        return labelsIn(f, readFileSync(join(root, f), 'utf8')).map((l) => `${f}:${l}`);
      } catch (e) {
        return [`${f}: its words cannot be read: ${(e as Error).message}`];
      }
    });
}
