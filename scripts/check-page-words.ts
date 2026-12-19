// The page-words check (npm run check:page-words): a page script holds no literal list of the
// grammar's words.
//
// A menu, a filter or a pattern in a page script that lists words of the grammar is a second copy
// of the grammar, and it drifts: a word the grammar gains is missing from it, and a word the grammar
// refuses stays offered. A page script asks the program for the words instead (`phrases.schema`: the
// words by kind, the claims, the forms, the save places …). Rules:
//  1. The grammar's words are every written form of every word the shipped grammar defines, each
//     with the kind of its word (a state, a verb, a mode word, a save option …), read from the
//     program. Element types and value types are not counted: every script names them one at a time.
//  2. A list is quoted text written side by side in a page script (`src/**/site/*.js`, not
//     `vendor/`): the strings of an array (a `Set` is made from one), together with the strings of the
//     arrays inside it (the rows of a dropdown); the quoted keys of an object; the alternatives of a
//     regular expression, of the whole pattern and of each group in it (a pattern given to `RegExp`
//     as text too); and one string cut into pieces with `split`.
//  3. A list fails when two or more different words in it are words of one kind. One word of the
//     grammar among other text, or words of different kinds (`['cancel', 'discard', 'save']`: one
//     verb among button names), is not a list of the grammar's words. A word is compared as written,
//     capitals kept, the spaces around it dropped.
//  4. A word that is also a value of JSON (`true`, `false`, `null`) is not counted: a script that
//     writes it reads or writes data.
// What is not text is not looked at: a name of the code (a property or a method written without
// quotes) is the script's own, and a comparison or a choice between two strings is logic, not a list.
//
// Usage: node scripts/check-page-words.ts [root]. Exits non-zero and lists each list it found.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { stepEngine } from '../src/steps/index.ts';

/** One list of the grammar's words in a page script. */
interface WordList {
  file: string;
  line: number;
  /** What holds the list: an array, the keys of an object, a pattern, a string cut by split. */
  how: string;
  kind: string;
  words: string[];
}

/** Kinds whose words are names every script writes one at a time. */
const NAMES = new Set(['type', 'valuetype']);

/** Every written form of the shipped grammar's words, each with the kinds of the words it is a form of. */
export function grammarWordKinds(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const f of stepEngine(join(import.meta.dirname, '..'), ['default']).compiled.forms) {
    if (NAMES.has(f.kind) || isJsonValue(f.text)) continue;
    let kinds = out.get(f.text);
    if (!kinds) out.set(f.text, (kinds = new Set()));
    kinds.add(f.kind);
  }
  return out;
}

function isJsonValue(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** The page scripts Git knows under root: the .js files of every site folder under src, vendored code left out. */
function pageScripts(root: string): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\n')
    .map((f) => f.trim())
    .filter((f) => /\/site\/[^/]+\.js$/.test(f) && !f.includes('/vendor/') && existsSync(join(root, f)));
}

/**
 * The lists of alternatives in a regular expression's source: the whole pattern cut at its `|`, and
 * each group in it likewise, however deep. An alternative is kept as the plain text it matches when
 * it is plain text (`reveal\.(open|close)` gives `open`, `close`).
 */
function alternatives(source: string): string[][] {
  const out: string[][] = [];
  const cut = (s: string) => {
    const alts: string[] = [];
    const groups: string[] = [];
    let depth = 0;
    let inClass = false;
    let start = 0;
    let groupAt = -1;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') i++;
      else if (inClass) inClass = c !== ']';
      else if (c === '[') inClass = true;
      else if (c === '(') {
        if (depth++ === 0) groupAt = i;
      } else if (c === ')') {
        if (--depth === 0) groups.push(s.slice(groupAt + 1, i));
      } else if (c === '|' && depth === 0) {
        alts.push(s.slice(start, i));
        start = i + 1;
      }
    }
    alts.push(s.slice(start));
    if (alts.length > 1) out.push(alts.map(plainText));
    // What a group holds, without the mark that says what kind of group it is.
    for (const g of groups) cut(g.replace(/^\?(?:[:=!]|<[=!]|<\w+>)/, ''));
  };
  cut(source);
  return out;
}

