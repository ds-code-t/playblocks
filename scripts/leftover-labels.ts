// Build labels (a rule of the leftover check): a file's name, a comment and a test's name say what
// the code holds and does, never which build wrote it. Git keeps that.
//
// - A source file's name holds no number: a name with one names a build or a day, not what the file
//   holds. (The letters e2e in a name are the kind of test, not a number.)
// - A comment or a test's name holds no date, no build's number (the word batch, phase, round or
//   decision with a number after it) and no decision id (a capital or two with three digits, or with
//   one or two digits, a dash and an item's number).
//
// Names of things that exist today are not labels: a regression check, a principle by its number, a
// key, a version. The patterns are kept narrow enough to leave those alone.
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import ts from 'typescript';

/** What a comment may not hold, each with the words the check says. */
const LABELS: { is: string; re: RegExp }[] = [
  { is: 'a date', re: /\b20\d\d-\d\d-\d\d\b/ },
  { is: "a build's number", re: /\b(?:batch|phase|round|decision)(?:es|s)? #?\d+[a-z]?\b/i },
  { is: 'a decision id', re: /(?<![\w./#-])[A-Z]{1,2}\d{3}(?![\w%-])/ },
  { is: 'a decision id', re: /(?<![\w./#-])[A-Z]{1,2}\d{1,2}-\d{1,2}(?![\w%-])/ },
];

/** The source files the rule reads: ours under src/ and scripts/ (and examples/ for comments). */
const ours = (f: string, tops: string[]): boolean =>
  tops.some((t) => f.startsWith(`${t}/`)) &&
  !f.includes('/vendor/') &&
  !f.includes('/corpus/') &&
  !f.includes('/fixtures/') &&
  !f.includes('node_modules/');

/** Source files whose name holds a number. */
export function labelledNames(files: string[]): string[] {
  const out: string[] = [];
  for (const f of files) {
    if (!ours(f, ['src', 'scripts']) || !/\.(m?ts|m?js|cs|md|css|html)$/.test(f)) continue;
    const stem = basename(f)
      .replace(/\.(test|e2e)\.ts$/, '')
      .replace(/\.[a-z0-9]+$/, '')
      .replace(/e2e/g, '');
    if (/\d/.test(stem)) out.push(`${f}: a number in the file's name`);
  }
  return out;
}

/** The comments of a TypeScript or JavaScript file, each with where it starts. */
function commentsOf(file: string, text: string): { pos: number; text: string }[] {
  const sf = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    /\.m?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS,
  );
  const seen = new Map<number, string>();
  const add = (ranges?: ts.CommentRange[]) => {
    for (const c of ranges ?? []) seen.set(c.pos, text.slice(c.pos, c.end));
  };
  const visit = (n: ts.Node) => {
    add(ts.getLeadingCommentRanges(text, n.getFullStart()));
    add(ts.getTrailingCommentRanges(text, n.getEnd()));
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return [...seen].sort((a, b) => a[0] - b[0]).map(([pos, t]) => ({ pos, text: t }));
}

/** The comment lines of one file that hold a build label, as `line: what: the line`. */
export function labelsInComments(file: string, text: string): string[] {
  const out: string[] = [];
  for (const c of commentsOf(file, text)) {
    const first = text.slice(0, c.pos).split('\n').length;
    c.text.split('\n').forEach((l, i) => {
      const hit = LABELS.find((x) => x.re.test(l));
      if (hit) out.push(`${first + i}: ${hit.is}: ${l.trim()}`);
    });
  }
  return out;
}

/** The names of a file's tests (`test('…')`, `describe('…')`) that hold a build label, as `line: what: the name`. */
export function labelsInTestNames(file: string, text: string): string[] {
  const out: string[] = [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      let callee: ts.Expression = n.expression;
      while (ts.isPropertyAccessExpression(callee)) callee = callee.expression;
      if (ts.isIdentifier(callee) && /^(test|it|describe)$/.test(callee.text)) {
        const name = n.arguments[0].text;
        const hit = LABELS.find((x) => x.re.test(name));
        if (hit)
          out.push(
            `${sf.getLineAndCharacterOfPosition(n.arguments[0].getStart(sf)).line + 1}: ${hit.is}: ${name}`,
          );
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Comment lines and test names of the source files that hold a build label. */
export function labelledComments(root: string, files: string[]): string[] {
  const out: string[] = [];
  for (const f of files) {
    if (!ours(f, ['src', 'scripts', 'examples']) || !/\.(m?ts|m?js)$/.test(f) || f.endsWith('.d.ts'))
      continue;
    const text = readFileSync(join(root, f), 'utf8');
    for (const l of labelsInComments(f, text)) out.push(`${f}:${l}`);
    if (/\.(test|e2e|spec)\.ts$/.test(f)) for (const l of labelsInTestNames(f, text)) out.push(`${f}:${l}`);
  }
  return out;
}
