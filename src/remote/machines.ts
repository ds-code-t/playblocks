// The machines list, benching and load balancing (Dan, voice, 2026-12-06, design part 7).
// - The list is data: named entries (address, port, fingerprint, tags, relay, proxy entry, notes,
//   a minimum share), kept in the master block's `machines` setting like every other setting.
// - Benching: three machine problems in a row (failed connections, browsers that do not start,
//   hung desktop steps; not ordinary test failures; plain timeouts only when repeated across tests
//   on that machine) take a machine out of rotation. The count, and whether benching is on, is an
//   inherited setting. A benched machine is shown on the Machines page with a button to put it back.
// - Pausing: centrally (the Machines page, or any initiator) or locally (on the machine); a paused
//   machine stays reachable and takes no new tests.
// - Load balancing: requirements such as "Windows 11 with Edge" pick the matching machines; each
//   gets at least its minimum share of tests, then the least busy gets the next.
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { PbError } from '../registry/index.ts';
import type { MachineEntry, MachineProblem } from './client.ts';

export interface BenchSetting {
  /** Machine problems in a row that bench a machine (default 3; 0 never benches). */
  after: number;
  /** Plain timeouts count only when this many different tests timed out in a row there (default 2). */
  timeoutsAcross: number;
}

export const BENCH_DEFAULTS: BenchSetting = { after: 3, timeoutsAcross: 2 };

export interface MachineRecord {
  /** Problems in a row (a test that ran there without one resets it). */
  streak: { at: number; kind: MachineProblem; detail: string; test?: string }[];
  /** Plain timeouts waiting to count (they count when repeated across tests). */
  timeouts: { at: number; test: string }[];
  benched?: { at: number; reason: string };
  paused?: { at: number; reason: string; by: string };
  stats: {
    tests: number;
    failed: number;
    problems: Partial<Record<MachineProblem, number>>;
    lastSeen?: number;
    lastOk?: number;
  };
}

export interface MachinesState {
  machines: Record<string, MachineRecord>;
}

/** Where the initiator keeps what it learned about machines (shared by its runs and workers). */
export function machinesStateFile(root = process.cwd()): string {
  return process.env.PLAYBLOCKS_MACHINES_STATE ?? join(root, '.playblocks', 'machines.json');
}

const blank = (): MachineRecord => ({
  streak: [],
  timeouts: [],
  stats: { tests: 0, failed: 0, problems: {} },
});

export function readMachinesState(file = machinesStateFile()): MachinesState {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as MachinesState;
  } catch {
    return { machines: {} };
  }
}

/** Run fn holding a small lock file beside `file` (workers and runs share the file). */
export function withFileLock<T>(file: string, fn: () => T): T {
  mkdirSync(join(file, '..'), { recursive: true });
  const l = `${file}.lock`;
  const start = Date.now();
  for (;;) {
    try {
      closeSync(openSync(l, 'wx'));
      break;
    } catch {
      try {
        if (Date.now() - statSync(l).mtimeMs > 10_000) rmSync(l, { force: true });
      } catch {}
      if (Date.now() - start > 15_000)
        throw new PbError('E_TIMEOUT', 'waited too long for the machines state');
      const until = Date.now() + 5;
      while (Date.now() < until) {
        // a short wait: the state is tiny
      }
    }
  }
  try {
    return fn();
  } finally {
    rmSync(l, { force: true });
  }
}

/** Change the state under its lock (workers and runs share it). */
export function updateMachinesState<T>(fn: (s: MachinesState) => T, file = machinesStateFile()): T {
  return withFileLock(file, () => {
    const s = readMachinesState(file);
    const out = fn(s);
    writeFileSync(`${file}.${process.pid}.tmp`, JSON.stringify(s, null, 1));
    renameSync(`${file}.${process.pid}.tmp`, file);
    return out;
  });
}

/**
 * A machine problem happened. Returns the reason when this one benches the machine. Plain
 * timeouts count only when the last plain timeout there was another test's.
 */
export function noteProblem(
  machine: string,
  kind: MachineProblem,
  detail: string,
  o: { test?: string; bench?: BenchSetting | 'off'; file?: string; now?: number } = {},
): string | undefined {
  const bench =
    o.bench === 'off' ? { ...BENCH_DEFAULTS, after: 0 } : { ...BENCH_DEFAULTS, ...(o.bench ?? {}) };
  const now = o.now ?? Date.now();
  return updateMachinesState((s) => {
    const m = (s.machines[machine] ??= blank());
    m.stats.lastSeen = now;
    if (kind === 'timeout') {
      m.timeouts.push({ at: now, test: o.test ?? '' });
      const recent = m.timeouts.slice(-bench.timeoutsAcross);
      const across =
        recent.length >= bench.timeoutsAcross && new Set(recent.map((t) => t.test)).size === recent.length;
      if (!across) return undefined;
    }
    m.stats.problems[kind] = (m.stats.problems[kind] ?? 0) + 1;
    m.streak.push({ at: now, kind, detail: detail.slice(0, 300), ...(o.test ? { test: o.test } : {}) });
    m.streak = m.streak.slice(-10);
    if (bench.after > 0 && m.streak.length >= bench.after && !m.benched) {
      const reason = `${bench.after} machine problems in a row: ${m.streak
        .slice(-bench.after)
        .map((p) => p.kind)
        .join(', ')} (last: ${detail.slice(0, 120)})`;
      m.benched = { at: now, reason };
      return reason;
    }
    return undefined;
  }, o.file);
}

