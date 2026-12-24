// The initiator's commands for remote machines: the
// machines list (kept in the master block's `machines` setting), each machine's state for the
// Machines page (reachable, version, queue, lease, paused, benched, failure stats), pausing
// centrally, benching and putting back, which machine a requirement would get, whole-run mode
// (`machines.run`, with the answers to the machine's run map requests), and the desktop scan.
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { beginRunFolder, endRunFolder, runMapChanged, runMapToSend, runStoreFile } from '../data/index.ts';
import { localResults } from '../records/index.ts';
import { defineOp, type OpDef, PbError } from '../registry/index.ts';
import {
  MachineClient,
  machinesStateFile,
  pickMachine,
  readMachinesState,
  setCentralPause,
  unbench,
  updateMachinesState,
} from '../remote/index.ts';
import { desktopReport } from './desktopscan.ts';
import { readMaster } from '../settings/index.ts';
import { machineList } from './remote.ts';
import { checkSettings, type MachineSetting, runSettings, writeMasterSettings } from '../settings/index.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const WRITE = { ...READ, effect: 'write' } as const;

function client(name: string, cwd: string): MachineClient {
  const e = machineList(runSettings(cwd).machines).find((m) => m.name.toLowerCase() === name.toLowerCase());
  if (!e)
    throw new PbError('E_NOT_FOUND', `no machine "${name}" in the list`, {
      possibleCause:
        'the machine may not be in the list yet, or it has another name (playblocks machines.add <name> --address <host>)',
    });
  return new MachineClient(e, {
    run: `machines-${hostname()}`,
    user: process.env.GITHUB_ACTOR ?? '',
    initiator: hostname(),
    knownFile: process.env.PLAYBLOCKS_KNOWN_MACHINES ?? join(cwd, '.playblocks', 'known-machines.json'),
  });
}

/** What the Machines page shows for one machine. */
async function look(name: string, cwd: string) {
  const s = readMachinesState(machinesStateFile(cwd)).machines[name];
  const base = {
    stats: s?.stats ?? { tests: 0, failed: 0, problems: {} },
    benched: s?.benched ?? null,
    pausedHere: s?.paused ?? null,
    streak: s?.streak?.length ?? 0,
  };
  const c = client(name, cwd);
  try {
    const con = await c.connect();
    const st = (await c.status()) as Record<string, unknown>;
    await c.close();
    return {
      ...base,
      reachable: true,
      facts: con.machine,
      playblocks: con.playblocks,
      playwright: con.playwright,
      status: st,
    };
  } catch (e) {
    return { ...base, reachable: false, why: (e as Error).message };
  }
}

const machinesList = defineOp({
  name: 'machines.list',
  group: 'machines',
  summary:
    "The machines list with each machine's state: reachable, PlayBlocks version, slots and queue, the desktop lease, paused (centrally or on the machine), benched, and failure stats (tests, failures, machine problems)",
  tags: READ,
  params: { quick: { type: 'boolean', desc: 'the list and stats only, without asking each machine' } },
  async run(i: { quick?: boolean }, ctx) {
    const list = Object.entries(runSettings(ctx.cwd).machines ?? {}).map(([name, e]) => ({
      name,
      ...(e === 'off' ? { off: true } : e),
    }));
    if (i.quick) {
      const st = readMachinesState(machinesStateFile(ctx.cwd)).machines;
      return list.map((m) => ({
        ...m,
        stats: st[m.name]?.stats ?? null,
        benched: st[m.name]?.benched ?? null,
        pausedHere: st[m.name]?.paused ?? null,
      }));
    }
    return Promise.all(
      list.map(async (m) => ({ ...m, ...((m as { off?: boolean }).off ? {} : await look(m.name, ctx.cwd)) })),
    );
  },
});

/**
 * One frame of a machine's whole screen, view only: only
 * when the machine's own configuration allows it, through every guard of the connection, logged and
 * announced on the machine, ended by its time limit; `--stop` ends the share.
 */
