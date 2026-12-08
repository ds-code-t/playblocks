// Health checks (Dan, voice, 2026-12-06 12:29 to 13:06, locked; batch 2, item 7). The network
// check became a general health check. Built-in checks (network, browsers installed, Playwright
// and PlayBlocks versions, remote machines reachable) and a project's own ("the account service
// is up") sit in one registry and are attached by the inherited setting `health` at any level.
// On the master block they run at three moments: before the setup resolves anything (start),
// after the launch settings and outside variables apply (launch), and when the run ends (end, a
// post-mortem that can read the run's signal counts). Below it, a block's checks run before its
// first step, once per test. Each passes, warns or stops the run (or the test), as set per check.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  detectBrowsers,
  loadSystemPac,
  machineEntriesDiffer,
  type NetworkSettings,
  networkDoctor,
  readSystemProxy,
} from '../config/index.ts';
import { PbError } from '../registry/index.ts';
import type { HealthItem } from './settings.ts';

export type Moment = 'start' | 'launch' | 'end' | 'before';

export interface HealthResult {
  name: string;
  moment: Moment;
  /** pass, warn (failed, the run goes on) or stop (failed, the run or test stops). */
  level: 'pass' | 'warn' | 'stop';
  says: string;
  at: string;
  ms: number;
  about?: string;
}

/** What a check is given: the settings in force and where the project is. */
export interface HealthContext {
  root: string;
  network: NetworkSettings;
  env?: NodeJS.ProcessEnv;
  /** The run's records folder (end checks read signal counts from it). */
  launchDir?: string;
  /** Run a sentence (checks below the master block that are steps). */
  step?: (sentence: string) => Promise<void>;
  /** Run a named service call (the project's own call definitions). */
  call?: (name: string) => Promise<{ ok: boolean; status?: number }>;
}

type Builtin = (ctx: HealthContext) => Promise<{ ok: boolean; says: string; warnOnly?: boolean }>;

const BUILTINS = new Map<string, Builtin>();

/** Add a built-in check (remote machines add theirs). */
export function registerHealthCheck(name: string, fn: Builtin): void {
  BUILTINS.set(name, fn);
}

registerHealthCheck('network', async (ctx) => {
  const sp = readSystemProxy({ env: ctx.env });
  if (sp.pac) await loadSystemPac(sp);
  const lines = await networkDoctor(ctx.network, { cwd: ctx.root, env: ctx.env });
  const bad = lines.filter((l) => l.level === 'error');
  const warn = lines.filter((l) => l.level === 'warn');
  const differ = machineEntriesDiffer(ctx.env);
  if (bad.length)
    return { ok: false, says: bad.map((l) => `${l.text}${l.fix ? ` (fix: ${l.fix})` : ''}`).join('; ') };
  return {
    ok: true,
    says: [warn.length ? warn.map((l) => l.text).join('; ') : 'certificates and proxies look right', differ]
      .filter(Boolean)
      .join('; '),
  };
});

registerHealthCheck('browsers', async () => {
  const found = detectBrowsers();
  return found.length
    ? { ok: true, says: `browsers: ${found.map((b) => b.channel).join(', ')}` }
    : { ok: false, says: 'no browser found on this machine (run: npx playwright install chromium)' };
});

function versionOf(pkg: string, root: string): string | undefined {
  for (const p of [join(root, 'node_modules', pkg, 'package.json')]) {
    try {
      return JSON.parse(readFileSync(p, 'utf8')).version;
    } catch {}
  }
  return undefined;
}

registerHealthCheck('versions', async (ctx) => {
  const node = process.versions.node;
  const [maj, min] = node.split('.').map(Number);
  const pw = versionOf('@playwright/test', ctx.root);
  const pb = versionOf('playblocks', ctx.root);
  const problems: string[] = [];
  if (maj < 22 || (maj === 22 && min < 18)) problems.push(`Node ${node} is older than 22.18`);
  if (pw) {
    const [a, b] = pw.split('.').map(Number);
    if (a !== 1 || b < 50) problems.push(`Playwright ${pw} is outside the supported range (1.50 to 1.x)`);
  }
  const says = `Node ${node}, Playwright ${pw ?? 'not found'}, PlayBlocks ${pb ?? 'from source'}`;
  return problems.length ? { ok: false, says: `${says}: ${problems.join('; ')}` } : { ok: true, says };
});

registerHealthCheck('machines', async () => ({ ok: true, says: 'no remote machines in use' }));

/** The checks in force at a moment: on, and meant for it (launch by default on the master block). */
export function checksAt(health: Record<string, HealthItem | 'off'>, moment: Moment): [string, HealthItem][] {
  return Object.entries(health).filter(
    (e): e is [string, HealthItem] =>
      e[1] !== 'off' && (moment === 'before' || (e[1].at ?? ['launch']).includes(moment as 'start')),
  );
}

/** How many times each signal was hit in a run (signals.jsonl in each test's record folder). */
export function signalCounts(launchDir: string | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!launchDir || !existsSync(launchDir)) return out;
  for (const d of readdirSync(launchDir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const f = join(launchDir, d.name, 'signals.jsonl');
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const s = JSON.parse(line).sig as string;
        if (s) out[s] = (out[s] ?? 0) + 1;
      } catch {}
    }
  }
  return out;
}

