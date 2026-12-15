import {
  asLines,
  type Envelope,
  invoke,
  PbError,
  type Registry,
  SURFACES,
  type Surface,
  noteTrialCall,
  toErrorInfo,
} from '../registry/index.ts';

export { asLines };
import { matchOp, parseArgs, toInput } from './args.ts';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadRegistry } from './catalog.ts';
import type { HostInfo } from '../agent/client.ts';

/** One op as the build records it in dist/cli/ops-manifest.json: enough to parse and forward a call. */
export interface ManifestOp {
  name: string;
  host?: string;
  params?: Record<string, import('../registry/index.ts').ParamSpec>;
}

let manifest: Map<string, ManifestOp> | null | undefined;
/**
 * The op manifest written at build time (scripts/copy-assets.ts). With it, a call that the session
 * host runs is parsed and forwarded without loading the op modules (and Playwright), which took
 * most of each CLI call's time. Missing (running from source) means: load the modules as before.
 */
function readManifest(): Map<string, ManifestOp> | null {
  if (manifest !== undefined) return manifest;
  try {
    const list = JSON.parse(
      readFileSync(join(dirname(import.meta.filename), 'ops-manifest.json'), 'utf8'),
    ) as ManifestOp[];
    manifest = new Map(list.map((o) => [o.name, o]));
  } catch {
    manifest = null;
  }
  return manifest;
}

export interface Io {
  out(line: string): void;
  /** Progress notes (--progress). Defaults to stderr. */
  err?(line: string): void;
  cwd: string;
  env: Record<string, string | undefined>;
}

const defaultIo: Io = { out: (l) => process.stdout.write(l + '\n'), cwd: process.cwd(), env: process.env };

function pickSurface(name: string | undefined): Surface {
  const all = Object.values(SURFACES) as Surface[];
  if (!name) return SURFACES.agent;
  const s = all.find((x) => x.name === name);
  if (!s) throw new PbError('E_INPUT', `unknown surface "${name}"`, { candidates: all.map((x) => x.name) });
  return s;
}