/** An alternative as the text it matches: anchors and word edges dropped, an escaped space or mark as itself. */
function plainText(alt: string): string {
  return alt
    .replace(/\\s[+*]?| \+/g, ' ')
    .replace(/\\b|[\^$]/g, '')
    .replace(/\\([.\-/])/g, '$1')
    .trim();
}

/** The text of a string written with no parts worked out (a quoted string, a plain template). */
function textOf(n: ts.Node): string | undefined {
  return ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text : undefined;
}

/** The source of a regular expression literal, without its slashes and flags. */
function patternOf(n: ts.RegularExpressionLiteral): string {
  return n.text.slice(1, n.text.lastIndexOf('/'));
}

/** Every list of the grammar's words in one page script's text, by the rules above. */
function wordListsIn(file: string, text: string, words: Map<string, Set<string>>): WordList[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const out: WordList[] = [];
  const judge = (at: ts.Node, how: string, texts: string[]) => {
    const byKind = new Map<string, Set<string>>();
    for (const raw of texts) {
      const t = raw.trim();
      for (const kind of words.get(t) ?? []) {
        let found = byKind.get(kind);
        if (!found) byKind.set(kind, (found = new Set()));
        found.add(t);
      }
    }
    for (const [kind, found] of byKind)
      if (found.size > 1)
        out.push({
          file,
          line: sf.getLineAndCharacterOfPosition(at.getStart(sf)).line + 1,
          how,
          kind,
          words: [...found],
        });
  };
  const visit = (n: ts.Node) => {
    if (ts.isArrayLiteralExpression(n)) {
      const texts: string[] = [];
      for (const el of n.elements) {
        const own = textOf(el);
        if (own !== undefined) texts.push(own);
        else if (ts.isArrayLiteralExpression(el))
          for (const cell of el.elements) {
            const t = textOf(cell);
            if (t !== undefined) texts.push(t);
          }
      }
      judge(n, 'an array', texts);
    } else if (ts.isObjectLiteralExpression(n)) {
      judge(
        n,
        'the keys of an object',
        n.properties.flatMap((p) => (p.name && ts.isStringLiteral(p.name) ? [p.name.text] : [])),
      );
    } else if (ts.isRegularExpressionLiteral(n)) {
      for (const alts of alternatives(patternOf(n))) judge(n, 'a pattern', alts);
    } else if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const first = n.arguments?.[0];
      if (ts.isIdentifier(n.expression) && n.expression.text === 'RegExp' && first) {
        const pattern = textOf(first);
        if (pattern !== undefined) for (const alts of alternatives(pattern)) judge(n, 'a pattern', alts);
      } else if (ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === 'split' && first) {
        const whole = textOf(n.expression.expression);
        const by = ts.isRegularExpressionLiteral(first) ? new RegExp(patternOf(first)) : textOf(first);
        if (whole !== undefined && by !== undefined) judge(n, 'a string cut by split', whole.split(by));
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every list of the grammar's words in the page scripts under root. */
export function pageWordLists(root: string, words = grammarWordKinds()): WordList[] {
  return pageScripts(root).flatMap((f) => wordListsIn(f, readFileSync(join(root, f), 'utf8'), words));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.argv[2] ?? join(import.meta.dirname, '..'));
  const found = pageWordLists(root);
  if (found.length) {
    for (const l of found)
      console.error(
        `  ${l.file}:${l.line}: ${l.how} lists ${l.words.length} ${l.kind} words of the grammar (${l.words.join(', ')})`,
      );
    console.error(
      `page-words check: ${found.length} list(s) of the grammar's words in page scripts: ask the program for them (phrases.schema)`,
    );
    process.exit(1);
  }
  console.log("page-words check ok: no page script lists the grammar's words");
}
