// Remote machines in tests (Dan, voice, 2026-12-06 11:00 to 12:19, design part 7).
//
// Remote mode: the script runs here, on the initiator, and drives a machine's lowest layer through
// its server. Browsers go through Playwright's own server on the machine (a worker connects once,
// through a TLS tunnel); apps go through the machine's accessibility backend, with the desktop
// driver (the canonical tree, human view, finding) running here on top of it. `runOn` (a machine's
// name or a requirement such as "Windows 11 with Edge") says where; the least busy matching
// machine gets the work, each first getting its minimum share.
//
// Whole-run mode: everything runs on the machine (a GitHub self-hosted runner pulls the branch);
// tests there take their slot and lease from the machine's own server over loopback.
//
// Per test: a slot (or exclusive use) in the machine's queue, by priority; the desktop lease when
// the test controls the desktop (marked by the scan, or `desktop: true`); a desktop step reached
// with nothing reserved fails at once and says how to mark it. Machine problems feed benching.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname, userInfo } from 'node:os';
import { join, resolve as resolvePath } from 'node:path';
import type { TestInfo } from '@playwright/test';
import type { Driver } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import { recordEvent } from '../records/index.ts';
import {
  type Candidate,
  holderWords,
  hostFacts,
  type HostFacts,
  MachineClient,
  type MachineEntry,
  type MachineProblem,
  machinesStateFile,
  machineStateDir,
  noteProblem,
  noteTestDone,
  pickMachine,
  quickFacts,
  readMachinesState,
  withFileLock,
  fingerprintOf,
} from '../remote/index.ts';
import { defineBuiltIn } from '../template/index.ts';
import { currentSettings, type MachineSetting, runSettings } from './settings.ts';
import { registerHealthCheck } from './health.ts';
import { playblocksVersion } from '../remote/index.ts';

// ---------- the run and the initiator ----------

/** The run every connection of this launch shares (the lease never waits on its own run). */
export function runId(): string {
  return process.env.PLAYBLOCKS_LAUNCH_ID ?? process.env.PLAYBLOCKS_RUN_ID ?? `pid-${process.ppid}`;
}

function userName(): string {
  try {
    return process.env.GITHUB_ACTOR ?? userInfo().username;
  } catch {
    return '';
  }
}

/** The folder where this run notes the machines it uses ($MACHINES reads it). */
function runDir(): string {
  const root = resolvePath(process.env.PLAYBLOCKS_RESULTS_DIR ?? 'playblocks-results');
  return join(root, runId(), 'machines');
}

/** This computer, the initiator, in the shared shape (name, OS, IP, screens, scaling, session). */
export function initiatorFacts(): HostFacts {
  const shared = process.env.PLAYBLOCKS_INITIATOR_FACTS;
  if (shared)
    try {
      return JSON.parse(shared) as HostFacts;
    } catch {}
  return quickFacts(hostname());
}

/** Work out the initiator's facts once, in the main process, so every worker sees the same. */
export async function freezeInitiator(): Promise<void> {
  if (process.env.PLAYBLOCKS_INITIATOR_FACTS) return;
  const f = await hostFacts({
    name: process.env.PLAYBLOCKS_INITIATOR_NAME ?? process.env.PLAYBLOCKS_INITIATOR ?? hostname(),
  }).catch(() => quickFacts());
  process.env.PLAYBLOCKS_INITIATOR_FACTS = JSON.stringify(f);
}

/**
 * The run's start (main process): the initiator's facts once for every worker; in whole-run mode,
 * the run map is reached through this machine's own server, which holds it for the initiator.
 */
