// Helpers for tests: temporary folders that are removed when the test ends, and temporary consumer
// projects that use the built package.
import {
  readFileSync,
  cpSync,
  renameSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmdirSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { readHost, stopHost } from '../src/agent/client.ts';
import { writeDefinitionFile } from '../src/data/index.ts';
import { unzipEntries } from '../src/records/zip.ts';

export const REPO = resolve(import.meta.dirname, '..');

/** Anything with node:test's `after`, such as the test context `t`. */
interface Cleanup {
  after(fn: () => unknown): void;
}

/** Remove every symlink or junction under `dir` (the links only), without following any of them. */
function unlinkAll(dir: string): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const n of names) {
    const p = join(dir, n);
    let st: ReturnType<typeof lstatSync>;
    try {
      st = lstatSync(p);
    } catch {
      continue;
    }
    if (st.isSymbolicLink()) {
      try {
        unlinkSync(p);
      } catch {
        rmdirSync(p); // a Windows directory symlink; rmdir removes the link, never its target
      }
    } else if (st.isDirectory()) unlinkAll(p);
  }
}

/**
 * Remove a temporary folder. Links inside it (for example the `node_modules` junctions of a fresh
 * project) are removed first, so nothing is ever deleted through them into the repository. Retries
 * briefly for files that a just-stopped process still holds on Windows.
 */
export function removeTemp(dir: string): void {
  if (!existsSync(dir)) return;
  // Windows cannot delete the folder a process is in: a test that changed into it changes back in
  // its own cleanup, which may run after this one.
  const norm = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);
  const cwd = norm(process.cwd());
  if (cwd === norm(dir) || cwd.startsWith(norm(dir) + sep)) process.chdir(tmpdir());
  unlinkAll(dir);
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    // Still open (a database the test closes in a later cleanup, on Windows): try again when the
    // test file's process ends, after every cleanup has run.
    later.add(dir);
    removeAtExit();
  }
}
/** Folders to remove when the process ends. */
const later = new Set<string>();
/** Folders made by tempDir whose cleanup has not run yet (a cleanup before it threw). */
const pending = new Set<string>();
let atExit = false;
function removeAtExit(): void {
  if (atExit) return;
  atExit = true;
  process.on('exit', () => {
    for (const d of pending) {
      const pid = leftHostPid(d);
      if (pid) {
        try {
          process.kill(pid);
          process.stderr.write(`testkit: ended a session host (pid ${pid}) left running in ${d}\n`);
        } catch {}
      }
      later.add(d);
    }
    for (const d of later) {
      try {
        unlinkAll(d);
        rmSync(d, { recursive: true, force: true });
      } catch (e) {
        // Leftover temp folders are not a test result here; scripts/check-temp.ts reports them.
        process.stderr.write(`testkit: could not remove ${d}: ${(e as Error).message}\n`);
      }
    }
  });
}

/** The pid of a session host recorded in this folder by another process, if any. */
function leftHostPid(dir: string): number | undefined {
  const pid = readHost(dir)?.pid;
  return pid && pid !== process.pid ? pid : undefined;
}

/**
 * Stop a session host that a test's CLI calls started in this folder and left running, the way
 * `host stop` does: it stops its sessions and their browsers, then exits, so nothing holds the
 * folder. A host that does not answer is ended. An in-process Workbench (this test's own pid) is
 * the test's to stop. `scripts/check-leaks.ts` catches any host this does not.
 */
async function stopLeftHost(dir: string): Promise<void> {
  const pid = leftHostPid(dir);
  if (!pid) return;
  try {
    const r = await stopHost(readHost(dir)!, { cwd: dir });
    if (!r.already)
      process.stderr.write(`testkit: stopped a session host (pid ${pid}) left running in ${dir}\n`);
  } catch {
    try {
      process.kill(pid);
      process.stderr.write(`testkit: ended a session host (pid ${pid}) left running in ${dir}\n`);
    } catch {
      // already gone
    }
  }
}

