// Whole-run mode on the machine (design part 7): an initiator asks the machine server to run a
// branch or commit of a repository here, and the tests run on this machine as the test user. The
// server keeps one checkout per repository and ref: cloned the first time, only updated after
// (a shallow fetch of that ref), its packages installed again only when the lockfile changed, and
// deleted once unused for a number of days so they do not pile up. The initiator holds the run map
// and gets each test's records as it ends (records/streamback.ts), as for any whole run.
// Off unless the machine's own configuration turns it on (machine.serve --whole-run); only the
// organisation's own repositories; cloned with the caller's GitHub token, which is never written
// to disk, logged or put on a command line.
import { type ChildProcess, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { PbError } from '../registry/index.ts';
import { npmCliFor } from './install.ts';

export interface WholeRunOptions {
  /** The server's state folder: checkouts/ and runs/ live in it. */
  stateDir: string;
  /** The server's own port, for the tests' loopback calls. */
  port: number;
  /** Where repositories are cloned from: "https://github.com/" (or the GitHub Enterprise address). */
  gitBase: string;
  /** Only this owner's repositories (the organisation the server checks tokens against). */
  owner?: string;
  /** A checkout unused this many days is deleted (default 7). */
  keepDays?: number;
}

export type RunStateName = 'preparing' | 'running' | 'passed' | 'failed' | 'error';

export interface RunState {
  run: string;
  repo: string;
  ref: string;
  by: string;
  state: RunStateName;
  /** What it is doing now (clone, update, install, test). */
  step: string;
  started: number;
  ended?: number;
  /** The test command's exit code. */
  code?: number;
  error?: string;
  /** The last lines of its log (git, npm and the test command). */
  tail?: string[];
}

/** How a command runs; tests give their own. Resolves with the exit code. */
export type Exec = (
  cmd: string,
  args: string[],
  o: { cwd: string; env: NodeJS.ProcessEnv; log: string },
) => Promise<number>;

const realExec: Exec = (cmd, args, o) =>
  new Promise((done, fail) => {
    let p: ChildProcess;
    try {
      p = spawn(cmd, args, { cwd: o.cwd, env: o.env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      return fail(e);
    }
    const write = (d: Buffer) => appendFileSync(o.log, d);
    p.stdout?.on('data', write);
    p.stderr?.on('data', write);
    p.on('error', fail);
    p.on('close', (code) => done(code ?? 1));
  });

const safe = (s: string) => s.replace(/[^\w.-]+/g, '_');

/** The machine side of whole-run mode. */
export function wholeRunner(o: WholeRunOptions, deps: { exec?: Exec; node?: string; npmCli?: string } = {}) {
  const exec = deps.exec ?? realExec;
  const node = deps.node ?? process.execPath;
  const runs = new Map<string, RunState>();
  const busy = new Set<string>();
  const root = join(o.stateDir, 'checkouts');
  const logs = join(o.stateDir, 'runs');
  const keepMs = (o.keepDays ?? 7) * 86_400_000;

  /** Delete checkouts unused for longer than the keep time (never one in use). */
  const prune = (now = Date.now()): string[] => {
    const gone: string[] = [];
    if (!existsSync(root)) return gone;
    for (const repo of readdirSync(root)) {
      for (const ref of readdirSync(join(root, repo))) {
        const dir = join(root, repo, ref);
        if (busy.has(dir)) continue;
        const used = join(dir, '.playblocks-used');
        const at = existsSync(used) ? statSync(used).mtimeMs : statSync(dir).mtimeMs;
        if (now - at > keepMs) {
          rmSync(dir, { recursive: true, force: true });
          gone.push(`${repo}/${ref}`);
        }
      }
    }
    return gone;
  };

  const job = async (st: RunState, dir: string, token: string | undefined, grep: string | undefined) => {
    const log = join(logs, `${safe(st.run)}.log`);
    const env: NodeJS.ProcessEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
    // The token reaches git through its environment only (never the command line or a file).
    if (token) {
      const n = Number(env.GIT_CONFIG_COUNT ?? 0) || 0;
      Object.assign(env, {
        GIT_CONFIG_COUNT: String(n + 1),
        [`GIT_CONFIG_KEY_${n}`]: 'http.extraHeader',
        [`GIT_CONFIG_VALUE_${n}`]: `Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`,
      });
    }
    const must = async (step: string, cmd: string, args: string[], cwd: string, e = env) => {
      st.step = step;
      appendFileSync(log, `\n> ${step}: ${cmd === node ? 'node' : cmd} ${args.join(' ')}\n`);
      let code: number;
      try {
        code = await exec(cmd, args, { cwd, env: e, log });
      } catch (err) {
        const ne = err as NodeJS.ErrnoException;
        throw new Error(ne.code === 'ENOENT' ? `${cmd} is not installed on this machine` : ne.message);
      }
      if (code !== 0) throw new Error(`${step} failed (exit code ${code}); the log is ${log}`);
    };
    try {
      mkdirSync(dir, { recursive: true });
      const fresh = !existsSync(join(dir, '.git'));
      if (fresh) {
        await must('clone', 'git', ['init', '-q'], dir);
        await must(
          'clone',
          'git',
          ['remote', 'add', 'origin', `${o.gitBase.replace(/\/?$/, '/')}${st.repo}.git`],
          dir,
        );
      }
      await must(fresh ? 'clone' : 'update', 'git', ['fetch', '-q', '--depth', '1', 'origin', st.ref], dir);
      await must('update', 'git', ['checkout', '-q', '--force', 'FETCH_HEAD'], dir);
      await must('update', 'git', ['clean', '-q', '-fdx', '-e', 'node_modules'], dir);
      writeFileSync(join(dir, '.playblocks-used'), new Date().toISOString());
      // Packages again only when the lockfile changed since the last install here.
      const lock = join(dir, 'package-lock.json');
      const hash = existsSync(lock) ? createHash('sha256').update(readFileSync(lock)).digest('hex') : 'none';
      const mark = join(dir, 'node_modules', '.playblocks-lock');
      if (!existsSync(mark) || readFileSync(mark, 'utf8') !== hash) {
        const npm = deps.npmCli ?? npmCliFor(node);
        if (!npm) throw new Error('npm was not found beside Node.js on this machine');
        await must(
          'install',
          node,
          [npm, existsSync(lock) ? 'ci' : 'install', '--no-audit', '--no-fund'],
          dir,
        );
        mkdirSync(join(dir, 'node_modules'), { recursive: true });
        writeFileSync(mark, hash);
      }
      const bin = join(dir, 'node_modules', 'playblocks', 'dist', 'cli', 'bin.js');
      if (!existsSync(bin)) throw new Error(`${st.repo} at ${st.ref} does not depend on playblocks`);
      st.state = 'running';
      st.step = 'test';
      appendFileSync(log, `\n> test\n`);
      const testEnv: NodeJS.ProcessEnv = {
        ...process.env,
        PLAYBLOCKS_MACHINE_LOCAL: '1',
        PLAYBLOCKS_MACHINE_PORT: String(o.port),
        PLAYBLOCKS_MACHINE_DIR: o.stateDir,
        PLAYBLOCKS_RUN_ID: st.run,
        PLAYBLOCKS_TRIGGER: 'whole-run',
      };
      const code = await exec(node, [bin, 'test', ...(grep ? ['--grep', grep] : [])], {
        cwd: dir,
        env: testEnv,
        log,
      });
      st.code = code;
      st.state = code === 0 ? 'passed' : 'failed';
    } catch (e) {
      st.state = 'error';
      st.error = (e as Error).message;
    } finally {
      st.ended = Date.now();
      busy.delete(dir);
      try {
        st.tail = readFileSync(log, 'utf8').trimEnd().split('\n').slice(-20);
      } catch {}
    }
  };

  return {
    /** Start a whole run; resolves once it is under way (the run goes on in the background). */
    start(
      by: string,
      token: string | undefined,
      a: { repo?: unknown; ref?: unknown; grep?: unknown; run?: unknown },
    ): RunState {
      const repo = String(a.repo ?? '');
      const ref = String(a.ref ?? 'main');
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new PbError('E_INPUT', `"${repo}" is not owner/repo`);
      if (!/^[\w][\w./-]*$/.test(ref) || ref.includes('..'))
        throw new PbError('E_INPUT', `"${ref}" is not a branch or commit`);
      const owner = repo.split('/')[0];
      if (o.owner && owner.toLowerCase() !== o.owner.toLowerCase())
        throw new PbError('E_DENIED', `this machine runs only ${o.owner}'s repositories, not ${owner}'s`);
      const dir = join(root, safe(repo), safe(ref));
      if (busy.has(dir))
        throw new PbError('E_STATE', `${repo} at ${ref} is already running on this machine`, {
          possibleCause:
            'another whole run of the same branch may not have ended yet; wait for it (machines.run reports when)',
        });
      mkdirSync(logs, { recursive: true });
      prune();
      const run = String(a.run ?? '') || `whole-${randomUUID().slice(0, 8)}`;
      const st: RunState = { run, repo, ref, by, state: 'preparing', step: 'start', started: Date.now() };
      runs.set(run, st);
      busy.add(dir);
      void job(st, dir, token, a.grep ? String(a.grep) : undefined);
      return { ...st };
    },
    status(run: string): RunState {
      const st = runs.get(run);
      if (!st) throw new PbError('E_NOT_FOUND', `no whole run "${run}" on this machine`);
      return { ...st };
    },
    prune,
  };
}