export async function prepareRunForMachines(): Promise<void> {
  await freezeInitiator();
  const local = localEntry();
  if (!local) return;
  // The run records and the ledger name the machine the tests ran on.
  process.env.PLAYBLOCKS_MACHINE ??= local.name;
  if (process.env.PLAYBLOCKS_RUN_MAP) return;
  try {
    process.env.PLAYBLOCKS_RUN_MAP_KEY = readFileSync(join(machineStateDir(), 'local.key'), 'utf8').trim();
  } catch {
    return; // no server here: the run map stays this computer's file
  }
  process.env.PLAYBLOCKS_RUN_MAP = `https://127.0.0.1:${local.port}`;
  if (local.fingerprint) process.env.PLAYBLOCKS_RUN_MAP_FP = local.fingerprint;
  process.env.PLAYBLOCKS_RUN_MAP_RUN = process.env.PLAYBLOCKS_RUN_ID || runId();
}

// ---------- the machines list and clients ----------

/** The machines list in force (named entries, those switched off left out). */
export function machineList(
  machines = { ...runSettings().machines, ...currentSettings().machines },
): MachineEntry[] {
  return Object.entries(machines ?? {})
    .filter((e): e is [string, MachineSetting] => e[1] !== 'off' && !e[1].off)
    .map(([name, e]) => ({ name, ...e }));
}

/** Whole-run mode: this computer is a machine whose server runs here. */
function localEntry(): MachineEntry | undefined {
  if (!process.env.PLAYBLOCKS_MACHINE_LOCAL) return undefined;
  const dir = machineStateDir();
  let fingerprint: string | undefined;
  try {
    fingerprint = fingerprintOf(readFileSync(join(dir, 'cert.pem'), 'utf8'));
  } catch {}
  return {
    name: process.env.PLAYBLOCKS_MACHINE_NAME ?? hostname(),
    address: '127.0.0.1',
    port: Number(process.env.PLAYBLOCKS_MACHINE_PORT ?? 4460),
    ...(fingerprint ? { fingerprint } : {}),
  };
}

const clients = new Map<string, Promise<MachineClient>>();
let currentTest: TestInfo | undefined;

function problemHandler(name: string) {
  return (kind: MachineProblem, detail: string) => {
    const s = currentSettings();
    const benched = noteProblem(name, kind, detail, {
      ...(currentTest ? { test: currentTest.titlePath.join(' > ') } : {}),
      bench: s.bench as never,
    });
    recordEvent({ type: 'machine', level: 'warn', machine: name, problem: kind, detail });
    if (benched) {
      recordEvent({ type: 'machine', level: 'error', machine: name, benched: benched });
      process.emitWarning(`machine ${name} is benched: ${benched}`, { code: 'PLAYBLOCKS_BENCHED' });
      // Benched centrally too, so other initiators see it (best effort: it may be unreachable).
      void clients.get(name)?.then((c) => c.call('bench', { reason: benched }).catch(() => undefined));
    }
  };
}

/** The client for a machine (connected once per worker). */
export function clientFor(entry: MachineEntry): Promise<MachineClient> {
  let p = clients.get(entry.name);
  if (!p) {
    const local = !!process.env.PLAYBLOCKS_MACHINE_LOCAL && entry.address === '127.0.0.1';
    let localKey: string | undefined;
    if (local)
      try {
        localKey = readFileSync(join(machineStateDir(), 'local.key'), 'utf8').trim();
      } catch {}
    const c = new MachineClient(entry, {
      run: runId(),
      user: userName(),
      initiator: initiatorFacts().name,
      ...(localKey ? { localKey } : {}),
      onProblem: problemHandler(entry.name),
      onWarn: (msg) => recordEvent({ type: 'machine', level: 'warn', machine: entry.name, msg }),
    });
    p = c.connect().then(() => c);
    p.catch(() => clients.delete(entry.name));
    clients.set(entry.name, p);
  }
  return p;
}

/** Close every connection this worker opened (its tickets go with it). */
export async function closeMachineClients(): Promise<void> {
  for (const p of clients.values()) await p.then((c) => c.close()).catch(() => undefined);
  clients.clear();
}

const browsersOf = new Map<string, string[]>();

