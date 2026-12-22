// Package check: what consumers install holds no test-only file and imports no test-only code.
// Test apps (winapp/*.cs and the programs built from them), tests, fixtures, examples/ and
// scripts/ stay in this repository. Rules:
//  1. `npm pack --dry-run` lists no .exe (but the Windows helper, dist/win-helper/playblocks-win.exe), .cs, *.test.*, *.e2e.*, fixtures/, examples/ or
//     scripts/ file.
//  2. No file the build compiles (tsconfig.build.json), and no file in dist/ when it is built,
//     imports scripts/ (the test kit), a test, an e2e test or examples/.
//  3. No library a page needs (`site/vendor/`) is there twice, wherever and whatever its version: the
//     pages that need one load the same file.
//  4. No unit test (`*.test.ts`) stands a project up with the built package (`freshProject`): a
//     test that needs it is an e2e test (`*.e2e.ts`), so `npm run check` passes with nothing built.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(import.meta.dirname, '..');

/** A packed file that is test-only, or undefined. */
export function testOnlyFile(path: string): string | undefined {
  const p = path.split(sep).join('/');
  // The one program that ships: the Windows helper, built from src/win-helper/PlayBlocksWin.cs.
  if (p === 'dist/win-helper/playblocks-win.exe') return undefined;
  if (/\.(exe|cs)$/i.test(p)) return 'a test app or its source';
  if (/\.(test|e2e)\.[cm]?[jt]s$/.test(p) || /\.(test|e2e)\.d\.[cm]?ts$/.test(p)) return 'a test';
  if (/(^|\/)fixtures\//.test(p)) return 'a test fixture';
  if (/^examples\//.test(p)) return 'the demo project';
  if (/^scripts\//.test(p)) return "the repository's own scripts";
  return undefined;
}

const IMPORT_RE =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g;

/** The test-only modules a shipped file imports, by specifier. */
export function testOnlyImports(file: string, text: string, repo = REPO): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(IMPORT_RE)) {
    const spec = m[1] ?? m[2] ?? m[3] ?? m[4];
    if (!spec?.startsWith('.')) continue;
    const target = relative(repo, resolve(dirname(file), spec))
      .split(sep)
      .join('/');
    if (/^(scripts|examples)\//.test(target) || /\.(test|e2e)(\.[cm]?[jt]s)?$/.test(target)) out.push(spec);
  }
  return out;
}

/** The libraries PlayBlocks' pages load, each by words its own code holds in every version and no other does. */
const LIBRARIES = {
  Lit: 'litHtmlVersions',
  Blockly: 'blocklyInsertionMarker',
  CodeMirror: 'cm-widgetBuffer',
  'Floating UI': 'initialPlacement',
};

/** The files among these that hold a library another one holds already, or the same bytes as a vendored one. */
export function vendoredTwice(files: string[], read = (f: string): Buffer => readFileSync(f)): string[] {
  const first = new Map<string, string>();
  const out: string[] = [];
  const vendored = (f: string): boolean => /\/vendor\//.test(f.split(sep).join('/'));
  const scripts = files.filter((f) => /\.[cm]?js$/.test(f) || vendored(f));
  for (const f of scripts.sort((a, b) => Number(vendored(b)) - Number(vendored(a)))) {
    const bytes = read(f);
    const holds = Object.entries(LIBRARIES).find(([, words]) => bytes.includes(words))?.[0];
    const key = holds ?? createHash('sha256').update(bytes).digest('hex');
    const had = first.get(key);
    if (had) out.push(`${f} is a second copy of ${had}: load the one`);
    else if (holds || vendored(f)) first.set(key, f);
  }
  return out;
}

/** Every file under a folder. */
const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)],
  );

function npm(args: string[]): string {
  // npm is a .cmd on Windows, which runs only through a shell; the arguments are fixed words.
  const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
    cwd: REPO,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(`npm ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
  return r.stdout;
}

/** Every file the build compiles from src/, as tsc lists them for tsconfig.build.json. */
function builtSources(): string[] {
  const tsc = join(REPO, 'node_modules', 'typescript', 'bin', 'tsc');
  const r = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.build.json', '--listFilesOnly'], {
    cwd: REPO,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(`tsc --listFilesOnly failed: ${r.stderr || r.stdout}`);
  const src = join(REPO, 'src') + sep;
  return r.stdout
    .split(/\r?\n/)
    .map((l) => resolve(REPO, l.trim()))
    .filter((f) => f.startsWith(src));
}

function jsFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) jsFiles(p, out);
    else if (/\.[cm]?js$/.test(name)) out.push(p);
  }
  return out;
}

/** The unit tests under a folder that stand a project up with the built package. */
export function unitTestsNeedingTheBuild(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'vendor' || name === 'fixtures') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) unitTestsNeedingTheBuild(p, out);
    else if (/\.test\.ts$/.test(name) && /\bfreshProject\s*\(/.test(readFileSync(p, 'utf8'))) out.push(p);
  }
  return out;
}

function checkPack(): string[] {
  const problems: string[] = [];
  for (const top of ['src', 'scripts'])
    for (const file of unitTestsNeedingTheBuild(join(REPO, top)))
      problems.push(
        `${relative(REPO, file)} is a unit test that needs the built package (freshProject): make it an e2e test`,
      );
  const packed = (
    JSON.parse(npm(['pack', '--dry-run', '--json', '--ignore-scripts'])) as { files: { path: string }[] }[]
  )[0].files;
  for (const { path } of packed) {
    const why = testOnlyFile(path);
    if (why) problems.push(`the package holds ${path} (${why})`);
  }
  problems.push(...vendoredTwice(filesUnder(join(REPO, 'src')).map((f) => relative(REPO, f))));
  const sources = builtSources();
  // Nothing listed would make the import rule pass without looking.
  if (!sources.length) problems.push('tsc lists no file under src/ for tsconfig.build.json');
  const dist = join(REPO, 'dist');
  for (const file of [...sources, ...(existsSync(dist) ? jsFiles(dist) : [])])
    for (const spec of testOnlyImports(file, readFileSync(file, 'utf8')))
      problems.push(`${relative(REPO, file)} imports test-only code: ${spec}`);
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = checkPack();
  if (problems.length) {
    console.error(`package check failed (${problems.length}):\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  console.log('package check ok: no test apps, tests, fixtures, examples or scripts are shipped or imported');
}