/**
 * A new folder `<tmp>/<prefix>XXXXXX`, removed (links first) when the test ends. A test's cleanups
 * run in the order they are registered, so this one moves itself behind every cleanup the test
 * registers after making the folder: the test's own `host stop`, browser close and server close
 * run while the folder is still there, and the folder goes last. A session host still recorded in
 * it then is stopped first. If a cleanup before it throws, the folder is removed when the process
 * ends.
 */
export function tempDir(t: Cleanup, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  pending.add(dir);
  removeAtExit();
  t.after(() =>
    t.after(async () => {
      await stopLeftHost(dir);
      removeTemp(dir);
      pending.delete(dir);
    }),
  );
  return dir;
}

/** A temp folder with the given files, linked dependencies, and a copy of the built `playblocks`. Removed when the test ends. */
export function freshProject(t: Cleanup, files: Record<string, string>): string {
  const dir = tempDir(t, 'pb-e2e-');
  const nm = join(dir, 'node_modules');
  mkdirSync(nm);
  // Link each package (scope folders such as `@playwright` as a whole). Node uses the link type only on
  // Windows, where a junction needs no Developer Mode or admin rights; elsewhere it is a normal symlink.
  for (const name of readdirSync(join(REPO, 'node_modules'))) {
    if (name.startsWith('.')) continue;
    symlinkSync(join(REPO, 'node_modules', name), join(nm, name), 'junction');
  }
  // Copy (not link) the built package so it sits inside node_modules like a real install.
  const pkg = join(nm, 'playblocks');
  mkdirSync(pkg);
  cpSync(join(REPO, 'package.json'), join(pkg, 'package.json'));
  cpSync(join(REPO, 'dist'), join(pkg, 'dist'), { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  // A project with Windows Forms apps for its tests (winapp/<Name>.cs) gets their builds.
  if (Object.keys(files).some((n) => /^winapp\/[^/]+\.cs$/.test(n))) buildTestApps(dir);
  return dir;
}

/** What every test app is compiled as: a Windows Forms app. Part of each build's hash. */
const TEST_APP_COMPILE =
  '-OutputType WindowsApplication -ReferencedAssemblies System.Windows.Forms,System.Drawing';

/**
 * Write a definition into a profile of a project, as `defs.add` would (its own profile unless one is
 * named, made when it is not there), or that it is off there; the file. A part that is code is given
 * as `codeText`.
 */
export function defineIn(
  dir: string,
  kind: string,
  name: string,
  parts: Record<string, unknown> | 'off',
  profile = 'default',
): string {
  const at = join(dir, 'profiles', ...profile.split('/'));
  const block = join(at, 'profile.ts');
  mkdirSync(at, { recursive: true });
  if (!existsSync(block))
    writeFileSync(block, "import { profile } from 'playblocks';\n\nexport default profile({});\n");
  const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-');
  const file = join(at, `${slug(kind)}s`, `${slug(name)}.ts`);
  rmSync(file, { force: true });
  writeDefinitionFile(file, { kind, name, parts });
  return file;
}

/**
 * The one folder per user where test apps are built: `%LOCALAPPDATA%\playblocks\test-apps`, shared
 * by every test project and run. A project's `data/apps/` definition names its program there
 * directly: `program: '{{env:LOCALAPPDATA}}/playblocks/test-apps/TestApp.exe'`.
 */
export function testAppsDir(env: NodeJS.ProcessEnv = process.env): string {
  if (!env.LOCALAPPDATA) throw new Error('test apps are built under %LOCALAPPDATA%, which is not set');
  return join(env.LOCALAPPDATA, 'playblocks', 'test-apps');
}

/**
 * Build a test project's Windows Forms apps (`winapp/<Name>.cs`) into the one shared folder
 * (`testAppsDir`), where tests launch them directly: each app is exactly one file per machine,
 * `<Name>.exe`, and nothing is copied or linked into the project. An app is compiled with
 * PowerShell's Add-Type (no SDK, only the .NET Framework in Windows) only when the program is
 * missing or its source changed (the hash in `<Name>.exe.sha256` beside it); otherwise the program
 * is not touched, so a security product scans each build once. Test apps are never part of the
 * package: this file and `examples/` are not shipped (scripts/check-pack.ts). Only on Windows;
 * elsewhere nothing is built.
 */
export function buildTestApps(dir: string): string[] {
  const src = join(dir, 'winapp');
  if (process.platform !== 'win32' || !existsSync(src)) return [];
  const out = testAppsDir();
  mkdirSync(out, { recursive: true });
  const built: string[] = [];
  for (const file of readdirSync(src)
    .filter((f) => f.endsWith('.cs'))
    .sort()) {
    const name = file.slice(0, -3);
    const hash = createHash('sha256')
      .update(`${TEST_APP_COMPILE}\n`)
      .update(readFileSync(join(src, file), 'utf8'))
      .digest('hex');
    const exe = join(out, `${name}.exe`);
    const stamp = `${exe}.sha256`;
    const same = existsSync(exe) && existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === hash;
    if (!same) {
      // Built under a temporary name and moved into place, so a run never launches a half-written program.
      const part = join(out, `${name}.${process.pid}.part.exe`);
      const quote = (p: string) => `'${p.replace(/'/g, "''")}'`;
      const r = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `Add-Type -Path ${quote(join(src, file))} -OutputAssembly ${quote(part)} ${TEST_APP_COMPILE}`,
        ],
        { encoding: 'utf8', windowsHide: true },
      );
      if (r.status !== 0) {
        rmSync(part, { force: true });
        throw new Error(`the test app ${file} did not compile: ${r.stderr || r.stdout}`);
      }
      try {
        renameSync(part, exe);
      } catch (e) {
        rmSync(part, { force: true });
        throw new Error(
          `${exe} could not be replaced (is ${name} still running? close it): ${(e as Error).message}`,
        );
      }
      writeFileSync(stamp, `${hash}\n`);
    }
    built.push(exe);
  }
  return built;
}