/** Run one CLI invocation. Returns the envelope; prints it unless the op printed its own output. */
export async function main(argv: string[], io: Io = defaultIo, registry?: Registry): Promise<Envelope> {
  const t0 = Date.now();
  // `--help`, `-h` and `help <op>` are `ops <op>`: the operation's parameters.
  const asked = argv.filter((a) => a !== '--help' && a !== '-h');
  if (asked.length !== argv.length || asked[0] === 'help')
    argv = [
      'ops',
      ...(asked[0] === 'help' ? asked.slice(1) : asked).filter((a) => !a.startsWith('-')).slice(0, 3),
    ];
  const pre = parseArgs(argv);
  const pretty = pre.flags.get('pretty') === true;
  // --lines: the envelope as key=value lines (Phase 51), smaller than JSON for an agent to read.
  const lines = pre.flags.get('lines') === true;
  const print = (env: Envelope) =>
    io.out(lines ? asLines(env) : pretty ? JSON.stringify(env, null, 2) : JSON.stringify(env));
  let env: Envelope;
  let opName: string | undefined;
  try {
    const words = pre.words.length ? pre.words : ['ops'];
    let man = registry || io.env.PLAYBLOCKS_IN_HOST ? null : readManifest();
    // The host already running in this folder, once a call has seen it answer.
    let running: HostInfo | undefined;
    // From source there is no manifest file. A running host serves the same list, so the call
    // parses and forwards without loading the operation modules (principle 23).
    if (!man && !registry && !io.env.PLAYBLOCKS_IN_HOST) {
      const { readHost, hostOps } = await import('../agent/client.ts');
      const recorded = readHost(io.cwd);
      const served = recorded ? await hostOps(recorded) : null;
      if (served) running = recorded;
      if (served)
        man = new Map(
          served.map((o) => [
            o.name,
            { name: o.name, host: o.host, params: o.params as ManifestOp['params'] },
          ]),
        );
    }
    // The longest op name that matches wins ("dashboard query" is dashboard.query, not "dashboard"
    // with an argument: field trial 2026-12-04); only a session op takes the fast path.
    const longest = man ? matchOp(words, (n) => man.has(n)) : null;
    // `ops` is answered by a host already running here (from source or the built package): it
    // has every module loaded, so the index costs a forward, not a registry load. No host is
    // started for it.
    if (longest?.name === 'ops' && !running && man && !registry && !io.env.PLAYBLOCKS_IN_HOST) {
      const { readHost, probeHost } = await import('../agent/client.ts');
      const recorded = readHost(io.cwd);
      if (recorded && (await probeHost(recorded)) === 'ours') running = recorded;
    }
    const forwardable = (name: string) => man!.get(name)?.host === 'session' || (name === 'ops' && !!running);
    const fast = longest && forwardable(longest.name) ? longest : null;
    const reg = fast ? undefined : (registry ?? (await loadRegistry(pre.words)));
    const m = fast ?? matchOp(words, (n) => reg!.has(n));
    if (!m) reg!.get(words.join('.')); // throws E_UNKNOWN_OP with candidates
    const op: ManifestOp = fast ? man!.get(fast.name)! : reg!.get(m!.name);
    opName = m!.name;
    const { flags } = parseArgs(argv, op.params);
    const surfaceName = (flags.get('surface') as string | undefined) ?? io.env.PLAYBLOCKS_SURFACE;
    // Acting as the person (an agent playing the person in a trial) means the human-mode tools.
    const s = flags.get('as') === 'person' && !surfaceName ? SURFACES.agentHuman : pickSurface(surfaceName);
    const num = (k: string) => (flags.has(k) ? Number(flags.get(k)) : undefined);
    const str = (k: string) => (typeof flags.get(k) === 'string' ? (flags.get(k) as string) : undefined);
    // --mode is the human/full view, unless this operation has its own mode (audit's
    // navigation, snapshot or timespan; a device name). That flag belongs to the operation.
    const opOwnsMode = !!op.params?.mode;
    const mode = opOwnsMode ? undefined : str('mode');
    if (mode && mode !== 'human' && mode !== 'full')
      throw new PbError('E_INPUT', 'mode must be human or full');
    const input = toInput(op.params ?? {}, m!.rest, flags);
    const as = str('as');
    if (as && as !== 'person' && as !== 'agent') throw new PbError('E_INPUT', '--as must be person or agent');
    const readOpts = {
      ...(as ? { actor: as as 'person' | 'agent' } : {}),
      mode: mode as 'human' | 'full' | undefined,
      verbose: flags.get('verbose') === true,
      fields: str('fields')?.split(','),
      where: str('where'),
      limit: num('limit'),
      next: str('next'),
      budget: num('budget'),
    };
    const wantProgress = flags.get('progress') === true || flags.get('progress') === 'true';
    const onProgress = wantProgress
      ? (p: { progress: number; total?: number; message?: string }) => {
          const line = `progress ${p.progress}${p.total !== undefined ? `/${p.total}` : ''}${p.message ? ` ${p.message}` : ''}`;
          if (io.err) io.err(line);
          else process.stderr.write(`${line}\n`);
        }
      : undefined;
    if ((op.host === 'session' || (fast && opName === 'ops')) && !io.env.PLAYBLOCKS_IN_HOST) {
      // Sessions live in the local session host; forward the call there (`ops` only to the one
      // already running).
      const bin = join(dirname(import.meta.filename), `bin${import.meta.filename.slice(-3)}`);
      const { ensureHost, forward } = await import('../agent/client.ts');
      const host = op.host === 'session' ? await ensureHost(io.cwd, bin) : running!;
      env = await forward(
        host,
        { op: m!.name, input, opts: { ...readOpts, surface: s.name } },
        { onProgress },
      );
    } else {
      env = await invoke(reg!, m!.name, input, {
        ...readOpts,
        surface: s,
        cwd: io.cwd,
        services: { registry: reg!, surface: s, io, loadRegistry: () => loadRegistry() },
        progress: onProgress,
      });
    }
  } catch (e) {
    // The op's own name, not its arguments ("ask", not "ask.x").
    env = { ok: false, op: opName ?? (pre.words.join('.') || 'ops'), ms: 0, err: toErrorInfo(e) };
  }
  print(env);
  // An agent field trial in this project logs every call (Phase 63).
  noteTrialCall(io.cwd, {
    at: t0,
    op: env.op,
    surface: (pre.flags.get('surface') as string | undefined) ?? io.env.PLAYBLOCKS_SURFACE ?? 'cli',
    actor: pre.flags.get('as') === 'person' ? 'person' : 'agent',
    ms: Math.max(env.ms, Date.now() - t0),
    bytes: (lines ? asLines(env) : JSON.stringify(env)).length,
    ok: env.ok,
    ...(env.err ? { err: { code: env.err.code, msg: env.err.msg } } : {}),
    call: argv.join(' '),
  });
  return env;
}
