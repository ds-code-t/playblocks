// The reference check (npm run check:references): only the template module tells a reference.
//
// Whether a text holds a reference, where one starts and ends, and what is inside it is read by the
// template module alone (`hasReference`, `isReference`, `onlyReference`, `references`,
// `referenceEnd`, `mapReferences`, `reference.readHead`, `reference.parse`; the Workbench's pages
// load the same reader as `window.pbRef`). A test for the braces written anywhere else is a second
// reader, and it drifts: it takes `{{ name }}` or a reference over two lines for one, misses a
// tagged literal, or ends a nested reference early. Rules:
//  1. Every source file under `src` is read (`.ts`, `.js`, `.mjs`), except the template module, the
//     vendored scripts and the tests (`*.test.ts`, `*.e2e.ts`), whose braces are data they check.
//  2. A test is a regular expression (a literal, or text given to `RegExp`), a string test
//     (`includes`, `startsWith`, `endsWith`, `indexOf`, `lastIndexOf`, `split`, `replace`,
//     `replaceAll`, `match`, `matchAll`, `search`) or a comparison (`===`, `!==`), and it fails when
//     the text it tests for holds a reference's mark, `{{` or `}}`.
//  3. One whole reference written out (`{{table}}`, `{{${name}}}`) is text being matched, not a
//     reading of the marks, and is not counted.
// What is not a test is not looked at: a comment, an example sentence, a help text or a message
// that shows a reference, and code that writes one (`{{${name}}}`).
//
// Usage: node scripts/check-references.ts [root]. Exits non-zero and lists each test it found.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

/** One test for a reference's marks written outside the template module. */
interface MarkTest {
  file: string;
  line: number;
  /** What tests: a pattern, a string test by its method, a comparison. */
  how: string;
  /** The text it tests for, as written. */
  text: string;
}

const STRING_TESTS = new Set([
  'includes',
  'startsWith',
  'endsWith',
  'indexOf',
  'lastIndexOf',
  'split',
  'replace',
  'replaceAll',
  'match',
  'matchAll',
  'search',
]);

/** The source files the check reads under root. */
function sourceFiles(root: string): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\n')
    .map((f) => f.trim())
    .filter(
      (f) =>
        /\.(ts|js|mjs)$/.test(f) &&
        !/\.(test|e2e)\.ts$/.test(f) &&
        !f.startsWith('src/template/') &&
        !f.includes('/vendor/') &&
        existsSync(join(root, f)),
    );
}

/**
 * True when a text holds a reference's mark once every whole reference written out is taken away:
 * `{{` or `}}` in text, `\{\{` or `\}\}` in a pattern (where a bare brace is a count, `a{2}`). A
 * whole reference is a name between the marks (letters, digits, `_`, `$`, dots, or a gap left by a
 * substitution).
 */
export function holdsMark(text: string, pattern = false): boolean {
  if (pattern) {
    const rest = text.replace(/\\\{\\\{[\w$\u0000]+(?:\\?\.[\w$\u0000]+)*\\\}\\\}/g, '');
    return /\\\{\\\{|\\\}\\\}/.test(rest);
  }
  const rest = text.replace(/\{\{[\w$\u0000]+(?:\.[\w$\u0000]+)*\}\}/g, '');
  return /\{\{|\}\}/.test(rest);
}

/** The text of a string literal, or of a template with each substitution as a gap; else undefined. */
function textOf(n: ts.Node): string | undefined {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (ts.isTemplateExpression(n))
    return n.head.text + n.templateSpans.map((s) => `\u0000${s.literal.text}`).join('');
  return undefined;
}

/** A regular expression literal's pattern (between its slashes). */
const patternOf = (n: ts.RegularExpressionLiteral): string => n.text.slice(1, n.text.lastIndexOf('/'));

/** The tests for a reference's marks in one file's text. */
export function markTestsIn(file: string, text: string): MarkTest[] {
  const kind = file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const out: MarkTest[] = [];
  const flag = (at: ts.Node, how: string, tested: string | undefined) => {
    if (tested === undefined || !holdsMark(tested, how === 'a pattern')) return;
    out.push({
      file,
      line: sf.getLineAndCharacterOfPosition(at.getStart(sf)).line + 1,
      how,
      text: tested.replace(/\u0000/g, '${…}'),
    });
  };
  const visit = (n: ts.Node) => {
    if (ts.isRegularExpressionLiteral(n)) flag(n, 'a pattern', patternOf(n));
    else if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && n.arguments?.length) {
      const first = n.arguments[0]!;
      if (ts.isIdentifier(n.expression) && n.expression.text === 'RegExp')
        flag(n, 'a pattern', textOf(first));
      else if (ts.isPropertyAccessExpression(n.expression) && STRING_TESTS.has(n.expression.name.text))
        flag(n, `a string test (${n.expression.name.text})`, textOf(first));
    } else if (
      ts.isBinaryExpression(n) &&
      (n.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken ||
        n.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken)
    ) {
      flag(n, 'a comparison', textOf(n.left) ?? textOf(n.right));
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every test for a reference's marks in the source files under root. */
function markTests(root: string): MarkTest[] {
  return sourceFiles(root).flatMap((f) => markTestsIn(f, readFileSync(join(root, f), 'utf8')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.argv[2] ?? join(import.meta.dirname, '..'));
  const found = markTests(root);
  if (found.length) {
    for (const t of found) console.error(`  ${t.file}:${t.line}: ${t.how} for ${JSON.stringify(t.text)}`);
    console.error(
      `reference check: ${found.length} test(s) for a reference's braces outside the template module: ask it (hasReference, isReference, references, referenceEnd, reference.readHead)`,
    );
    process.exit(1);
  }
  console.log('reference check ok: only the template module tells a reference');
}