const machinesScreen = defineOp({
  name: 'machines.screen',
  group: 'machines',
  summary:
    "A frame of a machine's whole screen, view only, for troubleshooting (off unless the machine allows it; logged and announced there; time-limited; not masked)",
  tags: READ,
  params: {
    machine: { type: 'string', required: true, pos: 0 },
    stop: { type: 'boolean', desc: 'end the share' },
    out: { type: 'string', desc: 'save the frame as this PNG file' },
  },
  async run(i: { machine: string; stop?: boolean; out?: string }, ctx) {
    const c = client(i.machine, ctx.cwd);
    await c.connect();
    try {
      if (i.stop) {
        await c.call('screen.stop', {});
        return { machine: i.machine, sharing: false };
      }
      const f = await c.call<{ png: string; at: number }>('screen.frame', {});
      if (i.out) {
        const to = resolve(ctx.cwd, i.out);
        mkdirSync(dirname(to), { recursive: true });
        writeFileSync(to, Buffer.from(f.png, 'base64'));
        return {
          machine: i.machine,
          file: i.out,
          at: f.at,
          note: 'not masked: a screen share cannot blank secret values',
        };
      }
      return {
        machine: i.machine,
        png: f.png,
        at: f.at,
        note: 'not masked: a screen share cannot blank secret values',
      };
    } finally {
      await c.close();
    }
  },
});

const machinesAdd = defineOp({
  name: 'machines.add',
  group: 'machines',
  summary:
    "Add or change a machine in the list (the master block's machines setting): name, address, port, tags, min, relay, fingerprint, proxy, notes",
  tags: WRITE,
  params: {
    name: { type: 'string', required: true, pos: 0 },
    address: { type: 'string' },
    port: { type: 'number' },
    tags: { type: 'strings' },
    min: { type: 'number' },
    relay: { type: 'string' },
    fingerprint: { type: 'string' },
    tls: { type: 'string', desc: 'pinned (default) or system' },
    proxy: { type: 'string' },
    notes: { type: 'string' },
    off: { type: 'boolean' },
  },
  run(i: { name: string } & MachineSetting, ctx) {
    const { name, ...rest } = i;
    if (!/^[\w.-]+$/.test(name))
      throw new PbError('E_INPUT', `"${name}" is not a machine name (letters, digits, . - _)`);
    const header = { ...readMaster(ctx.cwd).header };
    const machines = { ...((header.machines as Record<string, MachineSetting>) ?? {}) };
    const entry = {
      ...(machines[name] ?? {}),
      ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)),
    };
    machines[name] = entry;
    checkSettings({ machines }, 'the machines list');
    writeMasterSettings({ ...header, machines } as never, ctx.cwd);
    return { name, ...entry };
  },
});

const machinesRemove = defineOp({
  name: 'machines.remove',
  group: 'machines',
  summary: 'Remove a machine from the list',
  tags: WRITE,
  params: { name: { type: 'string', required: true, pos: 0 } },
  run(i: { name: string }, ctx) {
    const header = { ...readMaster(ctx.cwd).header };
    const machines = { ...((header.machines as Record<string, unknown>) ?? {}) };
    if (!(i.name in machines))
      throw new PbError('E_NOT_FOUND', `no machine "${i.name}" in the master block's list`);
    delete machines[i.name];
    writeMasterSettings({ ...header, machines } as never, ctx.cwd);
    return { removed: i.name };
  },
});

async function control(
  name: string,
  op: 'pause' | 'resume' | 'bench' | 'unbench',
  reason: string,
  cwd: string,
) {
  const file = machinesStateFile(cwd);
  if (op === 'pause') setCentralPause(name, true, reason, process.env.GITHUB_ACTOR ?? '', file);
  if (op === 'resume') setCentralPause(name, false, '', '', file);
  if (op === 'unbench') unbench(name, file);
  if (op === 'bench')
    updateMachinesState((s) => {
      const m = (s.machines[name] ??= {
        streak: [],
        timeouts: [],
        stats: { tests: 0, failed: 0, problems: {} },
      });
      m.benched = { at: Date.now(), reason };
    }, file);
  // The machine is told too, so every initiator sees it; it stays reachable either way.
  const c = client(name, cwd);
  try {
    const st = await c.call(op, { reason });
    await c.close();
    return { name, [op]: true, told: true, status: st };
  } catch (e) {
    return { name, [op]: true, told: false, why: (e as Error).message };
  }
}