async function candidate(entry: MachineEntry): Promise<Candidate> {
  try {
    const c = await clientFor(entry);
    const st = (await c.status()) as {
      queue?: { slots: number; inUse: number; waiting: number; closed?: string };
    };
    if (!browsersOf.has(entry.name)) {
      const b = await c.call<{ found?: { channel: string }[] }>('browsers').catch(() => ({ found: [] }));
      browsersOf.set(
        entry.name,
        (b.found ?? []).map((x) => x.channel),
      );
    }
    const f = c.facts!;
    return {
      entry,
      look: {
        name: entry.name,
        os: f.os,
        browsers: browsersOf.get(entry.name),
        tags: [...(entry.tags ?? []), ...(f.tags ?? [])],
      },
      ...(st.queue ? { load: st.queue } : {}),
      reachable: true,
    };
  } catch {
    return { entry, look: { name: entry.name, tags: entry.tags ?? [] }, reachable: false };
  }
}

/**
 * The machine for `runOn` (a name or a requirement): load balanced over the list, each machine
 * first getting its minimum share in this run. Undefined for "here" or unset.
 */
export async function chooseMachine(runOn: string | undefined): Promise<MachineEntry | undefined> {
  const local = localEntry();
  if (local) return local;
  if (!runOn || /^(here|local|initiator)$/i.test(runOn.trim())) return undefined;
  const list = machineList();
  if (!list.length)
    throw new PbError('E_CONFIG', `runOn is "${runOn}", but no machines are listed`, {
      possibleCause:
        'no machines may be listed yet (on the Machines page, or machines: { "vdi-07": { address: "10.20.0.7" } } on the root profile, profiles/default/profile.ts)',
    });
  const named = list.find((m) => m.name.toLowerCase() === runOn.trim().toLowerCase());
  const pool = named ? [named] : list;
  const cands = await Promise.all(pool.map(candidate));
  const givenFile = join(runDir(), 'given.json');
  const { pick, why } = withFileLock(givenFile, () => {
    let given: Record<string, number> = {};
    try {
      given = JSON.parse(readFileSync(givenFile, 'utf8'));
    } catch {}
    const r = pickMachine(named ? undefined : runOn, cands, given, readMachinesState(machinesStateFile()));
    if (r.pick) {
      given[r.pick.entry.name] = (given[r.pick.entry.name] ?? 0) + 1;
      writeFileSync(givenFile, JSON.stringify(given));
    }
    return r;
  });
  if (!pick)
    throw new PbError('E_STATE', `no machine to run on for "${runOn}": ${why.join('; ') || 'none listed'}`, {
      possibleCause:
        'every machine may be benched or paused (the Machines page puts them back), or runOn may name the wrong ones',
    });
  return pick.entry;
}

// ---------- the run's machines ($MACHINES) ----------