/**
 * Every file a run left in a project, by its path, with its text: what is packed is opened (a `.gz`,
 * each entry of a zip, the data inside Playwright's HTML report). A picture has only its name, and the
 * specs themselves are left out.
 */
export function filesLeft(dir: string, root = dir): [string, string][] {
  const packed = (name: string, zip: Buffer) =>
    [...unzipEntries(zip, () => true)].map(([entry, data]): [string, string] => [
      `${name}!${entry}`,
      (entry.endsWith('.gz') ? gunzipSync(data) : data).toString('utf8'),
    ]);
  return readdirSync(dir, { withFileTypes: true }).flatMap((e): [string, string][] => {
    const p = join(dir, e.name);
    const name = relative(root, p).replaceAll('\\', '/');
    if (e.name === 'node_modules' || e.name.endsWith('.spec.ts')) return [];
    if (e.isDirectory()) return filesLeft(p, root);
    if (/\.(png|jpe?g|webm)$/.test(e.name)) return [[name, '']];
    const bytes = readFileSync(p);
    if (e.name.endsWith('.zip')) return [[name, ''], ...packed(name, bytes)];
    const text = (e.name.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString('utf8');
    const data = /data:application\/zip;base64,([\w+/=]+)/.exec(text)?.[1];
    return [[name, text], ...(data ? packed(name, Buffer.from(data, 'base64')) : [])];
  });
}

/** Where a text stands in the files a run left, each with what is round it: none, where a secret is masked. */
export const standsIn = (files: [string, string][], sought: RegExp): string[] => [
  ...new Set(
    files.flatMap(([p, text]) =>
      [...`${p}\n${text}`.matchAll(sought)].map(
        (m) => `${p}: ${`${p}\n${text}`.slice(Math.max(0, m.index - 60), m.index + 40)}`,
      ),
    ),
  ),
];

/** Every picture (PNG) a run left in a folder, by its path as `filesLeft` gives it: those in a report's zip too. */
export function picturesLeft(dir: string, root = dir): [string, Buffer][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e): [string, Buffer][] => {
    if (e.name === 'node_modules') return [];
    const p = join(dir, e.name);
    const name = relative(root, p).replaceAll('\\', '/');
    if (e.isDirectory()) return picturesLeft(p, root);
    if (e.name.endsWith('.png')) return [[name, readFileSync(p)]];
    if (!e.name.endsWith('.zip')) return [];
    return [...unzipEntries(readFileSync(p), (n) => n.endsWith('.png'))].map(([n, b]) => [`${name}!${n}`, b]);
  });
}