const CONTROL: [op: 'pause' | 'resume' | 'bench' | 'unbench', summary: string][] = [
  [
    'pause',
    'Pause a machine centrally: it stays reachable and takes no new tests (the machine is told, so every initiator sees it)',
  ],
  ['resume', 'Resume a machine paused centrally'],
  ['bench', 'Take a machine out of rotation by hand'],
  ['unbench', 'Put a benched machine back into rotation (its problem streak starts again)'],
];

const controlOps: OpDef[] = CONTROL.map(([op, summary]) =>
  defineOp({
    name: `machines.${op}`,
    group: 'machines',
    summary,
    tags: WRITE,
    params: { name: { type: 'string', required: true, pos: 0 }, reason: { type: 'string', pos: 1 } },
    run: (i: { name: string; reason?: string }, ctx) =>
      control(i.name, op, i.reason ?? (op === 'bench' ? 'benched by hand' : 'paused centrally'), ctx.cwd),
  }),
);

const machinesPick = defineOp({
  name: 'machines.pick',
  group: 'machines',
  summary:
    'Which machine a requirement ("Windows 11 with Edge", "tag:finance", a name) would get now, and why the others would not',
  tags: READ,
  params: { requirement: { type: 'string', required: true, pos: 0 } },
  async run(i: { requirement: string }, ctx) {
    const list = machineList(runSettings(ctx.cwd).machines);
    const cands = await Promise.all(
      list.map(async (entry) => {
        const c = client(entry.name, ctx.cwd);
        try {
          const con = await c.connect();
          const st = (await c.status()) as {
            queue?: { slots: number; inUse: number; waiting: number; closed?: string };
          };
          const b = await c.call<{ found?: { channel: string }[] }>('browsers').catch(() => ({ found: [] }));
          await c.close();
          return {
            entry,
            look: {
              name: entry.name,
              os: con.machine.os,
              browsers: (b.found ?? []).map((x) => x.channel),
              tags: [...(entry.tags ?? []), ...con.machine.tags],
            },
            ...(st.queue ? { load: st.queue } : {}),
            reachable: true,
          };
        } catch {
          return { entry, look: { name: entry.name, tags: entry.tags ?? [] }, reachable: false };
        }
      }),
    );
    const r = pickMachine(i.requirement, cands, {}, readMachinesState(machinesStateFile(ctx.cwd)));
    return { pick: r.pick?.entry.name ?? null, why: r.why };
  },
});

/** Answer the machine's run map requests from this computer's own run map (the initiator holds it). */
export function answerMap(
  body: Record<string, unknown>,
  locks: Map<string, { token: string; at: number }>,
  asked: () => boolean = () => true,
): unknown {
  const op = String(body.op);
  const run = String(body.run);
  if (op === 'read') return runMapToSend();
  if (op === 'wait') return runMapChanged(body.since, asked);
  if (op === 'lock') {
    const l = locks.get(run);
    if (l && Date.now() - l.at < 10_000) return { locked: false };
    const token = randomUUID();
    locks.set(run, { token, at: Date.now() });
    return { locked: true, token };
  }
  if (op === 'write') {
    if (locks.get(run)?.token !== body.token) throw new PbError('E_STATE', 'written without the lock');
    const f = runStoreFile();
    mkdirSync(join(f, '..'), { recursive: true });
    writeFileSync(`${f}.tmp`, JSON.stringify(body.data));
    renameSync(`${f}.tmp`, f);
    return { ok: true };
  }
  if (op === 'unlock') {
    if (locks.get(run)?.token === body.token) locks.delete(run);
    return { ok: true };
  }
  // A finished test's records from the machine, into this results folder.
  if (op === 'results') {
    const results = resolve(process.env.PLAYBLOCKS_RESULTS_DIR ?? join(process.cwd(), 'playblocks-results'));
    let n = 0;
    for (const f of (body.files ?? []) as { path: string; data: string }[]) {
      const to = resolve(results, f.path);
      if (!to.startsWith(results + sep) || /(^|[\\/])\.\.([\\/]|$)/.test(f.path)) continue;
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, Buffer.from(f.data, 'base64'));
      n++;
    }
    return { written: n };
  }
  throw new PbError('E_INPUT', `unknown map operation ${op}`);
}

