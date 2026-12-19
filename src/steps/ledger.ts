// The ledger: a light, global,
// persistent store that tests may read and write. The dashboard stays a passive record no test
// reads; the ledger is what a test asks ("has the account service failed in the last hour?").
//
// - Entries are text only. Each records its time, the initiator with its user, the machine, local
//   or remote, and the run, test and flow it came from (a flow by its folder path).
// - Keys are registered globally and reused: a new key joins the shared list.
// - Writing is mostly "if this flow fails, record it", recorded once where the failure happens,
//   never again at each level it bubbles through.
// - Crash-safe: entries go to a local file as they happen (`open/<launch>.jsonl`); at the run's
//   end that file becomes the run's one new file (`runs/<launch>.jsonl`). A run that dies is
//   closed by the next run on that machine, marked interrupted (runrecover.ts).
// - Shared through the dashboard's own publishing path: publishing adds the run files to the
//   target's `ledger/` and brings the target's files back into `shared/`, so every machine reads
//   all of them. Live sharing within a run is the cross-test map.
import { onFlowFail } from '../data/index.ts';
import { cleanUp, localResults, recordEvent } from '../records/index.ts';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { hostname, userInfo } from 'node:os';
import { join } from 'node:path';
import { PbError } from '../registry/index.ts';

export const LEDGER_DIR = '.playblocks/ledger';

export interface LedgerEntry {
  /** Unique: <launch>/<n>. */
  id: string;
  key: string;
  text: string;
  /** ISO time. */
  at: string;
  initiator: { host: string; user: string };
  machine: { name: string; remote: boolean };
  launch?: string;
  launchName?: string;
  test?: string;
  /** The flow it came from, by its folder path. */
  flow?: string;
  /** The run died before its end; a later run closed it. */
  interrupted?: boolean;
}

interface LedgerQuery {
  key?: string;
  /** Only entries since this long ago ("1h", "30m", "2d") or this ISO time. */
  since?: string;
  /** Text inside the entry (any case). */
  text?: string;
  initiator?: string;
  machine?: string;
  launchName?: string;
  limit?: number;
}

const dirOf = (root: string) => join(root, LEDGER_DIR);

function user(): string {
  if (process.env.GITHUB_ACTOR) return process.env.GITHUB_ACTOR;
  try {
    return userInfo().username;
  } catch {
    return process.env.USER ?? process.env.USERNAME ?? 'unknown';
  }
}

/** "1h", "30m", "2d", "45s" in ms; undefined for anything else. */
export function spanMs(s: string): number | undefined {
  const m = /^(\d+(?:\.\d+)?)\s*(s|m|h|d)$/.exec(s.trim());
  if (!m) return undefined;
  return Number(m[1]) * { s: 1e3, m: 6e4, h: 3.6e6, d: 8.64e7 }[m[2] as 's']!;
}

/** The keys every run has used: the shared list. */
export function ledgerKeys(root = process.cwd()): string[] {
  const f = join(dirOf(root), 'keys.json');
  try {
    return JSON.parse(readFileSync(f, 'utf8')) as string[];
  } catch {
    return [];
  }
}

function registerKey(root: string, key: string): void {
  const keys = ledgerKeys(root);
  if (keys.includes(key)) return;
  mkdirSync(dirOf(root), { recursive: true });
  writeFileSync(join(dirOf(root), 'keys.json'), JSON.stringify([...keys, key].sort(), null, 1));
}

let seq = 0;

/** Write an entry now (to this run's open file, so a crash loses nothing). */
export function ledgerWrite(
  key: string,
  text: string,
  where: { test?: string; flow?: string; root?: string } = {},
): LedgerEntry {
  if (!key.trim()) throw new PbError('E_INPUT', 'a ledger entry needs a key');
  ledgerCleanUp(where.root ?? process.cwd());
  if (typeof text !== 'string') throw new PbError('E_INPUT', 'ledger entries are text only');
  const root = where.root ?? process.cwd();
  const launch = process.env.PLAYBLOCKS_LAUNCH_ID ?? 'local';
  const e: LedgerEntry = {
    id: `${launch}/${process.pid}-${++seq}`,
    key: key.trim(),
    text: text.slice(0, 2000),
    at: new Date().toISOString(),
    initiator: { host: process.env.PLAYBLOCKS_INITIATOR ?? hostname(), user: user() },
    machine: { name: process.env.PLAYBLOCKS_MACHINE ?? hostname(), remote: !!process.env.PLAYBLOCKS_MACHINE },
    launch,
    ...(process.env.PLAYBLOCKS_LAUNCH_NAME ? { launchName: process.env.PLAYBLOCKS_LAUNCH_NAME } : {}),
    ...(where.test ? { test: where.test } : {}),
    ...(where.flow ? { flow: where.flow } : {}),
  };
  const open = join(dirOf(root), 'open');
  mkdirSync(open, { recursive: true });
  appendFileSync(join(open, `${launch}.jsonl`), `${JSON.stringify(e)}\n`);
  registerKey(root, e.key);
  return e;
}

