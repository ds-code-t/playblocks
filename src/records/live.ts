// Live reporting: a block that sends a test's events, as they happen, to an always-on dashboard
// server (`dashboard.serve --live`), so a person watches runs on other machines while they go.
// The events are the ones the run record keeps (masked as they are there), sent in small batches;
// a server that cannot be reached is noted once and never slows or fails the run. Nothing is sent
// unless a block's `liveReport` setting names a server: there is never a default.
import { hostname } from 'node:os';
import { maskText } from '../template/index.ts';

/** Where live events go: the server's address, and the environment variable that holds its token. */
export interface LiveTarget {
  url: string;
  tokenEnv?: string;
}

let target: () => LiveTarget | undefined = () => undefined;
/** Who says where live events go (the steps module, from the setting of the block in force). */
export function useLiveTarget(fn: () => LiveTarget | undefined): void {
  target = fn;
}

/** What one live event carries besides the event: which test, where. */
interface LiveEntry {
  from: string;
  test: string;
  file?: string;
  project?: string;
  retry: number;
  worker: number;
  event: Record<string, unknown>;
}

const queues = new Map<string, { target: LiveTarget; entries: LiveEntry[] }>();
let timer: NodeJS.Timeout | undefined;
const noted = new Set<string>();
const BATCH = 50;
const EVERY_MS = 500;

/** The target in force now, or none (a broken setting sends nothing). */
export function liveTargetNow(): LiveTarget | undefined {
  try {
    return target();
  } catch {
    return undefined;
  }
}

/** Queue one event for the server in force; sent within half a second, or at once in a full batch. */
export function sendLive(entry: Omit<LiveEntry, 'from'>, to: LiveTarget | undefined = liveTargetNow()): void {
  if (!to) return;
  const key = `${to.url}\n${to.tokenEnv ?? ''}`;
  const q = queues.get(key) ?? { target: to, entries: [] };
  queues.set(key, q);
  q.entries.push({ from: hostname(), ...entry });
  if (q.entries.length >= BATCH) void flushLive();
  else if (!timer) {
    timer = setTimeout(() => void flushLive(), EVERY_MS);
    timer.unref();
  }
}

/** Send what is queued now. Never throws; a server that cannot be reached is said once on stderr. */
export async function flushLive(post: typeof fetch = fetch): Promise<number> {
  if (timer) clearTimeout(timer);
  timer = undefined;
  let sent = 0;
  for (const [key, q] of queues) {
    const entries = q.entries.splice(0);
    if (!entries.length) continue;
    const token = q.target.tokenEnv ? process.env[q.target.tokenEnv] : process.env.PLAYBLOCKS_LIVE_TOKEN;
    try {
      const res = await post(`${q.target.url.replace(/\/$/, '')}/live`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(token ? { 'x-pb-live-token': token } : {}) },
        body: JSON.stringify({ entries }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`the server answered ${res.status}`);
      sent += entries.length;
    } catch (e) {
      if (!noted.has(key)) {
        noted.add(key);
        process.stderr.write(
          maskText(
            `PlayBlocks live reporting to ${q.target.url} failed (the run goes on; nothing more is said about it): ${(e as Error).message}\n`,
          ),
        );
      }
    }
  }
  return sent;
}

// What is still queued goes before the process ends.
process.once('beforeExit', () => void flushLive());