/** Note a machine this run uses (one small file per worker and machine; $MACHINES joins them). */
export function noteMachineInUse(
  c: MachineClient,
  what: { test?: string; browser?: string; app?: string },
): void {
  try {
    const dir = runDir();
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${c.entry.name.replace(/[^\w.-]/g, '_')}.${process.pid}.json`);
    let have: { tests: string[]; browsers: string[]; apps: string[] } = { tests: [], browsers: [], apps: [] };
    try {
      have = JSON.parse(readFileSync(file, 'utf8'));
    } catch {}
    const add = (list: string[], v?: string) => v && !list.includes(v) && list.push(v);
    add(have.tests, what.test);
    add(have.browsers, what.browser);
    add(have.apps, what.app);
    writeFileSync(file, JSON.stringify({ ...c.facts, name: c.entry.name, ...have }));
  } catch {}
}

/** Every machine in use across the run, read-only. */
export function machinesInUse(): Record<string, unknown>[] {
  const out = new Map<
    string,
    Record<string, unknown> & { tests: string[]; browsers: string[]; apps: string[] }
  >();
  let names: string[] = [];
  try {
    names = readdirSync(runDir());
  } catch {}
  for (const n of names) {
    if (!/\.\d+\.json$/.test(n)) continue;
    try {
      const m = JSON.parse(readFileSync(join(runDir(), n), 'utf8'));
      const prev = out.get(m.name);
      if (!prev) out.set(m.name, m);
      else
        for (const k of ['tests', 'browsers', 'apps'] as const)
          prev[k] = [...new Set([...(prev[k] ?? []), ...(m[k] ?? [])])];
    } catch {}
  }
  return [...out.values()];
}

// ---------- the worker's browser machine ----------

let workerMachine: MachineClient | undefined;

/** The machine this worker's browsers run on (undefined: here). */
export function browserMachine(): MachineClient | undefined {
  return workerMachine;
}

/**
 * The connect options for this worker's browsers: a tunnel to the chosen machine's Playwright
 * server, the initiator's own localhost exposed to it. A probe launch first, so a browser that does
 * not start counts as a machine problem.
 */
export async function remoteConnectOptions(
  launchOptions: Record<string, unknown>,
  browserType: { connect(ws: string, o: Record<string, unknown>): Promise<{ close(): Promise<void> }> },
): Promise<{ wsEndpoint: string; exposeNetwork: string; headers?: Record<string, string> } | undefined> {
  // A worker starts outside any test: the master block and the launch say where its browsers run.
  const entry = await chooseMachine(currentSettings().runOn ?? runSettings().runOn);
  if (!entry || localEntry()) return undefined;
  const c = await clientFor(entry);
  const port = await c.tunnel('playwright');
  const wsEndpoint = `ws://127.0.0.1:${port}/`;
  const headers = { 'x-playwright-launch-options': JSON.stringify(launchOptions ?? {}) };
  try {
    const b = await browserType.connect(wsEndpoint, {
      headers,
      exposeNetwork: '<loopback>',
      timeout: 60_000,
    });
    await b.close();
  } catch (e) {
    problemHandler(entry.name)('browser', (e as Error).message.split('\n')[0]);
    throw new PbError(
      'E_STATE',
      `the browser did not start on ${entry.name}: ${(e as Error).message.split('\n')[0]}`,
      {
        possibleCause: `the browser may not be installed on ${entry.name} (npx playwright install chrome there), or another machine may suit`,
      },
    );
  }
  workerMachine = c;
  return { wsEndpoint, exposeNetwork: '<loopback>', headers };
}

// ---------- per test: the slot, the lease, the reservation ----------

interface TestHold {
  client: MachineClient;
  slot?: string;
  desktop?: string;
  reserved: boolean;
}

const holds = new WeakMap<TestInfo, Map<string, TestHold>>();
const reservedBy = new WeakMap<TestInfo, boolean>();

/** The test's priority: its annotation ({ type: 'priority' }), else the setting in force. */
export function priorityOf(info: TestInfo): number {
  const a = info.annotations.find((x) => x.type === 'priority');
  const n = a ? Number(a.description) : Number.NaN;
  return Number.isFinite(n) ? n : (currentSettings().priority ?? 0);
}

type DesktopNeed = (info: TestInfo) => { needs: boolean; may: string[] };
let desktopNeed: DesktopNeed = () => ({ needs: false, may: [] });

/** The scan that says whether a test controls a desktop (set by desktopscan.ts). */
export function useDesktopNeed(fn: DesktopNeed): void {
  desktopNeed = fn;
}

/** Hold what the test needs on a machine: its slot, and the desktop when it controls one. */
async function holdOn(info: TestInfo, client: MachineClient, withDesktop: boolean): Promise<TestHold> {
  let m = holds.get(info);
  if (!m) holds.set(info, (m = new Map()));
  const have = m.get(client.entry.name);
  if (have && (!withDesktop || have.desktop)) return have;
  const s = currentSettings();
  const title = info.titlePath.slice(1).join(' > ');
  const h: TestHold = have ?? { client, reserved: withDesktop };
  const onWait = (what: string) => (a: { holder?: Parameters<typeof holderWords>[0]; position?: number }) =>
    recordEvent({
      type: 'log',
      level: 'warn',
      msg: `waiting for ${what} of ${client.entry.name}${a.holder ? `, held by ${holderWords(a.holder)}` : ''}${a.position ? ` (place ${a.position})` : ''}`,
    });
  if (!h.slot) {
    h.slot = await client.take(s.exclusive ? 'exclusive' : 'slot', {
      test: title,
      priority: priorityOf(info),
      maxWaitMs: s.desktopLease.maxWait,
      onWait: onWait(s.exclusive ? 'exclusive use' : 'a slot'),
    });
  }
  if (withDesktop && !h.desktop && s.desktopLease.mode !== 'ignore') {
    h.desktop = await client.take('desktop', {
      test: title,
      priority: priorityOf(info),
      expiresMs: s.desktopLease.expires,
      maxWaitMs: s.desktopLease.maxWait,
      force: s.desktopLease.mode === 'force',
      onWait: onWait('the desktop'),
    });
    h.reserved = true;
    recordEvent({ type: 'machine', machine: client.entry.name, lease: 'taken', mode: s.desktopLease.mode });
  }
  m.set(client.entry.name, h);
  noteMachineInUse(client, { test: title });
  recordEvent({
    type: 'machine',
    machine: client.entry.name,
    os: client.facts?.os?.label,
    ip: client.facts?.ip,
  });
  return h;
}

/**
 * The test starts: on a machine (its browsers', or this one in whole-run mode), it takes its slot by
 * priority, and the desktop too when the scan or `desktop: true` says it controls one.
 */
export async function remoteTestStart(info: TestInfo): Promise<void> {
  currentTest = info;
  const s = currentSettings();
  const local = localEntry();
  const c = local
    ? await clientFor(local)
    : (workerMachine ?? (s.runOn ? await chooseFor(s.runOn) : undefined));
  if (!c) return;
  const need = desktopNeed(info);
  for (const may of need.may)
    recordEvent({ type: 'log', level: 'warn', msg: `may touch a desktop app through a called flow: ${may}` });
  const reserve = s.desktop || need.needs;
  reservedBy.set(info, reserve);
  await holdOn(info, c, reserve);
}

async function chooseFor(runOn: string): Promise<MachineClient | undefined> {
  const e = await chooseMachine(runOn);
  return e ? clientFor(e) : undefined;
}

/** The test ended: its tickets go back; how it went feeds the machine's record. */
export async function remoteTestEnd(info: TestInfo): Promise<void> {
  const m = holds.get(info);
  holds.delete(info);
  if (currentTest === info) currentTest = undefined;
  if (!m) return;
  const failed = info.status !== info.expectedStatus;
  const timedOut = info.status === 'timedOut';
  for (const h of m.values()) {
    if (h.desktop) await h.client.leave(h.desktop);
    if (h.slot) await h.client.leave(h.slot);
    try {
      if (timedOut) problemHandler(h.client.entry.name)('timeout', `"${info.title}" timed out`);
      noteTestDone(h.client.entry.name, { failed, timedOut });
    } catch {}
  }
}

/**
 * A desktop step is about to act on a machine (the gate in desktopTurn): the test's lease is
 * refreshed; with none reserved it fails at once and says how to mark the test, unless the flow
 * forces (take it now) or ignores the lease.
 */
export async function desktopGate(info: TestInfo | undefined, machine: string | undefined): Promise<void> {
  if (!info || !machine) return;
  const m = holds.get(info);
  const h = m?.get(machine);
  const s = currentSettings();
  if (s.desktopLease.mode === 'ignore') return;
  if (h?.desktop) {
    await h.client.refresh(h.desktop).catch(() => undefined);
    return;
  }
  if (s.desktopLease.mode === 'force' || s.desktop) {
    const entry = h?.client.entry ?? machineList().find((x) => x.name === machine) ?? localEntry();
    if (!entry) return;
    await holdOn(info, h?.client ?? (await clientFor(entry)), true);
    return;
  }
  throw new PbError(
    'E_STATE',
    `this test reached a desktop step on ${machine} with no desktop reserved, so another run could be using it`,
    {
      possibleCause:
        "the test may not reserve the desktop (profile({ desktop: true }) on its top block (the Workbench's \"reserve the desktop\" block, or the phrase 'reserve the desktop' as its first step); a flow can set desktopLease: { mode: 'force' } or { mode: 'ignore' }",
    },
  );
}

/** The phrase "reserve the desktop": the test controls a desktop from here on. */
export async function reserveDesktop(info: TestInfo | undefined): Promise<void> {
  if (!info) return;
  reservedBy.set(info, true);
  const local = localEntry();
  const c = local ? await clientFor(local) : workerMachine;
  if (c) await holdOn(info, c, true);
}

/** Whole-run mode: this machine's name (the tests run on it); undefined otherwise. */
export function localMachineName(): string | undefined {
  return localEntry()?.name;
}

// ---------- apps on a machine ----------

/** Where an app opened now runs: a machine (by runOn in force), or undefined for here. */
export async function appMachine(): Promise<MachineClient | undefined> {
  const s = currentSettings();
  if (!s.runOn || localEntry()) return undefined;
  return chooseFor(s.runOn);
}

/** The platform a machine runs (for the built-in program names). */
export function machinePlatform(c: MachineClient): NodeJS.Platform {
  const n = c.facts?.os?.name;
  return n === 'windows' ? 'win32' : n === 'mac' ? 'darwin' : ((n as NodeJS.Platform) ?? 'linux');
}

/**
 * A desktop driver for an app on a machine: the machine's backend under this computer's desktop
 * driver; the app's DevTools port (the graft) comes through a tunnel.
 */
export async function remoteDesktopDriver(
  c: MachineClient,
  t: { app?: string; window?: string; pid?: number; desktop?: boolean },
  env: Record<string, string>,
  info: TestInfo | undefined,
): Promise<Driver & { pid?: number; machine?: string }> {
  await desktopGate(info, c.entry.name);
  const { WindowsDriver } = await import('../driver-windows/index.ts');
  const backend = c.backend({ env, graft: !!t.app && machinePlatform(c) !== 'darwin' });
  const d = (await new WindowsDriver(backend, t).attach()) as Driver & {
    pid?: number;
    machine?: string;
    graft?: { port: number };
  };
  d.machine = c.entry.name;
  if (backend.graftPort) d.graft = { port: await c.tunnel(`devtools/${backend.graftPort}`) };
  noteMachineInUse(c, { app: t.app ?? t.window ?? 'desktop' });
  recordEvent({ type: 'machine', machine: c.entry.name, app: t.app ?? t.window, graft: !!backend.graftPort });
  return d;
}

// ---------- names: $INITIATOR, $MACHINE, $MACHINES ----------

defineBuiltIn('MACHINES', 'live', () => machinesInUse());

export { withFileLock };

// The built-in "machines" health check: every listed machine answers, with the same PlayBlocks.
registerHealthCheck('machines', async () => {
  const list = machineList();
  if (!list.length) return { ok: true, says: 'no remote machines listed' };
  const bad: string[] = [];
  const good: string[] = [];
  await Promise.all(
    list.map(async (e) => {
      const c = new MachineClient(e, { run: 'health', initiator: hostname() });
      try {
        const h = await c.hello();
        if (h.playblocks !== playblocksVersion())
          bad.push(`${e.name} runs PlayBlocks ${h.playblocks}, here ${playblocksVersion()}`);
        else good.push(e.name);
      } catch (err) {
        bad.push(`${e.name}: ${(err as Error).message.split('\n')[0]}`);
      }
    }),
  );
  return bad.length
    ? {
        ok: false,
        says: `machines: ${bad.join('; ')}${good.length ? `; reachable: ${good.join(', ')}` : ''}`,
      }
    : { ok: true, says: `machines reachable: ${good.join(', ')}` };
});
