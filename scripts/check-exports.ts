// The export check (npm run check:exports): every export is used by another file.
//
// An export says "another file needs this". When none does, either the word `export` is extra (the
// file uses the thing itself) or the code is dead; a module's index that hands on a name nobody takes
// is the same. Rules:
//  1. An export of a file under src/ or scripts/ is imported by another file: by name, through an
//     index that hands it on to a file that imports it, or as a property of the whole module
//     (`import * as m`, `await import(…)`).
//  2. What is handed to code outside this check counts as used: the files package.json names under
//     `exports` and `bin` (their source under src/), and the modules a page script loads
//     (`import('/lib/<module>/<file>.js')` in a site folder), which the page reads by name. A name a
//     page script's import statement takes from a served file is used by it, and no other of the file is.
//  3. A default export is what a tool loads by the file's path (a Playwright reporter, a run's setup):
//     it counts as used when another file names that file.
// A test is a file like any other: what only a test imports passes (a reset or a stand-in a test
// needs is no dead code, and the check cannot tell it from code only its own test runs).
//
// Usage: node scripts/check-exports.ts [root]. Exits non-zero and lists each export nothing uses.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const posix = (p: string): string => p.split(sep).join('/');

/** One export nothing uses. */
interface UnusedExport {
  file: string;
  line: number;
  name: string;
  /** Whether the file declares the name and uses it itself (the word `export` is all that is extra). */
  usedInFile: boolean;
}

interface Exported {
  line: number;
  /** A name handed on from another file (`export { a } from './a.ts'`): that file and the name there. */
  from?: string;
  orig?: string;
  /** A whole module handed on as one object (`export * as ns from './a.ts'`): that file. */
  whole?: string;
}

interface FileFacts {
  exports: Map<string, Exported>;
  /** `export * from` targets. */
  stars: string[];
  /** How often each identifier is written in the file. */
  ids: Map<string, number>;
  text: string;
}

/**
 * Each node of a tree, a parent before its children, in the order they are written. A loop, not
 * recursion: a long chain (`src/lexicon/uscities.ts` joins thousands of strings with `+`, one level
 * each) is deeper than a recursive walk's stack.
 */
function walk(root: ts.Node, each: (n: ts.Node) => void): void {
  const stack: ts.Node[] = [root];
  while (stack.length) {
    const n = stack.pop() as ts.Node;
    each(n);
    const kids: ts.Node[] = [];
    ts.forEachChild(n, (c) => {
      kids.push(c);
    });
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i] as ts.Node);
  }
}

/** The files the check reads: TypeScript under src/ and scripts/ that Git knows. */
function sourceFiles(root: string): string[] {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src', 'scripts'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\n')
    .map((f) => f.trim())
    .filter(
      (f) =>
        /\.m?ts$/.test(f) &&
        !f.endsWith('.d.ts') &&
        !f.includes('/vendor/') &&
        !f.includes('/fixtures/') &&
        existsSync(join(root, f)),
    );
}

/** The source files package.json hands to the package's users (`exports`, `bin`), as POSIX paths. */
function packageEntries(root: string): Set<string> {
  const out = new Set<string>();
  const pkgFile = join(root, 'package.json');
  if (!existsSync(pkgFile)) return out;
  const pkg = JSON.parse(readFileSync(pkgFile, 'utf8')) as Record<string, unknown>;
  const visit = (v: unknown) => {
    if (typeof v === 'string') {
      const m = /^\.\/dist\/(.+)\.js$/.exec(v);
      if (m) out.add(`src/${m[1]}.ts`);
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) visit(x);
  };
  visit(pkg.exports);
  visit(pkg.bin);
  visit(pkg.main);
  return out;
}

/**
 * What the page scripts load of the source files served to a page, as POSIX paths: the files taken
 * whole (`import('/lib/template/reference.js')`, whose names the page reads by hand), and each name an
 * import statement takes (`import { a } from './lib/dashboard/entities.js'`; beside other served files,
 * `'../records/moments.js'`), with the page script that takes it.
 */
