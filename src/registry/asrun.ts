// How a tool (the Workbench, a live session, a command) reads a file of the project as a run does. A run has
// Playwright to find what a file imports and to compile it; a tool has only Node. So here, by Playwright's own
// rules: what an import may leave out and the aliases of `tsconfig.json`; a file that is written as a module in a
// project that is none; and TypeScript that is more than types to take off. A tool may go on for days, too: what
// was written again since it was run is run anew, with all that imports it.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire, isBuiltin, type RegisterHooksOptions, stripTypeScriptTypes } from 'node:module';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileFunction } from 'node:vm';

const require = createRequire(import.meta.url);

/** Whether a file is a module: by its ending, else by the nearest package.json. */
export function isModule(path: string): boolean {
  const ending = /\.([mc])[jt]s$/i.exec(path)?.[1].toLowerCase();
  if (ending) return ending === 'm';
  for (let dir = dirname(path); ; dir = dirname(dir)) {
    const file = join(dir, 'package.json');
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).type === 'module';
    if (dir === dirname(dir)) return false;
  }
}

/** The file of the project a module's address names, whatever stamp stands behind it; none of a package. */
const ownFile = (url: string | undefined): string | undefined =>
  url?.startsWith('file:') && !url.includes('/node_modules/') ? fileURLToPath(url) : undefined;

// ---------- what an import finds ----------

/** What a file may be called where an import writes it with this ending, or with none. */
const ENDINGS: [written: string, is: string[]][] = [
  ['.js', ['.jsx', '.ts', '.tsx']],
  ['.jsx', ['.tsx']],
  ['.cjs', ['.cts']],
  ['.mjs', ['.mts']],
  ['', ['.js', '.ts', '.jsx', '.tsx', '.cjs', '.mjs', '.cts', '.mts']],
];
const kindOf = (path: string) => statSync(path, { throwIfNoEntry: false });

/** The file a path means: itself, with the ending it leaves out or has once it is compiled, or a folder's index. */
function fileAt(path: string): string | undefined {
  if (kindOf(path)?.isFile()) return path;
  const [written, endings] = ENDINGS.find(([x]) => path.endsWith(x))!;
  const stem = path.slice(0, path.length - written.length);
  const hit = endings.map((x) => stem + x).find((x) => kindOf(x)?.isFile());
  if (hit || !kindOf(path)?.isDirectory() || existsSync(join(path, 'package.json'))) return hit;
  return fileAt(join(path, 'index'));
}

/** What a `tsconfig.json` says of imports: its aliases, what they and a plain path start from, and whether scripts take them. */
interface Aliases {
  paths: Record<string, string[]>;
  from?: string;
  base?: string;
  scripts?: boolean;
}

/** What a `tsconfig.json` holds, which may have comments, and a comma after the last of a list. */
function configIn(file: string): {
  extends?: string | string[];
  references?: { path: string }[];
  compilerOptions?: { paths?: Record<string, string[]>; baseUrl?: string; allowJs?: boolean };
} {
  const without = (text: string, what: string) =>
    text.replace(new RegExp(`("(?:\\\\.|[^"\\\\])*")|${what}`, 'g'), (_, said?: string) => said ?? ' ');
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  try {
    return JSON.parse(without(without(text, '//.*|/\\*[\\s\\S]*?\\*/'), ',(?=\\s*[}\\]])'));
  } catch (e) {
    throw new Error(`cannot read ${file}: ${(e as Error).message}`);
  }
}

/** The file another configuration is, as `extends` or a reference names it: by its path, or in a package. */
function configNamed(name: string, by: string): string | undefined {
  const at = resolve(dirname(by), name);
  const own = [at, `${at}.json`, join(at, 'tsconfig.json')].find((x) => kindOf(x)?.isFile());
  if (own || name.startsWith('.') || isAbsolute(name)) return own;
  for (const x of [name, `${name}.json`, `${name}/tsconfig.json`])
    try {
      return createRequire(by).resolve(x);
    } catch {
      // Not called so.
    }
  return undefined;
}