/** A folder's text files by relative path (with /), leaving out dependencies, results and dot files. */
export function readTree(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      if (n === 'node_modules' || n.startsWith('.') || n === 'playblocks-results' || n === 'test-results')
        continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(dir, p).replaceAll('\\', '/')] = readFileSync(p, 'utf8');
    }
  };
  walk(dir);
  return out;
}

/**
 * Where a long test's time goes, in the log: the phase's time; from Playwright's JSON report, how long it
 * took to start (the process and its config, then the web server and workers until the first test began),
 * and the slowest tests. A phase over its budget says so, so growth shows before the file's time limit is
 * reached.
 */
export function logTimings(label: string, t0: number, report?: string, budgetS?: number): void {
  const s1 = (ms: number) => `${Math.round(ms / 100) / 10}s`;
  const total = Date.now() - t0;
  const lines = [`timing: ${label} ${s1(total)}`];
  try {
    const rows: { t: string; ms: number; start: number }[] = [];
    type Suite = {
      specs?: {
        file: string;
        title: string;
        tests?: { results?: { duration?: number; startTime?: string }[] }[];
      }[];
      suites?: Suite[];
    };
    const walk = (s: Suite) => {
      for (const sp of s.specs ?? [])
        for (const t of sp.tests ?? [])
          for (const r of t.results ?? [])
            rows.push({
              t: `${sp.file} ${sp.title}`,
              ms: r.duration ?? 0,
              start: r.startTime ? Date.parse(r.startTime) : Number.NaN,
            });
      for (const c of s.suites ?? []) walk(c);
    };
    if (report) {
      const json = JSON.parse(readFileSync(report, 'utf8')) as Suite & {
        stats?: { startTime?: string; duration?: number };
      };
      for (const s of json.suites ?? []) walk(s);
      const begun = json.stats?.startTime ? Date.parse(json.stats.startTime) : Number.NaN;
      const first = Math.min(...rows.map((r) => r.start).filter((x) => !Number.isNaN(x)));
      if (!Number.isNaN(begun) && Number.isFinite(first))
        lines.push(
          `  start: ${s1(begun - t0)} until Playwright began, ${s1(first - begun)} more until the first test (web server, workers)`,
        );
    }
    for (const r of rows.sort((a, b) => b.ms - a.ms).slice(0, 10)) lines.push(`  ${s1(r.ms)} ${r.t}`);
  } catch {}
  if (budgetS !== undefined && total > budgetS * 1000)
    lines.push(`  WARNING: over its ${budgetS}s budget; the file's time limit is a backstop only`);
  console.log(lines.join('\n'));
}

/**
 * Where each run's own bookkeeping went: for each launch under a project folder,
 * the runner's Git and library time, and for each nested run (a test called by path), its start,
 * first-test, setup, test and after-test time.
 */