function pageLoads(root: string): {
  whole: Set<string>;
  names: { file: string; name: string; by: string }[];
} {
  const whole = new Set<string>();
  const names: { file: string; name: string; by: string }[] = [];
  const pages = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'src'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\n')
    .filter((f) => /\/site\/[^/]+\.(html|js)$/.test(f) && existsSync(join(root, f)));
  for (const by of pages) {
    const text = readFileSync(join(root, by), 'utf8');
    for (const m of text.matchAll(/import\(\s*['"]\/lib\/([\w/-]+)\.js['"]\s*\)/g))
      whole.add(`src/${m[1]}.ts`);
    for (const m of text.matchAll(
      /\bimport\s*\{([^}]*)\}\s*from\s*['"](?:\.\/lib|\/lib|\.\.)\/([\w-]+\/[\w-]+)\.js['"]/g,
    ))
      for (const n of m[1].split(','))
        if (n.trim())
          names.push({ file: `src/${m[2]}.ts`, name: n.trim().split(/\s+as\s+/)[0] as string, by });
  }
  return { whole, names };
}

/** Every export nothing uses, by the rules above. */
export function unusedExports(root: string): UnusedExport[] {
  const files = sourceFiles(root);
  const known = new Set(files);
  const facts = new Map<string, FileFacts>();
  /** `file::name` -> the files that take that name from it (`*`: the whole module). */
  const takers = new Map<string, Set<string>>();
  const take = (file: string, name: string, by: string) => {
    const k = `${file}::${name}`;
    let s = takers.get(k);
    if (!s) takers.set(k, (s = new Set()));
    s.add(by);
  };
  const target = (from: string, spec: string): string | undefined => {
    if (!spec.startsWith('.')) return undefined;
    const p = posix(relative(root, resolve(root, dirname(from), spec)));
    for (const c of [p, `${p}.ts`, `${p}/index.ts`, p.replace(/\.js$/, '.ts')]) if (known.has(c)) return c;
    return undefined;
  };

  for (const f of files) {
    const text = readFileSync(join(root, f), 'utf8');
    const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true);
    const exports = new Map<string, Exported>();
    const stars: string[] = [];
    const ids = new Map<string, number>();
    const line = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
    /** A module held in a variable: each property read of it takes that name; any other use takes all. */
    const held: { name: string; of: string }[] = [];
    const visit = (n: ts.Node) => {
      if (ts.isIdentifier(n)) ids.set(n.text, (ids.get(n.text) ?? 0) + 1);
      if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
        const to = target(f, n.moduleSpecifier.text);
        const c = n.importClause;
        if (to && c) {
          if (c.name) take(to, 'default', f);
          if (c.namedBindings && ts.isNamespaceImport(c.namedBindings))
            held.push({ name: c.namedBindings.name.text, of: to });
          else if (c.namedBindings)
            for (const e of c.namedBindings.elements) take(to, (e.propertyName ?? e.name).text, f);
        }
      } else if (ts.isExportDeclaration(n)) {
        const to =
          n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)
            ? target(f, n.moduleSpecifier.text)
            : undefined;
        if (n.exportClause && ts.isNamedExports(n.exportClause)) {
          for (const e of n.exportClause.elements)
            exports.set(e.name.text, {
              line: line(e),
              ...(to ? { from: to, orig: (e.propertyName ?? e.name).text } : {}),
            });
        } else if (n.exportClause && ts.isNamespaceExport(n.exportClause)) {
          // `export * as ns from './a.ts'`: the module handed on as one object. Whoever takes `ns`
          // may read any part of it (a page script included), so a taker of `ns` takes it whole.
          exports.set(n.exportClause.name.text, { line: line(n.exportClause), ...(to ? { whole: to } : {}) });
        } else if (to) stars.push(to);
      } else if (ts.isExportAssignment(n)) exports.set('default', { line: line(n) });
      else if (
        ts.canHaveModifiers(n) &&
        ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
      ) {
        const dflt = ts.getModifiers(n)!.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
        if (ts.isVariableStatement(n)) {
          const names = (b: ts.BindingName): string[] =>
            ts.isIdentifier(b)
              ? [b.text]
              : b.elements.flatMap((el) => (ts.isOmittedExpression(el) ? [] : names(el.name)));
          for (const d of n.declarationList.declarations)
            for (const name of names(d.name)) exports.set(name, { line: line(d) });
        } else {
          const named = (n as { name?: ts.Node }).name;
          if (dflt) exports.set('default', { line: line(n) });
          else if (named && ts.isIdentifier(named)) exports.set(named.text, { line: line(n) });
        }
      }
      // A type named through its module: `import('./a.ts').A`; `typeof import('./a.ts')` takes it whole.
      if (
        ts.isImportTypeNode(n) &&
        ts.isLiteralTypeNode(n.argument) &&
        ts.isStringLiteral(n.argument.literal)
      ) {
        const to = target(f, n.argument.literal.text);
        let q = n.qualifier;
        while (q && ts.isQualifiedName(q)) q = q.left;
        if (to) take(to, q && !n.isTypeOf ? q.text : '*', f);
      }
      // A module loaded when it is needed: `(await import(p)).a`, `const { a } = await import(p)`,
      // `const m = await import(p)`; anything else takes the whole module.
      if (
        ts.isCallExpression(n) &&
        n.expression.kind === ts.SyntaxKind.ImportKeyword &&
        n.arguments[0] &&
        ts.isStringLiteralLike(n.arguments[0])
      ) {
        const to = target(f, n.arguments[0].text);
        if (to) {
          let p: ts.Node = n.parent;
          if (ts.isAwaitExpression(p)) p = p.parent;
          while (ts.isParenthesizedExpression(p) || ts.isAsExpression(p)) p = p.parent;
          const then =
            ts.isPropertyAccessExpression(p) && p.name.text === 'then' && ts.isCallExpression(p.parent)
              ? p.parent.arguments[0]
              : undefined;
          if (then && ts.isArrowFunction(then) && then.parameters[0]) {
            // `import(p).then((m) => m.a(…))` or `.then(({ a }) => …)`
            const param = then.parameters[0].name;
            if (ts.isObjectBindingPattern(param)) {
              for (const el of param.elements) take(to, (el.propertyName ?? el.name).getText(sf), f);
            } else {
              walk(then.body, (x) => {
                if (ts.isIdentifier(x) && x.text === param.getText(sf) && x !== param) {
                  if (ts.isPropertyAccessExpression(x.parent) && x.parent.expression === x)
                    take(to, x.parent.name.text, f);
                  else take(to, '*', f);
                }
              });
            }
          } else if (ts.isPropertyAccessExpression(p)) take(to, p.name.text, f);
          else if (ts.isVariableDeclaration(p) && ts.isObjectBindingPattern(p.name)) {
            for (const el of p.name.elements)
              if (el.dotDotDotToken) take(to, '*', f);
              else take(to, (el.propertyName ?? el.name).getText(sf), f);
          } else if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name))
            held.push({ name: p.name.text, of: to });
          else take(to, '*', f);
        }
      }
    };
    walk(sf, visit);
    if (held.length) {
      walk(sf, (n) => {
        if (ts.isIdentifier(n)) {
          const h = held.find((x) => x.name === n.text);
          const p = n.parent;
          if (h) {
            if (ts.isPropertyAccessExpression(p) && p.expression === n) take(h.of, p.name.text, f);
            else if (ts.isQualifiedName(p) && p.left === n) take(h.of, p.right.text, f);
            else if (!(ts.isNamespaceImport(p) || (ts.isVariableDeclaration(p) && p.name === n)))
              take(h.of, '*', f);
          }
        }
      });
    }
    facts.set(f, { exports, stars, ids, text });
  }

  const page = pageLoads(root);
  for (const n of page.names) take(n.file, n.name, n.by);
  const entries = new Set([...packageEntries(root), ...page.whole]);
  /** The files that end up using a name of a file, through any index that hands it on. */
  const users = (file: string, name: string, seen = new Set<string>()): Set<string> => {
    const k = `${file}::${name}`;
    const out = new Set<string>();
    if (seen.has(k)) return out;
    seen.add(k);
    // An index that hands the name on is no user itself: whoever takes it from the index is.
    const add = (by: string, as: string) => {
      if (entries.has(by)) out.add(by);
      for (const u of users(by, as, seen)) out.add(u);
    };
    for (const by of takers.get(k) ?? []) out.add(by);
    for (const by of takers.get(`${file}::*`) ?? []) out.add(by);
    for (const [by, ff] of facts) {
      for (const [as, e] of ff.exports)
        if ((e.from === file && e.orig === name) || e.whole === file) add(by, as);
      if (ff.stars.includes(file)) add(by, name);
    }
    out.delete(file);
    return out;
  };

  const out: UnusedExport[] = [];
  for (const [f, ff] of facts) {
    if (entries.has(f)) continue;
    for (const [name, e] of ff.exports) {
      const by = users(f, name);
      if (name === 'default' && !by.size) {
        // Loaded by path: another file names this file.
        const stem = basename(f).replace(/\.m?ts$/, '');
        if ([...facts].some(([g, gf]) => g !== f && new RegExp(`['\`/]${stem}\\b`).test(gf.text))) continue;
      }
      if (!by.size)
        out.push({
          file: f,
          line: e.line,
          name,
          usedInFile: !e.from && name !== 'default' && (ff.ids.get(name) ?? 0) > 1,
        });
    }
  }
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.argv[2] ?? join(import.meta.dirname, '..'));
  const found = unusedExports(root);
  if (found.length) {
    for (const u of found)
      console.error(
        `  ${u.file}:${u.line}: ${u.name}: nothing imports it${u.usedInFile ? ' (the file uses it: drop the word export)' : ''}`,
      );
    console.error(`export check: ${found.length} export(s) nothing uses`);
    process.exit(1);
  }
  console.log('export check ok: every export is used by another file');
}