/** A test ran on the machine with no machine problem: the streak ends. */
export function noteTestDone(
  machine: string,
  o: { failed?: boolean; timedOut?: boolean; file?: string; now?: number } = {},
): void {
  const now = o.now ?? Date.now();
  updateMachinesState((s) => {
    const m = (s.machines[machine] ??= blank());
    m.stats.tests++;
    if (o.failed) m.stats.failed++;
    m.stats.lastSeen = now;
    if (!o.timedOut) {
      m.streak = [];
      m.timeouts = [];
      if (!o.failed) m.stats.lastOk = now;
    }
  }, o.file);
}

/** Put a benched machine back into rotation (the Machines page's button). */
export function unbench(machine: string, file?: string): void {
  updateMachinesState((s) => {
    const m = (s.machines[machine] ??= blank());
    delete m.benched;
    m.streak = [];
    m.timeouts = [];
  }, file);
}

/** Pause or resume a machine centrally (the initiator's record; the machine is told too). */
export function setCentralPause(
  machine: string,
  paused: boolean,
  reason = 'paused centrally',
  by = '',
  file?: string,
): void {
  updateMachinesState((s) => {
    const m = (s.machines[machine] ??= blank());
    if (paused) m.paused = { at: Date.now(), reason, by };
    else delete m.paused;
  }, file);
}

// ---------- requirements ----------

/** What a requirement is matched against: the machine's facts as it reported them. */
export interface MachineLook {
  name: string;
  os?: { name?: string; label?: string; version?: string };
  browsers?: string[];
  tags?: string[];
}

const BROWSER_WORDS: Record<string, string[]> = {
  edge: ['msedge', 'edge', 'msedge-beta', 'msedge-dev'],
  chrome: ['chrome', 'chrome-beta', 'chromium'],
  chromium: ['chromium', 'chrome'],
  firefox: ['firefox'],
  webkit: ['webkit'],
};

/**
 * Split a requirement into terms: "Windows 11 with Edge" -> ["windows 11", "edge"]; "tag:finance",
 * "name:vdi-07" and plain words work too.
 */
export function requirementTerms(req: string): string[] {
  return req
    .toLowerCase()
    .split(/\s*(?:,|\band\b|\bwith\b|\+|&)\s*/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Whether a machine meets every term of a requirement (or is named by it). */
export function meets(m: MachineLook, req: string | undefined): boolean {
  if (!req?.trim()) return true;
  if (m.name.toLowerCase() === req.trim().toLowerCase()) return true;
  const os = `${m.os?.label ?? ''} ${m.os?.name ?? ''}`.toLowerCase();
  const tags = (m.tags ?? []).map((t) => t.toLowerCase());
  const browsers = (m.browsers ?? []).map((b) => b.toLowerCase());
  return requirementTerms(req).every((t) => {
    if (t.startsWith('tag:')) return tags.includes(t.slice(4));
    if (t.startsWith('name:')) return m.name.toLowerCase() === t.slice(5);
    if (BROWSER_WORDS[t]) return BROWSER_WORDS[t].some((b) => browsers.includes(b)) || tags.includes(t);
    if (tags.includes(t)) return true;
    // "windows 11", "windows", "linux", "mac", "macos"
    const words = t.split(/\s+/);
    return words.every((w) => os.includes(w) || (w === 'mac' && os.includes('macos')));
  });
}

// ---------- load balancing ----------

export interface Candidate {
  entry: MachineEntry;
  look: MachineLook;
  /** From the machine's status: slots, in use, waiting; closed when paused or benched there. */
  load?: { slots: number; inUse: number; waiting: number; closed?: string };
  reachable: boolean;
}

/**
 * Pick the machine for the next test: matching, reachable, not paused or benched (here or on the
 * machine). Machines below their minimum share in this run come first (fewest given first); then
 * the least busy for its slots.
 */
export function pickMachine(
  req: string | undefined,
  candidates: Candidate[],
  given: Record<string, number>,
  state: MachinesState = { machines: {} },
): { pick?: Candidate; why: string[] } {
  const why: string[] = [];
  const ok = candidates.filter((c) => {
    const n = c.entry.name;
    if (c.entry.off) return why.push(`${n}: switched off in the list`) && false;
    if (!meets(c.look, req)) return why.push(`${n}: does not meet "${req}"`) && false;
    if (!c.reachable) return why.push(`${n}: not reachable`) && false;
    const rec = state.machines[n];
    if (rec?.benched) return why.push(`${n}: benched (${rec.benched.reason})`) && false;
    if (rec?.paused) return why.push(`${n}: paused centrally (${rec.paused.reason})`) && false;
    if (c.load?.closed) return why.push(`${n}: ${c.load.closed}`) && false;
    return true;
  });
  if (!ok.length) return { why };
  const short = ok.filter((c) => (given[c.entry.name] ?? 0) < (c.entry.min ?? 1));
  const pool = short.length ? short : ok;
  const busy = (c: Candidate) => {
    const l = c.load ?? { slots: 1, inUse: 0, waiting: 0 };
    return (l.inUse + l.waiting + (given[c.entry.name] ?? 0) * 0.01) / Math.max(1, l.slots);
  };
  const pick = [...pool].sort(
    (a, b) =>
      (short.length ? (given[a.entry.name] ?? 0) - (given[b.entry.name] ?? 0) : 0) ||
      busy(a) - busy(b) ||
      a.entry.name.localeCompare(b.entry.name),
  )[0];
  return { pick, why };
}