export function logBookkeeping(label: string, dir: string): void {
  const lines = [`timing: ${label} bookkeeping`];
  const s1 = (ms: number) => `${Math.round(ms / 100) / 10}s`;
  const fmt = (o: Record<string, unknown>) =>
    Object.entries(o)
      .filter(([, v]) => typeof v === 'number')
      .map(([k, v]) => `${k.replace(/Ms$/, '')} ${s1(v as number)}`)
      .join(', ');
  const walk = (d: string, depth: number) => {
    if (depth > 6) return;
    let names: string[] = [];
    try {
      names = readdirSync(d);
    } catch {
      return;
    }
    for (const n of names) {
      if (n === 'node_modules' || n === '.git') continue;
      const p = join(d, n);
      if (n === 'launch.json' || (n === 'timing.json' && d.includes('nested'))) {
        try {
          const j = JSON.parse(readFileSync(p, 'utf8'));
          const t = n === 'launch.json' ? j.timing : j;
          if (t) lines.push(`  ${relative(dir, d).split(sep).join('/')} ${n}: ${fmt(t)}`);
        } catch {}
      } else
        try {
          if (statSync(p).isDirectory()) walk(p, depth + 1);
        } catch {}
    }
  };
  walk(dir, 0);
  console.log(lines.join('\n'));
}

/**
 * A port nothing listens on now, from the system (a random port in a fixed range is sometimes taken, and
 * the demo's web server then cannot start). Asked for on 127.0.0.1, where the demo's server listens.
 */
export function freePort(): Promise<number> {
  return new Promise((res, rej) => {
    const s = createServer();
    s.once('error', rej);
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => res(port));
    });
  });
}

/**
 * A failed nested test, readable from a CI log: its errors, the step that failed or was
 * running last with every phrase's time, the last events, and where the trace is.
 */
export function failureReport(
  r: {
    test: { title: string; file: string; line: number };
    status: string;
    ms: number;
    errors: unknown[];
    steps: { path: string; ms: number; ok: boolean; err?: string; start: number }[];
    events: { type: string; at?: number; step?: string; [k: string]: unknown }[];
    trace?: string;
  },
  dir: string,
): string {
  const steps = [...(r.steps ?? [])].sort((a, b) => a.start - b.start);
  // A timeout lands in a step that never failed on its own: mark the longest one.
  const timedOut = /timed ?out/i.test(r.status) || JSON.stringify(r.errors).includes('Test timeout');
  const longest = timedOut
    ? steps.reduce<(typeof steps)[number] | undefined>((m, x) => (!m || x.ms > m.ms ? x : m), undefined)
    : undefined;
  const lines = [
    `FAILED ${r.test.file}:${r.test.line} "${r.test.title}" (${r.status}, ${r.ms} ms)`,
    `  errors: ${JSON.stringify(r.errors).slice(0, 1500)}`,
    '  steps (ms, path):',
    ...steps
      .slice(-15)
      .map(
        (s) =>
          `    ${s.ok ? ' ' : 'x'} ${String(s.ms).padStart(6)}  ${s.path}${s.err ? `  <- ${s.err.split('\n')[0]}` : ''}${s === longest ? '  <- the longest step: the test timed out here or after it' : ''}`,
      ),
    '  last events:',
    ...(r.events ?? [])
      .slice(-10)
      .map(
        (e) =>
          `    ${e.type} ${e.step ?? ''} ${JSON.stringify({ ...e, type: undefined, step: undefined, at: undefined }).slice(0, 160)}`,
      ),
    `  record: ${dir}${r.trace ? `\n  trace: ${join(dir, r.trace)}` : ''}`,
  ];
  return lines.join('\n');
}

/** Every desktop app opened in a results folder: "app opened: Notepad, a new window of notepad, 165 ms". */
export function appOpenTimes(results: string): string[] {
  const out: string[] = [];
  if (!existsSync(results)) return out;
  for (const l of readdirSync(results).filter((x) => !x.startsWith('.')))
    for (const d of readdirSync(join(results, l))) {
      try {
        const r = JSON.parse(readFileSync(join(results, l, d, 'record.json'), 'utf8')) as {
          test: { title: string };
          events: { type: string; app?: string; found?: string; ms?: number }[];
        };
        for (const e of r.events ?? [])
          if (e.type === 'appOpened')
            out.push(
              `app opened: ${e.app} (${e.found ?? 'found'}) in ${e.ms ?? '?'} ms${(e.ms ?? 0) > 5000 ? ' (slow)' : ''}, in "${r.test.title}"`,
            );
      } catch {}
    }
  return out;
}