/** The aliases of a configuration, what it extends first, and of those it refers to. */
function aliasesIn(file: string, others: Aliases[] = [], seen = new Set<string>()): Aliases[] {
  const own: Aliases = { paths: {} };
  if (seen.has(file)) return [own];
  seen.add(file);
  const { extends: over, references, compilerOptions: says = {} } = configIn(file);
  for (const name of [over ?? []].flat()) {
    const at = configNamed(name, file);
    if (at) Object.assign(own, aliasesIn(at, others, seen)[0]);
  }
  if (says.allowJs !== undefined) own.scripts = says.allowJs;
  else if (file.endsWith('jsconfig.json')) own.scripts ??= true;
  if (says.paths) Object.assign(own, { paths: says.paths, from: dirname(file) });
  if (says.baseUrl !== undefined) own.base = resolve(dirname(file), says.baseUrl);
  for (const { path } of references ?? []) {
    const at = configNamed(path, file);
    if (at) others.push(aliasesIn(at, others, seen)[0]!);
  }
  return [own, ...others];
}

/** The aliases in force for a file: those of the nearest `tsconfig.json`, or `jsconfig.json`, above it. */
function aliasesFor(path: string, read: Map<string, Aliases[]>): Aliases[] {
  for (let dir = dirname(path); ; dir = dirname(dir)) {
    const file = ['tsconfig.json', 'jsconfig.json'].map((x) => join(dir, x)).find((x) => existsSync(x));
    if (file) {
      if (!read.has(file)) read.set(file, aliasesIn(file));
      return read.get(file)!;
    }
    if (dir === dirname(dir)) return [];
  }
}

/** The file an alias leads to: of several that fit, the one that says most in front of its star. */
function byAlias(name: string, all: Aliases[], script: boolean): string | undefined {
  for (const { paths, from, base, scripts } of all) {
    if (script && !scripts) continue;
    let best: { said: number; file: string } | undefined;
    for (const [alias, targets] of [...Object.entries(paths), ...(base ? [['*', ['*']] as const] : [])]) {
      const [front, back] = alias.split('*') as [string, string?];
      const fits =
        back === undefined
          ? name === alias
          : name.startsWith(front) && name.slice(front.length).endsWith(back);
      if (!fits || front.length <= (best?.said ?? -1)) continue;
      const star = back === undefined ? '' : name.slice(front.length, name.length - back.length);
      for (const to of targets) {
        const file = fileAt(
          resolve(
            base ?? from ?? '.',
            to.replace('*', () => star),
          ),
        );
        if (file) best = { said: front.length, file };
      }
    }
    if (best) return best.file;
  }
  return undefined;
}

// ---------- how a file is read ----------

/** What Node does not take off TypeScript, since it is code: an enum, a namespace, a parameter that is a property. */
const MORE_THAN_TYPES =
  /\b(?:enum|namespace|module)\s+[\w$]|\bconstructor\s*\([^)]*\b(?:public|private|protected|readonly)\s|\bimport\s+[\w$]+\s*=/;
/** Names taken in from another file, one of which may be a type: a type's begins so. */
const NAMES_TAKEN = /\bimport\s+(?:[\w$]+\s*,\s*)?\{[^}]*\b[A-Z][^}]*\}\s*from\b/;

/** TypeScript with its types taken off, by Node, which says nothing of how new that is. */
function untyped(source: string, mode: 'strip' | 'transform'): string {
  const say = process.emitWarning;
  process.emitWarning = (() => {}) as typeof process.emitWarning;
  try {
    return stripTypeScriptTypes(source, { mode });
  } finally {
    process.emitWarning = say;
  }
}

/**
 * TypeScript as the code it is, where Node by itself would not read it as a run does; undefined where it would.
 * What is taken in and used as a type alone is left out, as TypeScript has it, with no word of the file's that says
 * that it is one.
 */