function readJsonl(file: string): LedgerEntry[] {
  try {
    return readFileSync(file, 'utf8')
      .split('\n')
      .filter((l) => l.trim())
      .flatMap((l) => {
        try {
          return [JSON.parse(l) as LedgerEntry];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}

/** Every entry this machine knows: its runs, the run going on, and what publishing brought back. */
function ledgerAll(root = process.cwd()): LedgerEntry[] {
  const seen = new Set<string>();
  const out: LedgerEntry[] = [];
  for (const part of ['runs', 'open', 'shared']) {
    const d = join(dirOf(root), part);
    if (!existsSync(d)) continue;
    for (const f of readdirSync(d)
      .filter((x) => x.endsWith('.jsonl'))
      .sort())
      for (const e of readJsonl(join(d, f)))
        if (!seen.has(e.id)) {
          seen.add(e.id);
          out.push(e);
        }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** Using the ledger is one of the clean-up triggers: once per process. */
function ledgerCleanUp(root: string): void {
  try {
    cleanUp(root, localResults(root), 'ledger');
  } catch {
    // never stops the ledger
  }
}

/** Ask the ledger. Newest first. */
export function ledgerQuery(q: LedgerQuery = {}, root = process.cwd(), now = Date.now()): LedgerEntry[] {
  ledgerCleanUp(root);
  let since: number | undefined;
  if (q.since) {
    const span = spanMs(q.since);
    since = span !== undefined ? now - span : Date.parse(q.since);
    if (Number.isNaN(since))
      throw new PbError('E_INPUT', `"${q.since}" is not a time or a span`, {
        possibleCause: 'the time may be written in another form (a span: 30m, 1h, 2d, or an ISO time)',
      });
  }
  const t = q.text?.toLowerCase();
  return ledgerAll(root)
    .filter(
      (e) =>
        (!q.key || e.key === q.key) &&
        (since === undefined || Date.parse(e.at) >= since) &&
        (!t || e.text.toLowerCase().includes(t)) &&
        (!q.initiator || e.initiator.host === q.initiator || e.initiator.user === q.initiator) &&
        (!q.machine || e.machine.name === q.machine) &&
        (!q.launchName || e.launchName === q.launchName),
    )
    .reverse()
    .slice(0, q.limit ?? 100);
}

/** The run's open file becomes its one new file (the run's end, or a later run after a crash). */
export function closeLedgerFile(root: string, launch: string, interrupted = false): string | undefined {
  const open = join(dirOf(root), 'open', `${launch}.jsonl`);
  if (!existsSync(open)) return undefined;
  const runs = join(dirOf(root), 'runs');
  mkdirSync(runs, { recursive: true });
  const dest = join(runs, `${launch}.jsonl`);
  if (interrupted) {
    const lines = readJsonl(open).map((e) => JSON.stringify({ ...e, interrupted: true }));
    writeFileSync(open, lines.length ? `${lines.join('\n')}\n` : '');
  }
  renameSync(open, dest);
  return dest;
}

/** At the run's end (global teardown): close this run's file. */
export async function closeRunLedger(root: string, _launchDir: string): Promise<void> {
  const launch = process.env.PLAYBLOCKS_LAUNCH_ID;
  if (launch) closeLedgerFile(root, launch);
}

const recorded = new WeakSet<object>();

/**
 * "If this flow fails, record it": run the flow, and when it fails record one entry, where the
 * failure happens. An error that already made an entry (a flow inside failed first) passes
 * through the outer levels without another.
 */
export async function recordIfFails<T>(
  key: string,
  run: () => Promise<T>,
  where: { flow?: string; test?: string; text?: string } = {},
): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e && typeof e === 'object' && !recorded.has(e)) {
      recorded.add(e);
      const msg = (e as Error).message?.split('\n')[0] ?? String(e);
      ledgerWrite(key, where.text ?? `${where.flow ? `${where.flow} failed: ` : ''}${msg}`, where);
    }
    throw e;
  }
}

// A flow with { ledger: 'account service' } records its failure once, where it happens.
onFlowFail((name, opts, error) => {
  if (!opts.ledger || !error || typeof error !== 'object' || recorded.has(error)) return;
  recorded.add(error);
  const key = typeof opts.ledger === 'string' ? opts.ledger : opts.ledger.key;
  const text =
    typeof opts.ledger === 'object' && opts.ledger.text
      ? opts.ledger.text
      : `${name} failed: ${(error as Error).message?.split('\n')[0] ?? String(error)}`;
  try {
    ledgerWrite(key, text, { flow: name });
    recordEvent({ type: 'log', level: 'warn', msg: `ledger: ${key}: ${text}` });
  } catch {}
});
