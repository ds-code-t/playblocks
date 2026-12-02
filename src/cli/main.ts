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
import { dirname, join } from 'node:path';
import { loadRegistry } from './catalog.ts';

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
  try {
    const reg = registry ?? (await loadRegistry(pre.words));
    const words = pre.words.length ? pre.words : ['ops'];
    const m = matchOp(words, (n) => reg.has(n));
    if (!m) reg.get(words.join('.')); // throws E_UNKNOWN_OP with candidates
    const op = reg.get(m!.name);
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
      const { ensureHost, forward } = await import('../agent/index.ts');
      const host = await ensureHost(io.cwd, bin);
      env = await forward(host, { op: m!.name, input, opts: { ...readOpts, surface: s.name } });
    } else {
      env = await invoke(reg, m!.name, input, {
        ...readOpts,
        surface: s,
        cwd: io.cwd,
        services: { registry: reg, surface: s, io, loadRegistry: () => loadRegistry() },
      });
    }
  } catch (e) {
    env = { ok: false, op: pre.words.join('.') || 'ops', ms: 0, err: toErrorInfo(e) };
  }
  print(env);
  return env;
}