function codeOf(source: string): string | undefined {
  const more = MORE_THAN_TYPES.test(source);
  if (!more && !NAMES_TAKEN.test(source)) return undefined;
  let code: string;
  try {
    code = untyped(source, 'strip');
  } catch (e) {
    // What is no TypeScript at all is Node's to refuse, naming the place.
    if (!more || (e as { code?: string }).code !== 'ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX') return undefined;
    code = untyped(source, 'transform');
  }
  const taken = /\bimport\s+(?:([\w$]+)\s*,\s*)?\{([^}]*)\}(\s*from\s*(?:"[^"]*"|'[^']*'))/g;
  const rest = code.replace(taken, '');
  const used = (name: string) => new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`).test(rest);
  return code.replace(taken, (all, itself: string | undefined, names: string, from: string) => {
    const each = names.split(',').filter((x) => x.trim());
    const kept = each.filter((x) =>
      used(
        x
          .trim()
          .split(/\s+as\s+/)
          .at(-1)!,
      ),
    );
    if (kept.length === each.length) return all;
    // Its lines stay where they are.
    const lines = '\n'.repeat(all.split('\n').length - 1);
    if (!kept.length && !(itself && used(itself))) return lines;
    return `import ${itself ? `${itself}, ` : ''}{${kept.join(',').replace(/\n/g, ' ')}}${from}${lines}`;
  });
}

/** A line that may import or export by the words of a module. */
const MAY_BE_MODULE = /^\s*(?:import\b\s*[\w$*{'"]|export\b\s*[\w*{])/m;
/** What a script is given, and a module is not. */
const GIVEN = {
  require: 'process.getBuiltinModule("node:module").createRequire(import.meta.filename)',
  __filename: 'import.meta.filename',
  __dirname: 'import.meta.dirname',
  module: '{ exports: {} }',
  exports: 'module.exports',
};
/** A script's own way of giving something. */
const GIVES = /\bmodule\.exports\b|^\s*exports\.[\w$]+\s*=/m;

/** Whether a file that is a script by its place is written as a module: what no script can be compiled of. */
function writtenAsModule(source: string, code: () => string): boolean {
  if (!MAY_BE_MODULE.test(source)) return false;
  try {
    compileFunction(code(), Object.keys(GIVEN));
    return false;
  } catch {
    return true;
  }
}

/** A file of the project as a run reads it; undefined where Node reads it so by itself. */
function asRun(path: string): { format: string; source: string } | undefined {
  const typed = /\.[mc]?ts$/.test(path);
  if (!typed && !path.endsWith('.js')) return undefined;
  const source = readFileSync(path, 'utf8');
  const code = typed ? codeOf(source) : undefined;
  const written = code ?? source;
  const plain = () => (typed && code === undefined ? untyped(source, 'strip') : written);
  if (isModule(path)) return code === undefined ? undefined : { format: 'module', source: code };
  if (/\.c[jt]s$/.test(path) || !writtenAsModule(written, plain))
    return code === undefined ? undefined : { format: 'commonjs', source: code };
  // It may use what a script is given, all in its first line, so that every line stays where it is.
  const gives = GIVES.test(written);
  const uses = (x: string) =>
    x === 'module' || x === 'exports' ? gives : new RegExp(`\\b${x}\\b`).test(written);
  const makes = (x: string) =>
    new RegExp(`\\b(?:const|let|var|function|import)\\s[^;=(]*\\b${x}\\b`).test(written);
  const given = Object.entries(GIVEN)
    .filter(([x]) => uses(x) && !makes(x))
    .map(([x, is]) => `const ${x} = ${is}; `);
  return {
    format: typed && code === undefined ? 'module-typescript' : 'module',
    source: `${given.join('')}${written}${gives ? '\nexport default module.exports;\n' : ''}`,
  };
}

// ---------- what was written again ----------

/** A file that was run: when it was written, what it imports, and how often it was run anew. */
interface Ran {
  written: string;
  imports: Set<string>;
  again: number;
}
const ran = new Map<string, Ran>();
const ranOf = (path: string): Ran => {
  let r = ran.get(path);
  if (!r) ran.set(path, (r = { written: '', imports: new Set(), again: 0 }));
  return r;
};
const writtenAt = (path: string): string => {
  const at = kindOf(path);
  return at ? `${at.mtimeMs}:${at.size}` : '';
};
/** A file that was run and all that it imports, and what that does. */
const withImports = (path: string): string[] => {
  const all = new Set(ran.has(path) ? [path] : []);
  for (const x of all) for (const y of ran.get(x)!.imports) if (ran.has(y)) all.add(y);
  return [...all];
};

/** What tells whether a file, or anything it imports, was written since it was last asked: with nothing run yet, itself. */
export const stampOf = (path: string): string =>
  [path, ...withImports(path).filter((x) => x !== path)].map(writtenAt).join();

/** Of a file and all that it imports, what was written since it was run is to be run anew, and what imports that. */
export function readAnew(path: string): void {
  const all = withImports(path);
  const again = new Set(all.filter((x) => ran.get(x)!.written !== writtenAt(x)));
  for (const x of again) for (const y of all) if (ran.get(y)!.imports.has(x)) again.add(y);
  for (const x of again) {
    ran.get(x)!.again++;
    delete require.cache[x];
  }
}

/** What failed as it was run is run anew once it is asked for again: what it lacked may be there then. */
export function forget(path: string): void {
  for (const x of withImports(path)) ran.get(x)!.written = '';
}

/** The address a file goes by now: with a stamp once it was run anew, since Node keeps what an address gave. */
const addressOf = (path: string): string => {
  const { href } = pathToFileURL(path);
  const again = ran.get(path)?.again;
  return again ? `${href}?v=${again}` : href;
};

/** A module that hands on what a file gives now, for one that is asked for at once: a file's own path gives what it gave first. */
const HANDS_ON = 'playblocks-now:';
export const nowOf = (path: string): { ask: string; of(got: unknown): unknown } =>
  ran.get(path)?.again && !require.cache[path]
    ? { ask: `${HANDS_ON}${addressOf(path)}`, of: (got) => (got as { all: unknown }).all }
    : { ask: path, of: (got) => got };

/** What finds and reads the files of the project while one is run. */
export function toolHooks(): RegisterHooksOptions {
  const configs = new Map<string, Aliases[]>();
  /** The JSON a script takes in, which says no kind of it. */
  const byName = new Set<string>();
  /** The file an import of a project's file means, as a run finds it. */
  const found = (by: string, name: string): string | undefined => {
    if (isBuiltin(name)) return undefined;
    if (/^\.\.?(?:\/|$)/.test(name)) return fileAt(resolve(dirname(by), name));
    return (
      byAlias(name, aliasesFor(by, configs), !/\.[mc]?tsx?$/.test(by)) ??
      (isAbsolute(name) ? fileAt(name) : undefined)
    );
  };
  return {
    resolve(name, context, next) {
      if (name.startsWith(HANDS_ON)) return { url: name, format: 'module', shortCircuit: true };
      const by = ownFile(context.parentURL);
      const file = by && found(by, name);
      const asked = !file ? name : context.conditions.includes('import') ? pathToFileURL(file).href : file;
      const hit = next(asked, context);
      const path = ownFile(hit.url);
      if (!path) return hit;
      if (by) ranOf(by).imports.add(path);
      if (by && path.endsWith('.json') && !isModule(by)) byName.add(path);
      return { ...hit, url: addressOf(path) };
    },
    load(url, context, next) {
      if (url.startsWith(HANDS_ON))
        return {
          format: 'module',
          source: `export * as all from ${JSON.stringify(url.slice(HANDS_ON.length))};`,
          shortCircuit: true,
        };
      const path = ownFile(url);
      if (!path) return next(url, context);
      const own = ranOf(path);
      own.written = writtenAt(path);
      own.imports.clear();
      if (byName.has(path))
        return next(url, { ...context, importAttributes: { ...context.importAttributes, type: 'json' } });
      const read = asRun(path);
      return read ? { ...read, shortCircuit: true } : next(url, context);
    },
  };
}