async function runOne(
  name: string,
  it: HealthItem,
  ctx: HealthContext,
): Promise<{ ok: boolean; says: string }> {
  if (it.check) {
    const fn = BUILTINS.get(it.check);
    if (!fn) return { ok: false, says: `no built-in check "${it.check}"` };
    return fn(ctx);
  }
  if (it.url) {
    try {
      const res = await fetch(it.url, { signal: AbortSignal.timeout(5000), redirect: 'manual' });
      const ok = it.status ? res.status === it.status : res.status < 400;
      return {
        ok,
        says: `${it.url} answered ${res.status}${ok ? '' : it.status ? `, not ${it.status}` : ''}`,
      };
    } catch (e) {
      return { ok: false, says: `${it.url} did not answer: ${(e as Error).message}` };
    }
  }
  if (it.call) {
    if (!ctx.call) return { ok: false, says: `the service call "${it.call}" cannot run here` };
    try {
      const r = await ctx.call(it.call);
      return {
        ok: r.ok,
        says: `the call "${it.call}" ${r.ok ? 'answered' : 'failed'}${r.status ? ` (${r.status})` : ''}`,
      };
    } catch (e) {
      return { ok: false, says: `the call "${it.call}" failed: ${(e as Error).message}` };
    }
  }
  if (it.step) {
    if (!ctx.step)
      return {
        ok: false,
        says: `"${name}" is a step: it runs on a test, flow or step, not on the master block`,
      };
    try {
      await ctx.step(it.step);
      return { ok: true, says: `${it.step}: worked` };
    } catch (e) {
      return { ok: false, says: `${it.step}: ${(e as Error).message.split('\n')[0]}` };
    }
  }
  return { ok: false, says: `"${name}" says nothing to check (check, url, call or step)` };
}

/**
 * Run the checks for a moment. A check that fails warns, or stops: then this throws E_HEALTH after
 * every check of the moment has run, naming each failure.
 */
export async function runHealth(
  health: Record<string, HealthItem | 'off'>,
  moment: Moment,
  ctx: HealthContext,
  opts: { only?: (name: string) => boolean } = {},
): Promise<HealthResult[]> {
  const counts = moment === 'end' ? signalCounts(ctx.launchDir) : {};
  const out: HealthResult[] = [];
  for (const [name, it] of checksAt(health, moment)) {
    if (opts.only && !opts.only(name)) continue;
    if (it.ifSignals) {
      const due = Object.entries(it.ifSignals).some(([sig, n]) => (counts[sig] ?? 0) >= n);
      if (!due) continue;
    }
    const t0 = Date.now();
    const r = await runOne(name, it, ctx).catch((e: Error) => ({ ok: false, says: e.message }));
    out.push({
      name,
      moment,
      level: r.ok ? 'pass' : (it.onFail ?? 'warn') === 'stop' ? 'stop' : 'warn',
      says: r.says,
      at: new Date(t0).toISOString(),
      ms: Date.now() - t0,
      ...(it.about ? { about: it.about } : {}),
    });
  }
  const stop = out.filter((r) => r.level === 'stop');
  if (stop.length)
    throw Object.assign(
      new PbError(
        'E_STATE',
        `health check${stop.length > 1 ? 's' : ''} failed: ${stop.map((r) => `${r.name}: ${r.says}`).join('; ')}`,
        {
          possibleCause:
            'this may be because a check with onFail: stop failed (onFail: warn lets the run go on)',
        },
      ),
      { results: out },
    );
  return out;
}

/** One line for a check, for the console and the run log. */
export function healthLine(r: HealthResult): string {
  const mark = r.level === 'pass' ? 'ok  ' : r.level === 'warn' ? 'WARN' : 'STOP';
  return `${mark} ${r.moment.padEnd(6)} ${r.name}: ${r.says}`;
}

/**
 * The run summary above the test results: the failures, and a likely cause when a check failed
 * during the run ("38 failures, likely cause: account service down at 10:42").
 */
export function runSummary(
  counts: { failed?: number; timedOut?: number; passed?: number },
  results: HealthResult[],
  signals: Record<string, number> = {},
): string {
  const failed = (counts.failed ?? 0) + (counts.timedOut ?? 0);
  const bad = results.filter((r) => r.level !== 'pass');
  const top = Object.entries(signals).sort((a, b) => b[1] - a[1])[0];
  const parts = [`${failed} failure${failed === 1 ? '' : 's'}, ${counts.passed ?? 0} passed`];
  if (failed && bad.length) {
    const first = bad[0];
    const t = new Date(first.at);
    const hh = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    parts.push(`likely cause: ${first.name} failed at ${hh} (${first.says})`);
  } else if (bad.length)
    parts.push(
      `${bad.length} health check${bad.length > 1 ? 's' : ''} warned: ${bad.map((r) => r.name).join(', ')}`,
    );
  if (top) parts.push(`most frequent signal: ${top[0]} (${top[1]})`);
  return parts.join('; ');
}

const ranFor = new WeakMap<object, Set<string>>();

/**
 * Checks a test, flow or step attaches (below the master block): each runs once per test, before
 * the first step that has it in force. The master block's own run at its three moments instead.
 */
export async function healthBefore(
  test: object,
  health: Record<string, HealthItem | 'off'>,
  master: Record<string, HealthItem | 'off'>,
  ctx: HealthContext,
): Promise<HealthResult[]> {
  let done = ranFor.get(test);
  if (!done) ranFor.set(test, (done = new Set()));
  const mine = Object.entries(health).filter(
    ([name, it]) => it !== 'off' && !done.has(name) && JSON.stringify(master[name]) !== JSON.stringify(it),
  );
  if (!mine.length) return [];
  for (const [name] of mine) done.add(name);
  return runHealth(Object.fromEntries(mine), 'before', ctx);
}
