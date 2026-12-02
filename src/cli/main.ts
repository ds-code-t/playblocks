import {
  type Envelope,
  invoke,
  PbError,
  type Registry,
  SURFACES,
  type Surface,
  toErrorInfo,
} from '../registry/index.ts';
import { matchOp, parseArgs, toInput } from './args.ts';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadRegistry } from './catalog.ts';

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
  const pre = parseArgs(argv);
  const pretty = pre.flags.get('pretty') === true;
  const print = (env: Envelope) => io.out(pretty ? JSON.stringify(env, null, 2) : JSON.stringify(env));
  let env: Envelope;
  let opName: string | undefined;
  try {
    const words = pre.words.length ? pre.words : ['ops'];
    const man = registry || io.env.PLAYBLOCKS_IN_HOST ? null : readManifest();
    const fast = man ? matchOp(words, (n) => man.get(n)?.host === 'session') : null;
    const reg = fast ? undefined : (registry ?? (await loadRegistry(pre.words)));
    const m = fast ?? matchOp(words, (n) => reg!.has(n));
    if (!m) reg!.get(words.join('.')); // throws E_UNKNOWN_OP with candidates
    const op: ManifestOp = fast ? man!.get(fast.name)! : reg!.get(m!.name);
    opName = m!.name;
    const { flags } = parseArgs(argv, op.params);
    const surfaceName = (flags.get('surface') as string | undefined) ?? io.env.PLAYBLOCKS_SURFACE;
    const s = pickSurface(surfaceName);
    const num = (k: string) => (flags.has(k) ? Number(flags.get(k)) : undefined);
    const str = (k: string) => (typeof flags.get(k) === 'string' ? (flags.get(k) as string) : undefined);
    const mode = str('mode');
    if (mode && mode !== 'human' && mode !== 'full')
      throw new PbError('E_INPUT', 'mode must be human or full');
    const input = toInput(op.params ?? {}, m!.rest, flags);
    const readOpts = {
      mode: mode as 'human' | 'full' | undefined,
      verbose: flags.get('verbose') === true,
      fields: str('fields')?.split(','),
      where: str('where'),
      limit: num('limit'),
      next: str('next'),
      budget: num('budget'),
    };
    if (op.host === 'session' && !io.env.PLAYBLOCKS_IN_HOST) {
      // Sessions live in the local session host; forward the call there.
      const bin = join(dirname(import.meta.filename), `bin${import.meta.filename.slice(-3)}`);
      const { ensureHost, forward } = await import('../agent/client.ts');
      const host = await ensureHost(io.cwd, bin);
      env = await forward(host, { op: m!.name, input, opts: { ...readOpts, surface: s.name } });
    } else {
      env = await invoke(reg!, m!.name, input, {
        ...readOpts,
        surface: s,
        cwd: io.cwd,
        services: { registry: reg!, surface: s, io, loadRegistry: () => loadRegistry() },
      });
    }
  } catch (e) {
    // The op's own name, not its arguments ("ask", not "ask.x").
    env = { ok: false, op: opName ?? (pre.words.join('.') || 'ops'), ms: 0, err: toErrorInfo(e) };
  }
  print(env);
  return env;
}