/**
 * Hold the run's map for a machine for as long as `going` says: its requests are answered from this
 * computer's own map, which begins and ends with it, as with a run here. Gives how many there were.
 */
export async function holdRunMap(
  c: Pick<MachineClient, 'call'>,
  run: string,
  going: () => Promise<boolean>,
): Promise<number> {
  const locks = new Map<string, { token: string; at: number }>();
  let served = 0;
  let holding = true;
  beginRunFolder(localResults(process.cwd()));
  const answer = async (req: { id: string } & Record<string, unknown>): Promise<void> => {
    try {
      const result = await answerMap(req, locks, () => holding);
      if (holding) await c.call('map.answer', { id: req.id, result });
    } catch (e) {
      await c.call('map.answer', { id: req.id, error: (e as Error).message }).catch(() => undefined);
    }
  };
  try {
    while (await going()) {
      const got = await c
        .call<{ requests: ({ id: string } & Record<string, unknown>)[] }>(
          'map.serve',
          { run, ms: 10_000 },
          40_000,
        )
        .catch(async () => {
          // One that cannot be reached is not asked again at once.
          await new Promise((r) => setTimeout(r, 500));
          return { requests: [] };
        });
      for (const req of got.requests) {
        served++;
        // One that waits for a change keeps no other waiting.
        if (req.op === 'wait') void answer(req);
        else await answer(req);
      }
    }
  } finally {
    holding = false;
    endRunFolder();
  }
  return served;
}

/** The repository from the git remote (owner/repo). */
function repoOf(cwd: string): string {
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd, encoding: 'utf8' }).trim();
    const m = /[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(url);
    if (m) return m[1];
  } catch {}
  throw new PbError('E_INPUT', 'which repository? give --repo owner/repo');
}

const machinesRun = defineOp({
  name: 'machines.run',
  group: 'machines',
  summary:
    "Whole-run mode: the machine checks out a branch or commit of this repository (cloned once, then only updated), installs it and runs its tests there, as the test user; this computer holds the run map and gets each test's records as it ends. The machine must allow it (machine.serve --whole-run)",
  tags: { ...WRITE, on: ['cli'] },
  params: {
    machine: { type: 'string', required: true, pos: 0, desc: 'its name in the list' },
    ref: { type: 'string', default: 'main', desc: 'branch or commit' },
    repo: { type: 'string', desc: 'owner/repo (default: the git remote)' },
    grep: { type: 'string', desc: 'only tests whose title matches' },
  },
  async run(i: { machine: string; ref: string; repo?: string; grep?: string }, ctx) {
    const repo = i.repo ?? repoOf(ctx.cwd);
    const run = `whole-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
    const c = client(i.machine, ctx.cwd);
    (c.o as { run: string }).run = run;
    await c.connect();
    let served = 0;
    let st: { state: string; step: string; code?: number; error?: string; tail?: string[] } | undefined;
    try {
      st = await c.call('run.start', { repo, ref: i.ref, run, ...(i.grep ? { grep: i.grep } : {}) });
      let stopped = false;
      process.once('SIGINT', () => {
        stopped = true;
      });
      let asked = false;
      served = await holdRunMap(c, run, async () => {
        if (asked) st = await c.call('run.status', { run });
        asked = true;
        return !stopped && (st?.state === 'preparing' || st?.state === 'running');
      });
    } finally {
      await c.close();
    }
    return { repo, ref: i.ref, machine: i.machine, run, ...st, mapRequests: served };
  },
});

const desktopScanOp = defineOp({
  name: 'desktop.scan',
  group: 'machines',
  summary:
    "Which tests control a desktop (their own steps open or use an app, or a flow they call does) and so take the machine's desktop lease when they start; warns where a called flow may touch a desktop app and the scan cannot tell",
  tags: READ,
  params: { warnings: { type: 'boolean', desc: 'only tests with a warning' } },
  run(i: { warnings?: boolean }, ctx) {
    const r = desktopReport(ctx.cwd);
    return i.warnings ? r.filter((x) => x.may.length) : r;
  },
});

export const machinesOps: OpDef[] = [
  machinesList,
  machinesScreen,
  machinesAdd,
  machinesRemove,
  ...controlOps,
  machinesPick,
  machinesRun,
  desktopScanOp,
];
